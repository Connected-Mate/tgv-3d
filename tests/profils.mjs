// Exercice de la visionneuse : planches, extrémités, règle et navigation clavier.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [serveur='http://127.0.0.1:8000/',sortie]=process.argv.slice(2)
if(sortie)await mkdir(sortie,{recursive:true})
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const anomalies=[]
try{
  const p=await navigateur.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'})
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>anomalies.push(e.message))
  p.on('response',r=>{if(r.status()>=400)anomalies.push(r.status()+' '+r.url())})
  const profil=p.locator('#profil')
  const bouton=action=>profil.locator('[data-profil='+action+']')
  const status=profil.locator('.pr-pas strong')
  const img=profil.locator('.pr-table img')
  async function pleine(id,natif=15360){
    await p.waitForFunction(([id,w])=>{
      const img=document.querySelector('#profil .pr-table img')
      return img?.complete&&img.src.includes('/'+id+'-')&&img.naturalWidth===w&&img.clientWidth>0&&document.querySelector('#profil .pr-table:not(.pr-attente)')!==null
    },[id,natif])
  }
  async function propre(){
    const problemes=await profil.evaluate(el=>{
      const hors=[]
      if(el.clientWidth+1<el.scrollWidth||el.clientHeight+1<el.scrollHeight)hors.push('Débordement du dialogue')
      for(const b of el.querySelectorAll('button,a,select')){
        const r=b.getBoundingClientRect()
        if(!r.width||!r.height)continue
        const hit=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2)
        if(r.left<-.51||r.top<-.51||r.right>innerWidth+.51||r.bottom>innerHeight+.51||!b.contains(hit))hors.push(b.title||b.textContent)
      }
      return hors
    })
    if(problemes.length)anomalies.push([p.viewportSize(),problemes])
  }
  async function capt(nom){
    if(!sortie)return
    await p.evaluate(()=>document.fonts.ready)
    await p.screenshot({path:resolve(sortie,nom+'.png')})
  }
  await p.goto(new URL('?rame=atlantique#fichiers',serveur).href)
  await p.locator('#fichiers [data-action=profil]').click()
  await pleine('atlantique')
  for(const [width,height] of [[1440,900],[390,844],[320,568],[844,390],[1024,768]]){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(120)
    await bouton('raccord').click()
    await pleine('atlantique',4140)
    await bouton('trait').click()
    const trait=profil.locator('[role=slider]')
    const z=async()=>Number(await trait.getAttribute('aria-valuenow'))
    const debut=await z()
    await p.keyboard.press('ArrowDown')
    assert(Math.abs(await z()-debut+.01)<1e-5)
    await p.keyboard.press('ArrowUp')
    assert(Math.abs(await z()-debut)<1e-5)
    await propre()
    await capt('raccord-'+width)
    await bouton('trait').click()
    await bouton('apres').click()
    await pleine('atlantique')
    console.log(width,await status.textContent(),await profil.locator('.pr-plan [aria-pressed=true]').count())
    await capt('avant-'+width)
    assert.equal(await profil.locator('[data-position="1"]').getAttribute('aria-pressed'),'true')
    await bouton('natif').click()
    assert.equal(await img.evaluate(i=>i.clientWidth),15360)
    await capt('detail-'+width)
    await bouton('tout').click()
    assert.equal(await bouton('tout').getAttribute('aria-pressed'),'true')
    await propre()
    await capt('ensemble-'+width)
  }
  for(const id of ['m','oceane','duplex','reseau','atlantique']){
    await profil.locator('select').selectOption(id)
    await pleine(id)
    await profil.locator('[data-position]').last().click()
    await capt('fin-'+id)
    const n=await profil.locator('[data-position]').count()
    for(let i=0;i<n;i++){
      await profil.locator('[data-position="'+i+'"]').click()
      assert.equal(await profil.locator('[data-position="'+i+'"]').getAttribute('aria-pressed'),'true')
    }
    await bouton('raccord').click()
    await pleine(id,4140)
    assert((await status.textContent()).includes('Raccord'))
    await bouton('tout').click()
    await pleine(id)
    console.log(id,n,'véhicules, deux échelles, raccord et planche complète')
  }
  await p.keyboard.press('Escape')
  await profil.waitFor({state:'detached'})
  assert.deepEqual(anomalies,[])
} finally{await navigateur.close()}
