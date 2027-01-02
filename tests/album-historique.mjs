// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/album-historique.mjs http://127.0.0.1:8000/
// Un seul onglet. Tester la consultation indépendante de WebGL évite de
// charger les deux GLB. Les fichiers sont décodés dans le navigateur.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH,PLAYWRIGHT_TIMEOUT}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const racine=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const timeout=Number(PLAYWRIGHT_TIMEOUT)||45000
const codes=['avant','face','cabine','profil','raccord','porte','bar','nuit']
const noms={patrick:'Patrick · Rame 01',argent:'Atlantique · Rame 361'}
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout,args:['--disable-background-networking']})
const erreurs=[],originaux=new Set()
const outil=(p,k)=>p.locator('[data-album="'+k+'"]')
const cadrage=p=>p.locator('.ah-tirage').evaluate(e=>{
  const m=new DOMMatrix(getComputedStyle(e).transform)
  return {z:m.a,x:m.e,y:m.f}
})
const images=p=>p.evaluate(()=>new Promise(fin=>requestAnimationFrame(()=>requestAnimationFrame(()=>fin()))))
const apercu=(id,i)=>new URL('vitrine/memoire/'+id+'/'+codes[i]+'.webp',racine).href

async function ouvrir(p,id){
  await p.locator('#patrimoine[data-rame="'+id+'"] .ph-sans').waitFor()
  const bouton=p.locator('[data-ph=album]')
  await bouton.focus()
  if(id==='patrick')await bouton.press('Enter')
  else await bouton.tap()
  await p.locator('#album-historique[open][data-rame="'+id+'"]').waitFor()
  assert.equal(await p.locator('#ah-nom span').first().textContent(),noms[id])
  const miniatures=await p.locator('.ah-bande img').evaluateAll(liste=>Promise.all(liste.map(async img=>{
    await img.decode()
    return [img.currentSrc,img.naturalWidth,img.naturalHeight,img.hidden]
  })))
  assert.deepEqual(miniatures,codes.map((_,i)=>[apercu(id,i),1024,576,false]))
}

async function vue(p,id,i,repli=false){
  const code=codes[i]
  const sha=await p.locator('html').getAttribute('data-revision')
  const base=sha?'https://raw.githubusercontent.com/Connected-Mate/tgv-3d/'+sha+'/':racine
  const adresse=repli?apercu(id,i):new URL('historique/photos/'+id+'/'+code+'.webp',base).href
  const tirage=p.locator('.ah-tirage img')
  await p.waitForFunction(url=>document.querySelector('.ah-tirage img')?.currentSrc===url,adresse)
  assert.deepEqual(await tirage.evaluate(async img=>{
    await img.decode()
    return [img.naturalWidth,img.naturalHeight]
  }),repli?[1024,576]:[3840,2160])
  assert.ok((await tirage.getAttribute('alt')).startsWith(noms[id]+' · '))
  assert.equal(await p.locator('#ah-compte').textContent(),'0'+(i+1)+' / 08')
  const bouton=p.locator('[data-prise][aria-pressed=true]')
  assert.equal(await bouton.getAttribute('data-prise'),String(i))
  assert.equal(await bouton.getAttribute('tabindex'),'0')
  assert.equal(await p.locator('#ah-titre').textContent(),await bouton.getAttribute('title'))
  assert.deepEqual(await cadrage(p),{z:1,x:0,y:0})
  assert.ok(await outil(p,'moins').isDisabled())
  const lien=p.locator('#ah-original')
  assert.equal(await lien.getAttribute('href'),adresse)
  assert.equal(await lien.locator('strong').textContent(),repli?'Aperçu':'4K')
  if(repli||!sha){
    assert.equal(await lien.getAttribute('download'),'tgv-'+id+'-'+code+'-'+(repli?'apercu':'4k')+'.webp')
  }else{
    assert.equal(await lien.getAttribute('target'),'_blank')
    assert.ok(await lien.evaluate(a=>a.relList.contains('noopener')))
  }
  assert.equal(await p.locator('.ah-etat').isVisible(),repli)
}

