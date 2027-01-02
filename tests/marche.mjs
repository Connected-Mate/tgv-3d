// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/marche.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH,PLAYWRIGHT_TIMEOUT}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL('?rame=m&espace=salon-1#volume',process.argv[2]||'http://127.0.0.1:8000/')
const timeout=Number(PLAYWRIGHT_TIMEOUT)||100000
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout,args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
const erreurs=[]
try{
  const p=await navigateur.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,
    reducedMotion:'no-preference',serviceWorkers:'block'})
  p.setDefaultTimeout(timeout)
  p.on('pageerror',e=>erreurs.push(e.message))
  const consoleErreur=m=>{if(m.type()==='error')erreurs.push(m.text())}
  p.on('console',consoleErreur)
  await p.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  const el=s=>p.locator(s),action=nom=>el('[data-action="'+nom+'"]')
  const barre=el('#allee'),bouton=barre.locator('button'),curseur=el('#position-allee')
  const distance=async()=>Number(await curseur.inputValue())
  const param=k=>new URL(p.url()).searchParams.get(k)
  const repos=()=>el('#plateau canvas[data-pose=siege][data-mouvement=non]').waitFor()
  const images=()=>p.evaluate(()=>new Promise(fin=>requestAnimationFrame(()=>requestAnimationFrame(()=>fin()))))
  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await barre.waitFor()
  await repos()
  await p.evaluate(()=>document.fonts.ready)
  assert.equal(await distance(),0)
  assert.equal(await curseur.getAttribute('max'),'7.4')

  // Vérifier les zones réellement cliquables après rotation du téléphone.
  for(const [width,height] of [[288,568],[320,440],[320,568],[540,320],[568,320],[375,667],[667,375],
    [391,566],[390,844],[844,390],[1366,800]]){
    await p.setViewportSize({width,height})
    await images()
    const probleme=await p.evaluate(()=>{
      const boite=document.querySelector('#scene'),scene=boite.getBoundingClientRect()
      const blocs=['#titre','#outils','#allee','#commandes'].map(n=>[n,document.querySelector(n).getBoundingClientRect()])
      for(const [i,[nom,r]] of blocs.entries()){
        if(!r.width||r.left<scene.left||r.top<scene.top||r.right>scene.right||r.bottom>scene.bottom){
          return nom+' hors scène '+JSON.stringify({r,scene,x:boite.scrollLeft,y:boite.scrollTop})
        }
        for(const [autre,b] of blocs.slice(i+1)){
          if(r.left<b.right&&b.left<r.right&&r.top<b.bottom&&b.top<r.bottom)return nom+' chevauche '+autre
        }
      }
      for(const b of document.querySelectorAll('#allee button,#position-allee,#outils button,#commandes .pilule')){
        const r=b.getBoundingClientRect()
        if(r.width&&!b.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)))return b.outerHTML.slice(0,100)
      }
    })
    assert.equal(probleme,undefined,width+'×'+height+' · '+probleme)
    if(width<=720){
      for(const nom of ['bord','options']){
        await action(nom).tap()
        const menu=el('#'+await action(nom).getAttribute('aria-controls'))
        assert.ok(await menu.evaluate(b=>{
          const r=b.getBoundingClientRect(),s=b.closest('#scene').getBoundingClientRect()
          return r.width&&r.left>=s.left&&r.right<=s.right&&r.top>=s.top&&r.bottom<=s.bottom
        }),nom+' tronqué en '+width+'×'+height)
        await p.keyboard.press('Escape')
      }
    }
  }
  console.log('OK commandes sans chevauchement en portrait et paysage')

  // Lire le déplacement de la caméra dans le contexte WebGL existant.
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
  const cadre=()=>suivi.evaluate(lire=>lire().vue.cadrageLibre())
  const pose=()=>suivi.evaluate(lire=>{
    const v=lire().vue
    return {x:v.camera.position.x,d:v.distanceAllee,marche:!!v.marche,angle:v.camera.fov}
  })
  async function avancer(){
    const debut=await distance()
    await bouton.tap()
    await p.waitForFunction(d=>document.querySelector('#position-allee').valueAsNumber>d&&
      document.querySelector('#plateau canvas').dataset.mouvement==='oui',debut)
    assert.equal(await bouton.innerText(),'Pause')
  }
  await avancer()
  const a=await pose()
  assert.ok(a.marche&&a.d>0)
  assert.equal(param('cadre'),null)
  await bouton.tap()
  await repos()
  const b=await pose()
  assert.ok(!b.marche&&b.d>a.d)
  assert.ok(Math.abs((b.x-a.x)-(b.d-a.d))<1e-6)
  assert.equal(param('cadre'),await cadre())
  await images()
  assert.deepEqual(await pose(),b)
  await avancer()
  await p.keyboard.press('Escape')
  await repos()
  assert.equal(await bouton.innerText(),'Avancer')
  assert.equal(param('espace'),'salon-1')
  await avancer()
  const avant=Number((await cadre()).split(',')[3])
  await bouton.press('ArrowRight')
  await repos()
  assert.equal((await pose()).marche,false)
  assert.ok(Math.abs(Number((await cadre()).split(',')[3])-avant)>.1)
  console.log('OK translation de l’œil, pause, Échap et orientation au clavier')

  // Finir la marche sans cliquer, repartir en sens inverse, puis reprendre
  // le curseur au clavier pendant le mouvement.
  await curseur.press('End')
  await curseur.press('ArrowLeft')
  assert.equal(await distance(),7.3)
  await bouton.tap()
  await el('#allee button[aria-label^="Reculer"]').waitFor()
  await repos()
  assert.equal(await distance(),7.4)
  assert.equal(param('cadre'),await cadre())
  await bouton.tap()
  await p.waitForFunction(()=>document.querySelector('#position-allee').valueAsNumber<7.4)
  await curseur.press('Home')
  await repos()
  assert.equal(await distance(),0)
  assert.equal(await bouton.innerText(),'Avancer')

  const r=await curseur.boundingBox()
  await p.mouse.move(r.x+6,r.y+r.height/2)
  await p.mouse.down()
  await p.mouse.move(r.x+r.width/2,r.y+r.height/2,{steps:8})
  await p.mouse.up()
  assert.equal(await distance(),3.7)
  const orientation=(await cadre()).split(',').slice(3)
  await curseur.press('ArrowRight')
  assert.equal(await distance(),3.8)
  assert.equal(await curseur.getAttribute('aria-valuetext'),'3,8 m sur 7,4 m')
  assert.deepEqual((await cadre()).split(',').slice(3),orientation)
  assert.equal(param('cadre'),await cadre())
  await action('plus').tap()
  assert.ok((await pose()).angle<a.angle)
  await action('plus').press('n')
  assert.equal(param('ambiance'),'nuit')
  const partage=await cadre()
  // Aucun accès au presse-papiers du poste de test.
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async lien=>{window.lienCopie=lien}}}))
  await action('options').tap()
  await action('partager').tap()
  assert.equal(await p.evaluate(()=>window.lienCopie),p.url())
  assert.equal(param('cadre'),partage)
  await el('#navigation a[href="#fichiers"]').tap()
  await el('#fichiers h1').waitFor()
  await p.setViewportSize({width:390,height:844})
  await p.goBack()
  await barre.waitFor()
  await repos()
  assert.equal(await distance(),3.8)
  assert.equal(await cadre(),partage)
  assert.equal(param('ambiance'),'nuit')
  assert.equal(await suivi.evaluate(lire=>lire().rendu.getContext().getError()),0)
  await suivi.dispose()
  await p.reload({waitUntil:'domcontentloaded'})
  await barre.waitFor()
  await repos()
  assert.equal(await distance(),3.8)
  assert.equal(param('cadre'),partage)
  console.log('OK glissement, pas de 10 cm, zoom, nuit, lien partagé, retour et rechargement')

  await p.emulateMedia({reducedMotion:'reduce'})
  await el('#allee button[aria-label*="mètre"]').waitFor()
  await bouton.tap()
  await images()
  assert.equal(await distance(),4.8)
  await curseur.press('End')
  assert.equal(await bouton.innerText(),'Reculer')
  await bouton.tap()
  await images()
  assert.equal(await distance(),6.4)
  assert.equal(await bouton.innerText(),'Reculer')
  await curseur.press('Home')
  assert.equal(await bouton.innerText(),'Avancer')
  await el('#vues [data-vue="1"]').tap()
  assert.ok(await barre.isHidden())
  await el('#vues [data-vue="0"]').tap()
  await barre.waitFor()
  assert.equal(await distance(),0)
  console.log('OK mouvement réduit, inversion de sens et changement de vue')

  p.off('console',consoleErreur)
  await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(n,...suite){
      return String(n).includes('webgl')?null:get.call(this,n,...suite)
    }
  })
  await p.reload({waitUntil:'domcontentloaded'})
  await el('#repli:not([hidden]) img').evaluate(i=>i.decode())
  assert.ok(await barre.isHidden())
  assert.ok(await el('#repli [data-action=photos]').isVisible())
  assert.deepEqual(erreurs,[])
  console.log('OK repli photographique sans commande de déplacement')
}finally{await navigateur.close()}
