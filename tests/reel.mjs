// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/reel.mjs http://127.0.0.1:48923/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {etudes} from '../vitrine/etudes/serie.mjs'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:48923/')
url.hash='photos'
for(const cle of ['photo','etude'])url.searchParams.delete(cle)
const erreurs=[]

async function verifier(page,id){
  const {width,height}=page.viewportSize()
  const contexte=width+'×'+height+' '+id
  const boite=page.locator('dialog#etude')
  const action=k=>boite.locator('[data-etude="'+k+'"]')
  const curseur=boite.locator('[role=slider][aria-valuenow]')
  const position=async()=>Number(await curseur.getAttribute('aria-valuenow'))
  const vignette=k=>boite.locator('button[data-cliche="'+k+'"]')
  const lien=cle=>u=>u.hash==='#photos'&&u.searchParams.get('rame')===id&&u.searchParams.get('etude')===cle

  async function paire(cle){
    const rendu=cle.replace(/-(\d+)$/,'-etude-$1')+'.webp'
    const diagnostic=contexte+' '+cle
    await boite.waitFor()
    await page.waitForURL(lien(cle))
    for(const [classe,nom] of [['.ep-reel',cle+'.webp'],['.ep-modele',rendu]]){
      const photo=boite.locator(classe+'[src$="/'+nom+'"]')
      await photo.waitFor()
      await photo.evaluate(img=>img.decode())
      assert.ok(await photo.evaluate(img=>img.naturalWidth>0&&img.currentSrc===img.src),diagnostic+' '+nom)
    }
    const fiche=etudes[id].find(e=>e.id===cle)
    const credit=await boite.evaluate(d=>['.ep-source','.ep-droits'].map(s=>{
      const a=d.querySelector(s)
      return [a.textContent.trim(),a.getAttribute('href')]
    }))
    assert.deepEqual(credit,[[fiche.author,fiche.source],[fiche.license,fiche.terms]],diagnostic+' attribution')
    assert.ok((await boite.locator('.ep-rendu[download]').getAttribute('href')).endsWith('/'+rendu),diagnostic)
    const coupes=await boite.evaluate(d=>{
      const elements=[d,...d.querySelectorAll('button:not([data-cliche]),a')]
      return elements.filter(el=>{
        const r=el.getBoundingClientRect()
        return r.width&&(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
      }).map(el=>el.dataset.etude||el.className||el.id)
    })
    assert.deepEqual(coupes,[],diagnostic+' débordement')
    assert.ok(await boite.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1),diagnostic+' largeur')
  }

  url.searchParams.set('rame',id)
  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await page.locator('#comparer span').waitFor()
  await page.locator('#comparer').click()
  await boite.waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const cles=await boite.locator('button[data-cliche]').evaluateAll(bs=>bs.map(b=>b.dataset.cliche))
  assert.deepEqual(cles,etudes[id].map(e=>e.id),contexte)
  await paire(cles[0])
  assert.equal(await position(),50,contexte)
  if(width===390||width===568){
    const cdp=await page.context().newCDPSession(page)
    const scene=boite.locator('.ep-duo')
    const {x,y,width:l,height:h}=await scene.boundingBox()
    const geste=async(type,...points)=>cdp.send('Input.dispatchTouchEvent',{
      type:'touch'+type,touchPoints:points.map((dx,id)=>({x:Math.round(x+l*(.5+dx)),y:Math.round(y+h*.6),id:id+1}))
    })
    await action('photo').click()
    await geste('Start',-.16)
    await geste('Start',-.16,.16)
    for(const d of [.20,.24,.28,.32])await geste('Move',-d,d)
    await geste('End')
    await page.waitForTimeout(380)
    assert.equal(await position(),100,contexte+' coupe préservée par le pincement')
    const boite1=await scene.boundingBox()
    const r=await boite.locator('.ep-reel').boundingBox()
    assert.ok(r.width>l*1.87 && r.width<l*2.15,contexte+' échelle du pincement')
    assert.ok(Math.max(boite1.width/l,boite1.height/h)>1.1,contexte+' cadre de zoom agrandi')
    await action('reset').click()
    for(let i=0;i<2;i++){
      await geste('Start',-.27)
      await geste('End')
      await page.waitForTimeout(65)
    }
    await page.waitForTimeout(370)
    assert.equal(await position(),50,contexte+' partage inchangé après double-toucher')
    assert.equal(await action('reset').innerText(),'250 %',contexte+' zoom tactile')
    await geste('Start',-.32)
    await geste('Move',.10)
    await geste('End')
    const reel=await boite.locator('.ep-reel').boundingBox()
    const modele=await boite.locator('.ep-modele').boundingBox()
    assert.deepEqual(reel,modele,contexte+' alignement en translation')
    assert.equal(await position(),50,contexte+' panoramique indépendant de la coupe')
    await action('reset').click()
    await geste('Start',0)
    await geste('Move',-.13)
    await geste('Move',-.27)
    await geste('End')
    assert.ok(Math.abs((await position())-23)<2,contexte+' glissement tactile du séparateur')
    await action('reset').click()
    await cdp.detach()
  }
  await curseur.scrollIntoViewIfNeeded()
  const r=await curseur.boundingBox()
  await page.mouse.move(r.x+r.width/2,r.y+r.height/2)
  await page.mouse.down()
  await page.mouse.move(r.x+r.width/2+width*.15,r.y+r.height/2,{steps:5})
  await page.mouse.up()
  assert.ok(await position()>50,contexte+' glissement')
  for(const [touche,test] of [['Home',n=>n===0],['ArrowRight',n=>n>0],['End',n=>n===100],['ArrowLeft',n=>n<100]]){
    await curseur.press(touche)
    assert.ok(test(await position()),contexte+' '+touche)
  }
  const largeurs=()=>boite.locator('.ep-reel,.ep-modele').evaluateAll(imgs=>imgs.map(img=>img.getBoundingClientRect().width))
  const initial=await largeurs()
  await action('plus').click()
  const agrandi=await largeurs()
  assert.ok(agrandi.every((n,i)=>n>initial[i]),contexte+' agrandissement')
  await action('moins').click()
  assert.ok((await largeurs()).every((n,i)=>n<agrandi[i]),contexte+' réduction')
  await action('plus').click()
  await action('reset').click()
  assert.deepEqual(await largeurs(),initial,contexte+' réinitialisation')
  await action('apres').click()
  await paire(cles[1])
  await action('avant').click()
  await paire(cles[0])

  // Réunir les 2 images dans la même frame, même en cas de retard sur une seule.
  const bloquee='**/vitrine/etudes/'+cles[2]+'.webp'
  let liberer
  const pause=new Promise(f=>{liberer=f})
  const arrivee=page.waitForRequest(bloquee)
  await page.route(bloquee,async route=>{await pause;await route.continue()})
  try{
    await boite.evaluate(d=>{
      for(const i of [1,0,3,2])d.querySelectorAll('button[data-cliche]')[i].click()
    })
    await arrivee
    assert.ok(await boite.locator('.ep-duo').isVisible(),contexte+' continuité des images')
    assert.ok((await boite.locator('.ep-reel').getAttribute('src')).endsWith('/'+cles[0]+'.webp'),contexte+' ancien tirage conservé')
    assert.ok((await boite.locator('.ep-rendu').getAttribute('href')).endsWith(cles[0].replace(/-(\d+)$/,'-etude-$1')+'.webp'),contexte+' lien cohérent')
  }finally{liberer()}
  await paire(cles[2])
  await page.unroute(bloquee)
  await action('avant').click()
  await paire(cles[1])
  await page.reload({waitUntil:'domcontentloaded'})
  await paire(cles[1])
  for(const cle of cles.slice(2)){
    await vignette(cle).click()
    await paire(cle)
  }
  await page.keyboard.press('Escape')
  await boite.waitFor({state:'hidden'})
  await page.waitForURL(lien(null))
  await page.locator('#comparer span').waitFor()
  await page.locator('#comparer').click()
  await action('fermer').click()
  await boite.waitFor({state:'hidden'})
  await page.waitForURL(lien(null))
  console.log('OK',contexte,cles.length,'paires')
}

const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
try{
  for(const [width,height] of [[1440,900],[320,568],[390,844],[568,320],[844,390]]){
    const page=await navigateur.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(15000)
    page.on('pageerror',e=>erreurs.push(width+' '+e.message))
    const rames=width===1440?Object.keys(etudes):['oceane']
    if(width===320)rames.push('duplex')
    if(width===568)rames.push('reseau')
    for(const id of rames)await verifier(page,id)
    await page.close()
  }
}finally{
  await navigateur.close()
}
assert.deepEqual(erreurs,[],'Erreurs dans le comparateur')
