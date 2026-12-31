// Enchaîner les changements de rame pendant le décodage réel d'un GLB.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const soucis=[]
try{
  for(const tactile of [false,true]){
    const page=await navigateur.newPage({viewport:tactile?{width:390,height:844}:{width:1366,height:820},
      hasTouch:tactile,reducedMotion:'reduce'})
    page.setDefaultTimeout(60000)
    page.on('pageerror',err=>soucis.push(err.message))
    const modele=id=>page.waitForFunction(id=>document.querySelector('#plateau').dataset.modele===id&&
      document.querySelector('#plateau canvas')?.dataset.mouvement==='non',id)
    const cliquer=id=>page.locator('#rames [data-rame="'+id+'"]').click()
    await page.goto(new URL('?rame=m#volume',url).href,{waitUntil:'domcontentloaded'})
    await modele('m')
    await page.evaluate(async()=>{
      const {GLTFLoader}=await import('three/addons/loaders/GLTFLoader.js')
      const etat=window.lectures={enCours:0,maximum:0,appels:0,demandes:[],concurrents:[]}
      const original=GLTFLoader.prototype.parseAsync
      const fetchInitial=window.fetch
      const attente=new Promise(resolve=>window.continuer=resolve)
      window.fetch=function(chemin,...options){
        const id=new URL(chemin,location.href).pathname.match(/\/glb\/(m|reseau|atlantique|oceane|duplex)\.glb$/)?.[1]
        if(id){
          etat.demandes.push(id)
          if(etat.enCours)etat.concurrents.push(id)
        }
        return fetchInitial.call(this,chemin,...options)
      }
      GLTFLoader.prototype.parseAsync=async function(octets,...suite){
        // Ignorer les petits accessoires, indépendants du choix de rame.
        if(octets.byteLength<30000000)return original.call(this,octets,...suite)
        etat.appels++
        etat.maximum=Math.max(etat.maximum,++etat.enCours)
        try{
          if(etat.appels===1)await attente
          return await original.call(this,octets,...suite)
        }finally{etat.enCours--}
      }
    })
    await cliquer('atlantique')
    await page.waitForFunction(()=>window.lectures.enCours===1)
    await page.evaluate(async()=>{
      try{
        for(const id of ['duplex','reseau','oceane','duplex','atlantique','reseau','duplex','oceane','reseau']){
          document.querySelector('#rames [data-rame="'+id+'"]').click()
          await new Promise(resolve=>requestAnimationFrame(resolve))
        }
      }finally{window.continuer()}
    })
    await modele('reseau')
    const bilan=await page.evaluate(()=>window.lectures)
    assert.deepEqual(bilan.concurrents,[],'Une seconde rame est arrivée pendant le décodage')
    assert.deepEqual(bilan.demandes,['atlantique','reseau'])
    assert.equal(bilan.appels,2)
    assert.equal(bilan.maximum,1)
    assert.equal(bilan.enCours,0)
    await cliquer('m')
    await modele('m')
    assert.equal(await page.evaluate(()=>window.lectures.appels),tactile?3:2,'Mémoire de la rame précédente')
    assert.equal(await page.locator('#repli').isHidden(),true)
    console.log(tactile?'Tactile':'Bureau','· 10 sélections · 2 lectures · un seul décodage à la fois · retour M vérifié')
    await page.close()
  }
  assert.deepEqual(soucis,[])
}finally{
  await navigateur.close()
}