async function format(p,width,height){
  await p.setViewportSize({width,height})
  await images(p)
  const defauts=await p.evaluate(()=>{
    const d=document.getElementById('album-historique'),pb=[]
    const cadre=d.querySelector('.ah-cadre').getBoundingClientRect()
    const img=d.querySelector('.ah-tirage img').getBoundingClientRect()
    if(img.left<cadre.left-1||img.right>cadre.right+1||img.top<cadre.top-1||img.bottom>cadre.bottom+1||
      Math.abs(img.width-Math.min(cadre.width,cadre.height*16/9))>1)pb.push('Tirage mal ajusté')
    for(const e of d.querySelectorAll('a,button[data-album],[data-prise][aria-pressed=true]')){
      const r=e.getBoundingClientRect()
      if(!r.width||!r.height)continue
      if(!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
        pb.push(e.dataset.album||e.id||e.title)
    }
    return pb
  })
  assert.deepEqual(defauts,[],width+' × '+height+' · '+defauts.join(', '))
}

async function clavier(p){
  await p.keyboard.press('=')
  assert.equal(await outil(p,'reset').textContent(),'150 %')
  await p.keyboard.press('Shift+ArrowRight')
  assert.deepEqual(await cadrage(p),{z:1.5,x:-60,y:0})
  await p.keyboard.press('0')
  await outil(p,'plus').click()
  await outil(p,'moins').click()
  assert.deepEqual(await cadrage(p),{z:1,x:0,y:0})
  await p.locator('.ah-cadre').dblclick()
  assert.ok((await cadrage(p)).z>2)
  await p.keyboard.press('ArrowRight')
  await vue(p,'patrick',1)
  await p.locator('[data-prise="2"]').click()
  await vue(p,'patrick',2)
  for(let i=3;i<8;i++){
    await p.keyboard.press(i===7?'End':'PageDown')
    await vue(p,'patrick',i)
    assert.equal(await p.evaluate(()=>document.activeElement.dataset.prise),String(i))
  }
  await outil(p,'suivant').click()
  await vue(p,'patrick',0)
  await outil(p,'precedent').click()
  await vue(p,'patrick',7)
}

async function gestes(p){
  const {x,y,width,height}=await p.locator('.ah-cadre').boundingBox()
  const cdp=await p.context().newCDPSession(p)
  const toucher=(type,...abscisses)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:abscisses.map((a,id)=>({x:x+a*width,y:y+height*.5,id}))})
  async function glisser(){
    await toucher('touchStart',.72)
    for(const a of [.62,.51,.4,.29])await toucher('touchMove',a)
    await toucher('touchEnd')
  }
  try{
    await glisser()
    await vue(p,'argent',1)
    await toucher('touchStart',.39,.61)
    for(const a of [.35,.3,.25,.19])await toucher('touchMove',a,1-a)
    await toucher('touchEnd')
    assert.ok((await cadrage(p)).z>2)
    await glisser()
    assert.ok((await cadrage(p)).x< -30)
    assert.equal(await p.locator('#ah-compte').textContent(),'02 / 08')
    await outil(p,'reset').tap()
    await vue(p,'argent',1)
    await p.touchscreen.tap(x+width/2,y+height/2)
    await p.touchscreen.tap(x+width/2,y+height/2)
    assert.ok((await cadrage(p)).z>2)
    await glisser()
    assert.equal(await p.locator('#ah-compte').textContent(),'02 / 08')
    await outil(p,'reset').tap()
  }finally{await cdp.detach()}
}

async function fermer(p,avant,clavier){
  // Les raccourcis du modèle ne doivent pas s’exécuter derrière la boîte.
  await p.keyboard.press('n')
  await p.keyboard.press('p')
  if(clavier)await p.keyboard.press('Escape')
  else await outil(p,'fermer').tap()
  await p.locator('#album-historique').waitFor({state:'detached'})
  assert.equal(p.url(),avant)
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.ph),'album')
  assert.equal(await p.locator('.ah-tirage img').count(),0)
}

try{
  const p=await navigateur.newPage({viewport:{width:1366,height:860},hasTouch:true,isMobile:true,
    reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(timeout)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('response',r=>{if(r.status()>=400)erreurs.push(r.status()+' '+r.url())})
  p.on('request',r=>{
    const f=new URL(r.url()).pathname
    const photo=f.match(/\/historique\/photos\/(.+)\.webp$/)
    if(photo)originaux.add(photo[1])
    if(f.endsWith('.glb'))erreurs.push('Chargement 3D inattendu '+f)
  })
  await p.addInitScript(()=>{
    const contexte=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(n,...suite){
      return String(n).includes('webgl')?null:contexte.call(this,n,...suite)
    }
  })
  // Une seule panne, sur la première demande du tirage et jamais sur son aperçu.
  await p.route('**/historique/photos/argent/porte.webp',r=>r.abort('failed'),{times:1})
  const entree=new URL('?mode=historique&modele=patrick&decor=alpes&point=porte&voiture=4#patrimoine',racine)
  await p.goto(entree.href,{waitUntil:'domcontentloaded'})
  await ouvrir(p,'patrick')
  await vue(p,'patrick',0)
  assert.deepEqual([...originaux],['patrick/avant'])
  await format(p,1280,768)
  await clavier(p)
  await fermer(p,entree.href,true)
  console.log('OK Patrick, huit tirages, clavier, zoom, défilement et retour à la vue initiale')

  await p.setViewportSize({width:390,height:844})
  await p.locator('[data-ancien=argent]').tap()
  await p.locator('#patrimoine[data-rame=argent] .ph-sans').waitFor()
  const avant=p.url()
  await ouvrir(p,'argent')
  await vue(p,'argent',0)
  for(const [w,h] of [[320,568],[568,320],[844,390],[390,844]])await format(p,w,h)
  await gestes(p)
  for(let i=2;i<8;i++){
    await outil(p,'suivant').tap()
    if(i===5){
      await outil(p,'relire').waitFor()
      await vue(p,'argent',i,true)
      assert.match(await p.locator('.ah-etat').textContent(),/4K indisponible/)
      await outil(p,'relire').tap()
    }
    await vue(p,'argent',i)
  }
  await format(p,320,568)
  await fermer(p,avant,false)
  assert.deepEqual([...originaux],Object.keys(noms).flatMap(id=>codes.map(code=>id+'/'+code)))
  assert.deepEqual(erreurs,[])
  console.log('OK Atlantique, huit tirages, gestes tactiles, rotation, aperçu de secours et retour à la 4K')
}finally{await navigateur.close()}
