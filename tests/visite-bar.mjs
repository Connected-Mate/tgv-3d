// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/visite-bar.mjs http://127.0.0.1:8000/
// Un onglet à la fois. Le presse-papiers est simulé, les PNG restent temporaires.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH,PLAYWRIGHT_TIMEOUT}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const racine=new URL(process.argv[2]||'http://127.0.0.1:8000/')
assert(racine.pathname.endsWith('/'))
const timeout=Number(PLAYWRIGHT_TIMEOUT)||75000
const vues=['ensemble','kiosque','office','repas','detail']
const chemins={patrick:'histoire/patrick/bar/',argent:'histoire/atlantique/bar/'}
const erreurs=[],tirages=new Map()
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout,args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
const param=(p,k)=>new URL(p.url()).searchParams.get(k)
const images=p=>p.evaluate(()=>new Promise(fin=>requestAnimationFrame(()=>requestAnimationFrame(()=>fin()))))
const angle=(p,vue)=>p.locator('[data-vue="'+vue+'"]')
async function fichier(p,nom){
  const sha=await p.locator('html').getAttribute('data-revision')
  const base=sha?'https://raw.githubusercontent.com/Connected-Mate/tgv-3d/'+sha+'/':racine
  return new URL('historique/'+nom,base).href
}

async function page(mobile=false){
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800}
  const p=await navigateur.newPage({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(timeout)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('response',r=>{if(r.status()>=400)erreurs.push(r.status()+' '+r.url())})
  p.on('request',r=>{
    const f=new URL(r.url()).pathname
    const m=f.match(/\/(?:historique|glb|studio\/modeles)\/([^/]+)\.glb$/)
    if(m&&!/^(patrick|argent)(-bar)?$|^(voie|catenaire)$/.test(m[1]))erreurs.push('Maquette inattendue '+f)
  })
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async url=>{window.lienCopie=url}}}))
  return p
}

async function volume(p,id){
  const rendu=p.locator('#regard:not([aria-busy]) canvas:visible')
  await rendu.or(p.locator('[data-mode=photo][aria-pressed=true]')).first().waitFor()
  assert(await rendu.isVisible(),id+' · '+await p.locator('#statut').textContent()+' '+erreurs.join(', '))
  assert.equal(new URL(p.url()).pathname,new URL(chemins[id],racine).pathname)
  assert.equal(param(p,'decor'),'foret')
  assert.equal(await p.locator('[data-periode][aria-current=page]').getAttribute('data-periode'),id)
  assert.deepEqual(await p.locator('[data-vue]').evaluateAll(l=>l.map(a=>a.dataset.vue)),vues)
  await images(p)
}

async function entrer(p,id,mobile){
  await p.goto(new URL('?mode=historique&modele='+id+'&decor=foret#studio',racine).href)
  await p.locator('#studio.st-pret[data-modele="'+id+'"][data-mode=historique]').waitFor()
  await p.locator('#st-raccord').waitFor({state:'hidden'})
  await p.getByRole('link',{name:'Voiture-bar',exact:true}).click()
  await volume(p,id)
  await p.locator('#retour').click()
  await p.locator('#ph-volume[data-modele="'+id+'"][aria-busy=false]').waitFor()
  assert.equal(param(p,'voiture'),'4')
  assert.equal(param(p,'decor'),'foret')
  const entree=p.locator('.ph-entree')
  await entree.waitFor()
  await p.locator('[data-caisse="3"]').click()
  assert(await entree.isHidden())
  await p.locator('[data-caisse="4"]').click()
  if(mobile)await entree.tap()
  else await entree.click()
  await volume(p,id)
}

async function cadrages(p){
  // La découpe centrale exclut les libellés, le dégradé et les commandes.
  const {width,height}=p.viewportSize()
  const centres=[]
  for(const vue of vues){
    await angle(p,vue).click()
    await images(p)
    assert.equal(await angle(p,vue).getAttribute('aria-current'),'true')
    assert.equal(param(p,'vue')||'ensemble',vue)
    assert.equal(param(p,'camera'),null)
    const png=await p.screenshot({clip:{x:width/2-90,y:height/2-90,width:180,height:180}})
    assert(png.length>1200&&!centres.some(b=>png.equals(b)),'Cadrage vide ou inchangé · '+vue)
    centres.push(png)
  }
  assert.equal(await p.locator('#regard canvas').evaluate(c=>c.getContext('webgl2').getError()),0)
}

