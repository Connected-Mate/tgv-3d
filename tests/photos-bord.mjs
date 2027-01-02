// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/photos-bord.mjs http://127.0.0.1:48923/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {etudes} from '../vitrine/etudes/serie.mjs'
import {etudeAProximite} from '../vitrine/reperes-bord.mjs'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:48923/')
url.hash='volume'
const train=[
  ['atlantique','bar',0],['duplex','salon-bas-2',0],['oceane','salon-1',5],
  ['m','bar',0],['oceane','bar',1],['reseau','poste',1],
  ['duplex','bar',0],['reseau','bar',1],['reseau','bar',5]
]
const erreurs=[]
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
try{
  for(const mobile of [false,true]){
    const p=await navigateur.newPage({viewport:mobile?{width:320,height:568}:{width:1380,height:840},
      hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'})
    p.setDefaultTimeout(25000)
    p.on('pageerror',e=>erreurs.push(e.message))
    p.on('response',r=>{if(r.status()>=400)erreurs.push(r.url())})
    const act=(l)=>mobile?l.tap():l.click()
    for(const [id,espace,vue] of train){
      const cle=etudeAProximite(id,espace,vue)
      url.search=new URLSearchParams({rame:id,espace,vue,ambiance:'nuit'})
      await p.goto(url.href,{waitUntil:'domcontentloaded'})
      await p.locator('#vues button').first().waitFor()
      await p.locator('#chargement').waitFor({state:'hidden'})
      await p.locator('#plateau canvas').first().waitFor()
      const lien=p.locator('.legende .preuve:visible')
      assert.equal(await lien.count(),1)
      if(!cle){
        assert.match(await lien.getAttribute('href'),/forge\/BARS-ET-CABINES.md#tgv-/)
        assert.equal(await lien.getAttribute('target'),'_blank')
        continue
      }
      const avant=p.url()
      const fiche=etudes[id].find(x=>x.id===cle)
      const boite=p.locator('dialog#etude')
      const curseur=boite.locator('[role=slider]')
      await act(lien)
      await boite.locator('.ep-scene[aria-busy=false] .ep-duo:not([hidden])').waitFor()
      assert.equal(await boite.locator('#ep-titre').textContent(),fiche.titre)
      assert.equal(await boite.locator('.ep-source').getAttribute('href'),fiche.source)
      assert.equal(await curseur.getAttribute('aria-valuenow'),'50')
      if(mobile){
        await act(boite.locator('[data-etude=photo]'))
        assert.equal(await curseur.getAttribute('aria-valuenow'),'100')
        await act(boite.locator('[data-etude=fermer]'))
      }else{
        await curseur.focus()
        await p.keyboard.press('ArrowRight')
        assert.equal(await curseur.getAttribute('aria-valuenow'),'55')
        await p.keyboard.press('Escape')
      }
      await boite.waitFor({state:'detached'})
      assert.equal(p.url(),avant)
      assert.equal(await p.locator('#vues button[aria-pressed=true], #vues button[aria-current=true]').count(),1)
      assert.equal(await p.locator('.legende .preuve:visible').count(),1)
      if(!mobile)assert.ok(await lien.evaluate(el=>el===document.activeElement))
      console.log(cle,mobile?'tactile':'clavier','OK')
    }
    await p.close()
  }
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
