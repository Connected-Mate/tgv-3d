// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/visite-salons.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL('?rame=m&voiture=4&point=porte&espace=salon-bas-1&vue=7#volume',process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
const portrait={width:390,height:844},paysage={width:844,height:390}
const erreurs=[]
try{
  const p=await navigateur.newPage({viewport:portrait,hasTouch:true,isMobile:true,reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('console',m=>{if(m.type()==='error')erreurs.push(m.text())})
  await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  const el=s=>p.locator(s)
  const action=nom=>el('[data-action="'+nom+'"]')
  const param=k=>new URL(p.url()).searchParams.get(k)
  const vue=el('#vues [aria-pressed=true]')
  const fleche=i=>el('[data-angle="'+i+'"]')
  const modele=(id,pose='siege')=>el('#plateau[data-modele="'+id+'"] canvas[data-pose="'+pose+'"][data-mouvement="non"]').waitFor({timeout:90000})

  async function cadrage(i,focus=false){
    // L'élément actif doit être entièrement lisible sans défilement manuel.
    await p.evaluate(()=>new Promise(fin=>requestAnimationFrame(()=>requestAnimationFrame(()=>fin()))))
    assert.equal(await vue.getAttribute('data-vue'),String(i))
    assert.equal(param('vue'),i?String(i):null)
    assert.equal(await el('#plateau').getAttribute('data-modele'),param('rame')+'-'+param('espace'))
    assert.equal(await el('.contexte').textContent(),await vue.textContent())
    const etat=await vue.evaluate(b=>{
      const r=b.getBoundingClientRect(),q=b.parentElement.getBoundingClientRect()
      const visible=r.left>=q.left&&r.right<=q.right&&r.top>=0&&r.bottom<=innerHeight
      return {visible:visible&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
        focus:b===document.activeElement}
    })
    assert.ok(etat.visible,'Cadrage masqué · '+await vue.textContent())
    if(focus)assert.ok(etat.focus,'Focus perdu sur le cadrage '+i)
  }

  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await modele('m-salon-bas-1')
  await p.evaluate(()=>document.fonts.ready)
  assert.ok(await p.evaluate(()=>matchMedia('(pointer:coarse)').matches))
  assert.equal(await el('#vues [data-vue]').count(),8)
  await cadrage(7)
  assert.equal(param('point'),'porte')
  assert.equal(param('voiture'),'4')
  assert.equal(await vue.textContent(),'La gorge lumineuse')
  // Observer le moteur de la page, sans créer de second contexte WebGL.
  const suivi=await p.evaluateHandle(async()=>{
    const {Volume}=await import(new URL('./vitrine/volume.mjs',document.baseURI).href)
    const tracer=Volume.prototype.tracer
    let volume
    Volume.prototype.tracer=function(...args){
      Volume.prototype.tracer=tracer
      volume=this
      return tracer.apply(this,args)
    }
    return ()=>volume
  })
  await fleche(1).tap()
  await cadrage(0)
  await fleche(-1).tap()
  await cadrage(7)
  await vue.focus()
  for(const [touche,n] of [['Home',0],['ArrowLeft',7],['ArrowRight',0],['End',7],['ArrowLeft',6]]){
    await p.keyboard.press(touche)
    await cadrage(n,true)
  }
  for(const format of [paysage,{width:1280,height:800},portrait]){
    await p.setViewportSize(format)
    await cadrage(6,true)
    if(format!==paysage)assert.equal(await fleche(1).isVisible(),format===portrait)
  }
  console.log('OK lien du M, flèches tactiles, touches, défilement et rotation')

  async function vitre(id,nuit,allume,i=2,niveau=-1){
    await modele(id)
    await p.waitForFunction(([lire,id,i,niveau])=>{
      const v=lire()
      if(v?.identifiant!==id||v.vue.numero!==i||v.vue.mouvement)return false
      const u=v.baies?.uniformes
      return u?.niveauVitre.value===niveau&&[u.activeA,u.activeB].some((a,k)=>a.value&&(k?u.glaceB:u.glaceA).value?.isTexture)
    },[suivi,id,i,niveau])
    const etat=await suivi.evaluate(lire=>{
      const v=lire(),gl=v.rendu.getContext()
      return {tactile:v.tactile,nuit:v.heure.value,allume:v.lampes.value,perdu:gl.isContextLost(),erreur:gl.getError()}
    })
    assert.deepEqual(etat,{tactile:true,nuit:Number(nuit),allume:Number(allume),perdu:false,erreur:0},id)
    assert.equal(param('ambiance'),nuit?'nuit':null)
    assert.equal(param('feux'),allume?null:'0')
  }

  await p.keyboard.press('Home')
  await p.keyboard.press('ArrowRight')
  await p.keyboard.press('ArrowRight')
  await cadrage(2,true)
  await vitre('m-salon-bas-1',false,true)
  await action('lumiere').tap()
  await action('options').tap()
  await el('#feux').tap()
  await vitre('m-salon-bas-1',true,false)
  await p.keyboard.press('Escape')
  // Une vue ajustée doit également survivre au retour depuis la fiche.
  await action('plus').tap()
  const regard=await suivi.evaluate(lire=>lire().vue.cadrageLibre())
  await el('#navigation a[href="#fichiers"]').tap()
  await el('#fichiers h1').waitFor()
  await p.setViewportSize(paysage)
  await p.goBack()
  await vitre('m-salon-bas-1',true,false)
  await cadrage(2)
  assert.equal(await suivi.evaluate(lire=>lire().vue.cadrageLibre()),regard)
  await p.setViewportSize(portrait)
  await action('options').tap()
  await el('#feux').tap()
  await p.keyboard.press('Escape')
  await action('lumiere').tap()
  await vitre('m-salon-bas-1',false,true)
  console.log('OK baies du M, jour, nuit, éclairage, historique avec zoom')

  // Changer de pont depuis le menu doit réinitialiser la rangée de vues.
  async function espaceM(espace){
    await action('bord').tap()
    await el('#espaces [data-espace="'+espace+'"]').tap()
    await modele('m-'+espace)
    await cadrage(0)
    assert.equal(param('cadre'),null)
  }
  await p.setViewportSize({width:320,height:568})
  await espaceM('salon-2')
  for(const [i,titre] of [[7,'La gorge lumineuse'],[6,'La têtière'],[5,'La lampe de baie']]){
    await fleche(-1).tap()
    await cadrage(i)
    assert.equal(await vue.textContent(),titre)
  }
  await p.setViewportSize(portrait)
  await espaceM('bar')
  await vitre('m-bar',false,true,0,0)
  await fleche(1).tap()
  await cadrage(1)
  await vitre('m-bar',false,true,1,1)
  await vue.press('Home')
  await cadrage(0,true)
  await vitre('m-bar',false,true,0,0)
  await espaceM('salon-bas-1')
  console.log('OK Seconde sur petit écran et changement de plan de reflet dans le Bistro')

  // La quatrième voiture du Duplex Océane n’a pas de porte à quai.
  // Seul le point de retour change, la salle et le choix restent actifs.
  await vue.press('End')
  for(const id of ['oceane','duplex','atlantique','reseau']){
    const espace=['oceane','duplex'].includes(id)?'salon-bas-1':'salon-1'
    await el('#rames [data-rame="'+id+'"]').tap()
    await modele(id+'-'+espace)
    assert.equal(param('point'),null)
    assert.equal(param('voiture'),null)
    await cadrage(7)
    await vue.press('Home')
    await fleche(1).tap()
    await fleche(1).tap()
    await cadrage(2)
    await vitre(id+'-'+espace,false,true)
    await vue.press('End')
    await cadrage(7,true)
    console.log('OK',id,espace,'· reflet et cadrage',await vue.textContent())
  }
  await action('quai').tap()
  await modele('reseau','depart')
  assert.equal(param('espace'),null)
  assert.equal(param('vue'),null)
  assert.equal(await el('#vues').isVisible(),false)
  await suivi.dispose()
  await p.context().close()
  assert.deepEqual(erreurs,[])
  console.log('OK retour à quai et WebGL')
}finally{await navigateur.close()}