async function tactile(p){
  const session=await p.context().newCDPSession(p)
  const geste=(type,touchPoints=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  const doigt=x=>({x,y:401,id:1})
  const pince=x=>[doigt(195-x),{x:195+x,y:401,id:2}]
  try{
    await geste('touchStart',[doigt(168)])
    for(const x of [180,195,210,225])await geste('touchMove',[doigt(x)])
    await geste('touchEnd')
    await images(p)
    const avant=param(p,'camera').split(',').map(Number)
    await geste('touchStart',pince(40))
    for(const x of [53,71,94,112])await geste('touchMove',pince(x))
    await geste('touchEnd')
    await images(p)
    const apres=param(p,'camera').split(',').map(Number)
    assert(apres[5]>avant[5]*1.6,'Pincement '+avant[5]+' → '+apres[5])
  }finally{await session.detach()}
}

async function partager(p,id,mobile){
  await p.keyboard.press('h')
  await p.locator('#rouvrir').waitFor()
  await p.keyboard.press('Escape')
  const curseur=p.locator('#avancer')
  const x=Number(await curseur.inputValue())
  await p.keyboard.press('ArrowUp')
  await images(p)
  assert(Number(await curseur.inputValue())>x)
  const avant=param(p,'camera')
  assert(avant)
  if(mobile)await tactile(p)
  else await p.keyboard.press('ArrowRight')
  await p.locator('[data-action=partager]').click()
  const copie=await p.evaluate(()=>window.lienCopie)
  assert.equal(copie,p.url())
  assert.notEqual(param(p,'camera').split(',')[3],avant.split(',')[3])
  const cran=await curseur.inputValue()
  await p.reload()
  await volume(p,id)
  assert.equal(p.url(),copie)
  assert.equal(await curseur.inputValue(),cran)
  await p.keyboard.press('r')
  assert.equal(param(p,'camera'),null)
  await curseur.press('End')
  await images(p)
  assert(await p.locator('[data-action=avancer]').isDisabled())
  await curseur.press('Home')
  await images(p)
  assert(await p.locator('[data-action=reculer]').isDisabled())
}

async function telecharger(p,commande,nom){
  const [f]=await Promise.all([p.waitForEvent('download'),p.locator(commande).click()])
  try{
    assert.equal(f.suggestedFilename(),nom)
    const morceaux=[]
    for await(const b of await f.createReadStream())morceaux.push(b)
    return Buffer.concat(morceaux)
  }finally{await f.delete()}
}

async function capture(p,id){
  await angle(p,'repas').click()
  await images(p)
  const png=await telecharger(p,'[data-action=photo]','TGV-3D-'+id+'-bar-repas.png')
  assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  const {width,height}=p.viewportSize(),k=3840/Math.max(width,height)
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[Math.round(width*k),Math.round(height*k)])
  assert(png.length>300000&&png.subarray(-8,-4).toString()==='IEND','PNG vide ou incomplet')
}

async function photo(p,id,vue){
  const attendu=await fichier(p,'photos/'+id+'/bar-'+vue+'.webp')
  await p.waitForFunction(url=>document.querySelector('#epreuve')?.currentSrc===url,attendu)
  const image=p.locator('#epreuve')
  assert(await image.isVisible()&&await p.locator('#regard canvas').isHidden())
  assert.equal(await angle(p,vue).getAttribute('aria-current'),'true')
  assert.equal(param(p,'mode'),'photo')
  const [w,h]=await image.evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]})
  const mini=angle(p,vue).locator('img')
  const hauteur=3840*Number(await mini.getAttribute('height'))/Number(await mini.getAttribute('width'))
  if(w!==3840||Math.abs(h-hauteur)>2)tirages.set(id+'/'+vue,w+'×'+h)
}

async function formats(p,id){
  const liste=p.locator('#fichiers .formats a:visible')
  const urls=await Promise.all(['glb','blend','usdz'].map(ext=>fichier(p,id+'-bar.'+ext)))
  assert.deepEqual(await liste.evaluateAll(a=>a.map(e=>e.href)),urls)
}

async function album(p,id){
  await p.locator('[data-mode=photo]').click()
  await photo(p,id,'repas')
  const webp=await telecharger(p,'#tirage','TGV-3D-'+id+'-bar-repas-4K.webp')
  assert.equal(webp.subarray(8,12).toString(),'WEBP')
  assert.equal(webp.readUInt32LE(4)+8,webp.length)
  await p.keyboard.press('ArrowRight')
  await photo(p,id,'detail')
  for(const vue of vues.slice(0,3)){
    await angle(p,vue).click()
    await photo(p,id,vue)
  }
  const recus=[]
  p.on('request',r=>recus.push(new URL(r.url()).pathname))
  await p.reload()
  await photo(p,id,'office')
  const autre=id==='patrick'?'argent':'patrick'
  await p.locator('[data-periode="'+autre+'"]').click()
  await photo(p,autre,'office')
  assert.equal(param(p,'decor'),'foret')
  await p.goto(new URL(chemins[autre]+'?mode=photo&vue=repas#fichiers',racine).href)
  await photo(p,autre,'repas')
  await formats(p,autre)
  await p.keyboard.press('Escape')
  assert(await p.locator('#fichiers').isHidden(),'La liste des formats reste visible')
  assert.deepEqual(recus.filter(f=>/\.glb$|\/lumiere\/|lumiere-bar\.mjs|\/three\//.test(f)),[])
}

try{
  for(const id of Object.keys(chemins)){
    const mobile=id==='argent'
    const p=await page(mobile)
    await entrer(p,id,mobile)
    await cadrages(p)
    await partager(p,id,mobile)
    await capture(p,id)
    await album(p,id)
    await p.close()
    console.log(id+' · accès, 3D, cadrages, partage, PNG et album')
  }
  const p=await page()
  await p.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return /webgl/i.test(type)?null:original.call(this,type,...args)
    }
  })
  await p.goto(new URL(chemins.patrick+'?vue=kiosque',racine).href)
  await photo(p,'patrick','kiosque')
  await angle(p,'repas').click()
  await photo(p,'patrick','repas')
  await p.close()
  const statique=await navigateur.newPage({javaScriptEnabled:false})
  await statique.goto(new URL(chemins.argent,racine).href)
  assert.equal(await statique.locator('[data-vue]:visible').count(),5)
  await statique.locator('#telecharger').click()
  await formats(statique,'argent')
  await statique.locator('.revenir').click()
  assert(await statique.locator('#fichiers').isHidden())
  assert.deepEqual(erreurs,[])
  assert.equal(tirages.size,0,'Dimensions inattendues · '+[...tirages].join(' · '))
  console.log('Dix photos 4K, originaux, accès sans JavaScript et repli sans WebGL validés.')
}finally{await navigateur.close()}
