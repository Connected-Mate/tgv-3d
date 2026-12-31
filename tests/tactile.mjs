// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/tactile.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium,devices}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
url.hash='volume'
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
try{
  const page=await navigateur.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},
    deviceScaleFactor:3,isMobile:true,hasTouch:true,reducedMotion:'reduce',acceptDownloads:true})
  const erreurs=[]
  page.on('pageerror',e=>erreurs.push(e.message))
  page.setDefaultTimeout(60000)
  const el=s=>page.locator(s)
  const action=k=>el('[data-action="'+k+'"]').tap()
  const rubrique=k=>el('#navigation a[href="#'+k+'"]').tap()
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await el('#plateau[data-modele] canvas').waitFor()
  const [premiere,autre]=await el('#rames [data-rame]').evaluateAll(l=>l.map(b=>b.dataset.rame))
  assert.ok(premiere&&autre&&premiere!==autre)

  await page.evaluate(async()=>{
    const {Volume}=await import(new URL('vitrine/volume.mjs',location.href).href)
    const c=document.querySelector('#plateau canvas'),gl=c.getContext('webgl2')
    const s=globalThis.sonde={tailles:[],gl,images:0}
    // Noter aussi les allocations transitoires entre deux affectations de taille.
    for(const cle of ['width','height']){
      const d=Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype,cle)
      Object.defineProperty(c,cle,{...d,set(n){
        d.set.call(this,n)
        s.tailles.push([this.width,this.height])
      }})
    }
    // Lire l'image avant composition, car preserveDrawingBuffer est désactivé.
    const miniature=document.createElement('canvas')
    miniature.width=miniature.height=64
    const ctx=miniature.getContext('2d',{willReadFrequently:true})
    const tracer=Volume.prototype.tracer
    Volume.prototype.tracer=function(...args){
      const ok=tracer.apply(this,args)
      if(ok){
        s.volume=this
        s.images++
        ctx.clearRect(0,0,64,64)
        ctx.drawImage(c,0,0,64,64)
        const pixels=ctx.getImageData(0,0,64,64).data.filter((_,i)=>i%4===1)
        s.contraste=Math.max(...pixels)-Math.min(...pixels)
      }
      return ok
    }
  })
  const tampon=()=>page.evaluate(()=>[sonde.gl.drawingBufferWidth,sonde.gl.drawingBufferHeight])
  async function modele(id,pose='depart'){
    await page.waitForFunction(([id,pose])=>{
      const v=sonde.volume
      return v?.pret&&v.actif&&!v.perdu&&!v.charge&&!v.trame&&v.plateau.dataset.modele===id
        &&v.canvas.dataset.pose===pose&&v.canvas.dataset.mouvement==='non'&&document.querySelector('#repli').hidden
    },[id,pose])
    assert.ok(await page.evaluate(()=>sonde.contraste>40&&!sonde.gl.isContextLost()),'Rendu vide pour '+id)
  }

  // Retenir la première réponse pour imposer un changement en plein chargement, même en local.
  const salon='**/glb/'+premiere+'-salon-1.glb'
  let liberer
  const attente=new Promise(ok=>liberer=ok)
  await page.route(salon,async route=>{await attente;await route.continue()},{times:1})
  try{
    await action('bord')
    await Promise.all([page.waitForRequest(salon),el('#espaces [data-espace="salon-1"]').tap()])
    await el('#rames [data-rame="'+autre+'"]').tap()
  }finally{liberer()}
  await modele(autre+'-salon-1','siege')
  await action('quai')
  await modele(autre)
  assert.ok(await page.evaluate(()=>sonde.volume.tactile&&devicePixelRatio===3&&innerWidth===390&&innerHeight===844))
  await action('options')
  for(const cle of ['voie','catenaire'])await el('#'+cle).tap()
  await action('options')
  await page.waitForFunction(()=>['voie','catenaire'].every(k=>sonde.volume.accessoires.get(k)?.visible))
  await modele(autre)
  const initial=await tampon()
  assert.ok(initial.every(n=>n>390))

  async function capture(){
    const avant=await page.evaluate(()=>{sonde.tailles=[];return sonde.images})
    const [photo]=await Promise.all([page.waitForEvent('download'),action('photo')])
    try{
      const flux=await photo.createReadStream(),blocs=[]
      for await(const bloc of flux)blocs.push(bloc)
      const dimensions=await page.evaluate(async donnees=>{
        const image=await createImageBitmap(await (await fetch('data:image/jpeg;base64,'+donnees)).blob())
        try{return [image.width,image.height]}finally{image.close()}
      },Buffer.concat(blocs).toString('base64'))
      assert.equal(Math.max(...dimensions),2560)
      await page.waitForFunction(n=>sonde.images>n,avant)
      await modele(autre)
      const tailles=await page.evaluate(()=>sonde.tailles)
      assert.ok(tailles.some(([w,h])=>w===dimensions[0]&&h===dimensions[1]),'Tampon de capture absent')
      assert.ok(tailles.flat().every(n=>n<=2560),'Surallocation pendant la restauration '+JSON.stringify(tailles))
      assert.deepEqual(await tampon(),initial)
    }finally{await photo.delete()}
  }
  async function restaurer(actif){
    const avant=await page.evaluate(()=>{
      sonde.extension=sonde.gl.getExtension('WEBGL_lose_context')
      if(!sonde.extension)return null
      sonde.extension.loseContext()
      return sonde.images
    })
    if(avant===null){console.log('WEBGL_lose_context indisponible, perte ignorée');return}
    await page.waitForFunction(()=>sonde.volume.perdu)
    assert.equal(await el('#repli').evaluate(n=>!n.hidden),actif)
    await page.evaluate(()=>sonde.extension.restoreContext())
    await page.waitForFunction(()=>!sonde.volume.perdu&&!sonde.gl.isContextLost())
    if(actif)await page.waitForFunction(n=>sonde.images>n,avant)
    else assert.equal(await page.evaluate(()=>sonde.images),avant,'Rendu relancé hors de la vue 3D')
  }
  async function allerRetour(perte){
    await rubrique('photos')
    await el('#photos .ph-vue').first().waitFor()
    assert.deepEqual(await tampon(),[1,1])
    if(perte)await restaurer(false)
    const avant=await page.evaluate(()=>sonde.images)
    await rubrique('volume')
    await page.waitForFunction(n=>sonde.images>n,avant)
    await modele(autre)
    assert.deepEqual(await tampon(),initial)
    assert.ok(await page.evaluate(()=>['voie','catenaire'].every(k=>sonde.volume.accessoires.get(k)?.visible)))
  }
  await capture()
  await allerRetour(false)
  await restaurer(true)
  await modele(autre)
  assert.deepEqual(await tampon(),initial)
  await allerRetour(true)
  await capture()
  assert.deepEqual(erreurs,[])
  console.log('OK tactile, changement de rame, décor, photothèque et deux captures 2560 px')
}finally{await navigateur.close()}
