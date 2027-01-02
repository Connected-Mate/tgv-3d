// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/tirages-a-bord.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const base=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const b=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout:100000,args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})

const erreurs=[]
const cas=[
  ['m','bar',7,'pause','jour'],['oceane','salon-bas-1',1,'carre','soir'],
  ['duplex','salon-bas-2',1,'table','jour'],['atlantique','salon-2',3,'porte','soir'],
  ['reseau','poste',1,'conduite','jour'],['m','bar',6,'bar','soir']
]
try{
  const c=await b.newContext({serviceWorkers:'block',reducedMotion:'reduce'})
  const p=await c.newPage()
  const el=s=>p.locator(s)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.setDefaultTimeout(75000)
  await p.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort())
  await p.addInitScript(()=>{
    if(!sessionStorage.getItem('rendu')){
      const get=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(n,...suite){
        return String(n).includes('webgl')?null:get.call(this,n,...suite)
      }
    }
  })
  for(const [i,[rame,espace,vue,cle,amb]] of cas.entries()){
    const src=rame+'-studio-'+amb+'-bord-'+cle
    const [width,height]=[[390,844],[1366,800],[812,375],[320,568],[768,1024],[1440,900]][i]
    await p.setViewportSize({width,height})
    const url=new URL('?rame='+rame+'&espace='+espace+'&vue='+vue+(amb==='soir'?'&ambiance=nuit':'')+'#volume',base)
    await p.goto(url.href,{waitUntil:'domcontentloaded'})
    const image=el('#repli:not([hidden]) img')
    await image.waitFor()
    await image.evaluate(img=>img.decode())
    assert.equal(await image.getAttribute('src'),'planches/'+src+'-mini.webp')
    assert.ok(await image.evaluate(img=>img.naturalWidth>=1280))
    assert.ok(await el('#visite').isHidden())
    assert.ok(await el('.cadrages').isHidden())
    assert.ok(await el('#chargement').isHidden())
    const titre=await el('#titre').innerText()
    assert.ok(titre.length)
    const bouton=el('#repli [data-action=photos]')
    assert.ok(await bouton.evaluate(s=>{
      const r=s.getBoundingClientRect()
      return r.bottom<=innerHeight&&r.right<=innerWidth&&s.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }),'Bouton inaccessible à '+width+' px')
    if(process.argv[3])await p.screenshot({path:resolve(process.argv[3],src+'.jpg'),quality:92})
    await bouton.click()
    await el('#tirage[open] .ph-ecran img').waitFor()
    await el('#tirage .ph-ecran img').evaluate(img=>img.decode())
    assert.equal(new URL(p.url()).searchParams.get('photo'),src)
    assert.equal(await el('#titre-photo').innerText(),titre)
    await p.goBack()
    await image.waitFor()
    assert.equal(p.url(),url.href)
    console.log('OK',width,'px',src)
  }
  await p.evaluate(()=>sessionStorage.setItem('rendu','1'))
  for(const [rame,espace,vue,cle,amb] of cas.slice(0,3).concat(cas.slice(-1))){
    const src=rame+'-studio-'+amb+'-bord-'+cle
    await p.goto(new URL('?rame='+rame+'&photo='+src+'#photos',base).href,{waitUntil:'domcontentloaded'})
    await el('#tirage[open] [data-photo-action=modele]').click()
    await el('#plateau[data-modele="'+rame+'-'+espace+'"] canvas[data-pose=siege]').waitFor()
    assert.ok(await el('#repli').isHidden())
    assert.ok(await el('#visite').isVisible())
    assert.equal(await el('#vues [aria-pressed=true]').getAttribute('data-vue'),String(vue))
    assert.equal(await p.evaluate(()=>document.body.classList.contains('nuit')),amb==='soir')
    console.log('OK 3D',rame,espace,vue)
  }
  assert.deepEqual(erreurs,[])
}finally{
  await b.close()
}
