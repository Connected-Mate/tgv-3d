// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/visite-a-bord.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const base=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const b=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout:100000,args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
const erreurs=[]
try{
  const p=await b.newPage({viewport:{width:1366,height:800},serviceWorkers:'block',reducedMotion:'no-preference'})
  p.setDefaultTimeout(75000)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('console',m=>{if(m.type()==='error')erreurs.push(m.text())})
  const glb=[]
  await p.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.origin!==base.origin)return r.abort()
    if(u.pathname.endsWith('.glb'))glb.push(u.pathname)
    return r.continue()
  })
  const el=s=>p.locator(s)
  const visite=el('#visite')
  const adresse=()=>new URL(p.url()).searchParams
  const pret=id=>el('#plateau[data-modele="'+id+'"] canvas[data-mouvement="non"]').waitFor()
  const actif=oui=>el('#visite[aria-pressed="'+oui+'"]').waitFor()
  const choix=()=>el('#vues [aria-pressed=true]').getAttribute('data-vue')
  await p.goto(new URL('?rame=oceane&espace=salon-bas-2&vue=6&ambiance=nuit#volume',base).href)
  await pret('oceane-salon-bas-2')
  assert.match(await visite.getAttribute('aria-label'),/cadrages/)
  assert.equal(await choix(),'6')
  const traces=await p.evaluateHandle(()=>{
    const journal=[]
    let derniere=-1
    const relever=()=>{
      const v=document.querySelector('#vues [aria-pressed=true]')
      const n=v?Number(v.dataset.vue):-1
      if(n!==derniere)journal.push([n,performance.now(),document.querySelector('#plateau').dataset.modele])
      derniere=n
    }
    const obs=new MutationObserver(relever)
    obs.observe(document.querySelector('#vues'),{attributes:true,childList:true,subtree:true})
    relever()
    return {journal,obs}
  })
  const chargements=glb.length
  await visite.click()
  await actif(true)
  await el('#plateau canvas[data-mouvement="oui"]').waitFor()
  await actif(false)
  const plans=await traces.evaluate(({obs,journal})=>{obs.disconnect();return journal})
  await traces.dispose()
  assert.deepEqual(plans.map(([i])=>i),[6,7,0,1,2,3,4,5])
  for(const [i,[,,id]] of plans.entries()){
    if(i>0)assert.ok(plans[i][1]-plans[i-1][1]>3620,'Cadrage écourté')
    assert.equal(id,'oceane-salon-bas-2')
  }
  assert.equal(glb.length,chargements,'Aucun GLB supplémentaire pendant la visite')
  assert.equal(adresse().get('ambiance'),'nuit')
  assert.equal(adresse().get('vue'),'5')
  assert.equal(adresse().get('espace'),'salon-bas-2')
  assert.ok(adresse().get('cadre'))
  console.log('OK · huit cadrages Océane en salle basse, de nuit, sans changement de maquette')

  await visite.click()
  await actif(true)
  await el('#plateau canvas[data-mouvement="oui"]').waitFor()
  await p.keyboard.press('Escape')
  await actif(false)
  await pret('oceane-salon-bas-2')
  const fige=p.url()
  await p.waitForTimeout(4250)
  assert.equal(p.url(),fige)
  await visite.click()
  await actif(true)
  const canvas=el('#plateau canvas')
  const rect=await canvas.boundingBox()
  await p.mouse.move(rect.x+rect.width*.42,rect.y+rect.height*.5)
  await p.mouse.down()
  await p.mouse.move(rect.x+rect.width*.62,rect.y+rect.height*.5,{steps:5})
  await p.mouse.up()
  await actif(false)
  assert.equal(await choix(),'5')
  console.log('OK · arrêt au clavier et reprise à la souris')

  await p.emulateMedia({reducedMotion:'reduce'})
  await p.setViewportSize({width:390,height:844})
  await p.goto(new URL('?rame=m&espace=salon-1&vue=7#volume',base).href)
  await pret('m-salon-1')
  await visite.click()
  await actif(true)
  await p.waitForTimeout(375)
  assert.equal(await canvas.getAttribute('data-mouvement'),'non')
  await el('#vues [data-vue="0"][aria-pressed="true"]').waitFor()
  await actif(true)
  assert.equal(await canvas.getAttribute('data-mouvement'),'non')
  await el('#vues [data-vue="1"]').click()
  await actif(false)
  assert.equal(await choix(),'1')
  await el('#navigation a[href="#fichiers"]').click()
  await el('#fichiers h1').waitFor()
  await p.goBack()
  await pret('m-salon-1')
  await visite.click()
  await actif(true)
  await p.goForward()
  await el('#fichiers h1').waitFor()
  assert.equal(new URL(p.url()).hash,'#fichiers')
  await actif(false)
  assert.deepEqual(erreurs,[])
  console.log('OK · animations réduites, choix manuel, historique et arrêt en quittant la salle')
}finally{
  await b.close()
}
