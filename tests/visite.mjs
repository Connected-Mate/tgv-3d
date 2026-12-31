// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/visite.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL('#volume',process.argv[2]||'http://127.0.0.1:8000/')
url.search=''
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
let contexte='initialisation'
try{
  const p=await navigateur.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'})
  p.setDefaultTimeout(15000)
  const erreurs=[]
  p.on('pageerror',e=>erreurs.push(e.message))
  const el=s=>p.locator(s)
  const visite=el('#visite')
  const modele=(id,pose)=>el('#plateau[data-modele="'+id+'"] canvas[data-pose="'+pose+'"][data-mouvement="non"]').waitFor({timeout:90000})
  const actif=oui=>el('#visite[aria-pressed="'+oui+'"]').waitFor()
  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await el('#rames [data-rame]').first().waitFor()
  const ids=await el('#rames [data-rame]').evaluateAll(l=>l.map(b=>b.dataset.rame))
  assert.ok(ids.length===5&&new Set(ids).size===5,'Cinq rames distinctes attendues')
  await modele(ids[0],'depart')

  // Mémoriser les transitions même si le rendu laisse peu de temps pour lire la porte fermée.
  const suivi=await p.evaluateHandle(()=>{
    const $=s=>document.querySelector(s)
    const journal={etapes:[],fin:0,erreur:''}
    const lire=()=>{
      if(document.body.classList.contains('indisponible'))journal.erreur='3D indisponible'
      if($('#visite').getAttribute('aria-pressed')!=='true'){
        if(journal.etapes.length){journal.fin=performance.now();observateur.disconnect()}
        return
      }
      const q=new URLSearchParams(location.search)
      const id=q.get('rame'),position=Number(q.get('voiture'))
      const salle=q.get('espace'),ouvert=q.get('portes')==='ouvertes'
      const pose=salle?'siege':q.get('point')||'depart'
      const nom=salle|| (pose==='porte'?(ouvert?'ouverture':'fermeture'):pose==='depart'&&position?'arrière':pose)
      const cle=id+' / '+nom
      let etape=journal.etapes.at(-1)
      if(etape?.cle!==cle){
        etape={cle,t:performance.now(),vue:false}
        journal.etapes.push(etape)
      }
      if(etape.vue)return
      const c=$('#plateau canvas')?.dataset
      if($('#plateau').dataset.modele!==(salle?id+'-'+salle:id)||c?.pose!==pose||
         c.mouvement!=='non'||c.porte!==(ouvert?'2.400':'0.000'))return
      if($('#rames [aria-pressed=true]')?.dataset.rame!==id)return
      if(salle){
        if(!$('#vues [data-vue="0"][aria-pressed=true]'))return
      }else{
        const plan=$('#plan').dataset
        if(plan.train!==id||Number(plan.n)!==position)return
        if(nom==='arrière'){
          const fin=Math.max(...Array.from(document.querySelectorAll('#plan [data-position]'),b=>Number(b.dataset.position)))
          if(position!==fin)return
        }
      }
      etape.vue=true
    }
    const observateur=new MutationObserver(lire)
    for(const n of [$('#visite'),$('#plateau'),$('#plateau canvas')])
      observateur.observe(n,{attributes:true,attributeFilter:['aria-pressed','data-modele','data-porte']})
    return journal
  })
  const durees=[3900,3900,3900,5250,2800,3900,3900]
  const parcours=ids.flatMap(id=>['depart','nez','raccord','ouverture','fermeture','salon-1','arrière'].map(n=>id+' / '+n))
  await visite.click()
  for(const [i,cle] of parcours.entries()){
    contexte=cle
    // Le délai de chargement vient en supplément du temps passé sur la vue.
    const resultat=await p.waitForFunction(({j,i})=>{
      const e=j.etapes[i],suite=j.etapes[i+1]
      if(j.erreur||suite||j.fin)return {e,suite:suite?.t||j.fin,erreur:j.erreur}
    },{j:suivi,i},{timeout:120000,polling:150})
    const {e,suite,erreur}=await resultat.jsonValue()
    await resultat.dispose()
    assert.ok(!erreur,erreur)
    assert.ok(e?.cle===cle,'Étape observée '+(e?.cle||'fin prématurée'))
    assert.ok(e.vue,'Vue 3D attendue jamais stabilisée')
    const duree=Math.round(suite-e.t)
    assert.ok(duree>=durees[i%7]-100,'Étape trop courte ('+duree+' ms)')
    if(i%7===6)console.log('OK',cle.split(' / ')[0],'7 étapes')
  }
  assert.ok(await suivi.evaluate(j=>j.fin>0&&j.etapes.length===35),'Fin automatique attendue après 35 étapes')
  await suivi.dispose()
  await actif(false)

  contexte='arrêt manuel'
  await visite.click()
  await actif(true)
  await modele(ids.at(-1),'nez')
  await visite.click()
  await actif(false)
  await p.waitForTimeout(4300)
  assert.ok(await el('canvas[data-pose="nez"]').isVisible(),'La visite a continué après arrêt')

  contexte='changement manuel de rame'
  await visite.click()
  await actif(true)
  await el('#rames [data-rame="'+ids[1]+'"]').click()
  await actif(false)
  await modele(ids[1],'depart')
  contexte='navigation'
  await visite.click()
  await actif(true)
  await el('#navigation a[href="#fichiers"]').click()
  await el('#fichiers').waitFor()
  await actif(false)
  await el('#navigation a[href="#volume"]').click()
  await modele(ids[1],'depart')
  await p.waitForTimeout(4300)
  await actif(false)
  const retour=new URL(p.url())
  assert.ok(retour.hash==='#volume'&&retour.searchParams.get('rame')===ids[1]&&!retour.searchParams.has('point'),
    'Vue modifiée après retour')
  assert.ok(!erreurs.length,erreurs[0])
  console.log('OK 35 étapes, arrêt, changement de rame et navigation')
}catch(e){
  console.error('ÉCHEC',contexte,'—',e.message.split('\n')[0])
  process.exitCode=1
}finally{await navigateur.close()}
