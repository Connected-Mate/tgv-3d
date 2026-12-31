// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/historique.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
const erreurs=[]
try{
  const page=await navigateur.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>erreurs.push(e.message))
  const el=s=>page.locator(s)
  const param=k=>new URL(page.url()).searchParams.get(k)
  const ouvrir3d=()=>el('#navigation a[href="#volume"]').click()
  const modele=(id,pose)=>el('#plateau[data-modele="'+id+'"] canvas[data-pose="'+pose+'"][data-mouvement="non"]').waitFor({timeout:60000})

  // Le retour navigateur rétablit une rame à un seul niveau depuis la salle basse du M.
  for(const rubrique of ['photos','fichiers']){
    await page.goto(new URL('?rame=atlantique#'+rubrique,url).href,{waitUntil:'domcontentloaded'})
    await el('#'+rubrique+' h1').waitFor()
    await ouvrir3d()
    await modele('atlantique','depart')
    await el('#rames [data-rame="m"]').click()
    await modele('m','depart')
    await el('[data-action="bord"]').click()
    await el('#espaces [data-espace="salon-bas-1"]').click()
    await modele('m-salon-bas-1','siege')
    await page.goBack()
    await el('#'+rubrique+' h1').waitFor()
    assert.equal(param('rame'),'atlantique')
    await ouvrir3d()
    assert.equal(param('espace'),'salon-1')
    await modele('atlantique-salon-1','siege')
    console.log('OK retour',rubrique,'vers la première de l’Atlantique')
  }

  await el('[data-action="quai"]').click()
  await modele('atlantique','depart')
  // Observer les pièces du GLB. Le maximum data-porte ne distingue pas les deux côtés.
  const portes=await page.evaluateHandle(async()=>{
    const {Volume}=await import(new URL('./vitrine/volume.mjs',document.baseURI).href)
    const ouvrir=Volume.prototype.ouvrir
    let volume
    Volume.prototype.ouvrir=function(...args){
      Volume.prototype.ouvrir=ouvrir
      volume=this
      return ouvrir.apply(this,args)
    }
    const lire=cote=>volume.pistes.filter(p=>p.numero===2&&p.cote===cote).map(({noeud,courbe})=>{
      const position=noeud.position.toArray()
      const correspond=t=>courbe.evaluate(t).every((n,i)=>Math.abs(n-position[i])<1e-5)
      return correspond(0)?'fermée':correspond(2.4)?'ouverte':'en mouvement'
    })
    return {lire,get volume(){return volume}}
  })
  const verifier=async cote=>{
    await page.waitForFunction(([{volume:v},c])=>v?.heures[c]===2.4&&v.heures[-c]===0&&
      v.vue.cote===c&&!v.vue.mouvement,[portes,cote],{timeout:60000})
    for(const sens of [1,-1]){
      const etats=await portes.evaluate(({lire},sens)=>lire(sens),sens)
      assert.ok(etats.length,'Accès de la voiture 2 absent')
      for(const etat of etats)assert.equal(etat,sens===cote?'ouverte':'fermée','Accès du côté '+sens)
    }
  }
  await el('[data-action="portes"]').click()
  await el('canvas[data-porte="2.400"][data-cote="1"]').waitFor()
  await verifier(1)
  const {x,y,width,height}=await el('#plateau canvas').boundingBox()
  const debut=x+width*.24
  await page.mouse.move(debut,y+height/2)
  await page.mouse.down()
  await page.mouse.move(debut+height,y+height/2,{steps:10})
  await page.mouse.up()
  await el('canvas[data-cote="-1"]').waitFor()
  await el('#plan [data-position="2"]').press('Enter')
  assert.equal(param('voiture'),'2')
  assert.equal(param('sens'),'droit')
  assert.equal(param('portes'),'ouvertes')
  await verifier(-1)
  console.log('OK rotation libre et ouverture côté droit de la voiture 2')

  // Observer chaque rendu, y compris si les deux côtés ne restent fermés
  // qu'une seule image. Un sondage depuis Playwright pourrait la manquer.
  await page.emulateMedia({reducedMotion:'no-preference'})
  const bilan=await portes.evaluateHandle(({volume:v,lire})=>{
    const tracer=v.tracer,phases=['droite']
    const actif=c=>v.heures[c]>0||lire(c).some(etat=>etat!=='fermée')
    v.tracer=function(...args){
      const rendu=tracer.apply(this,args)
      if(!rendu)return rendu
      const droite=actif(-1),gauche=actif(1)
      let phase='fermées'
      if(droite&&gauche)phase='simultanée'
      else if(droite)phase=v.heures[-1]===2.4?'droite':'fermeture'
      else if(gauche)phase=v.heures[1]===2.4?'gauche':'ouverture'
      if(phase!==phases.at(-1))phases.push(phase)
      return rendu
    }
    return ()=>{delete v.tracer;return phases}
  })
  await el('[data-action="miroir"]').click()
  await verifier(1)
  const phases=await bilan.evaluate(lire=>lire())
  await bilan.dispose()
  await portes.dispose()
  assert.deepEqual(phases,['droite','fermeture','fermées','ouverture','gauche'])
  assert.equal(param('sens'),null)
  assert.equal(param('portes'),'ouvertes')
  console.log('OK fermeture à droite avant ouverture à gauche par le bouton Autre côté')
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
