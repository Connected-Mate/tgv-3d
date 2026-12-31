// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/interactions.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
url.hash='volume'
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const echecs=[]
try{
  const page=await navigateur.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>echecs.push(e.message))
  const el=s=>page.locator(s)
  const action=k=>el('[data-action="'+k+'"]')
  const param=k=>new URL(page.url()).searchParams.get(k)
  const verifier=(ok,texte)=>{if(!ok)echecs.push(texte)}
  const actif=l=>l.evaluate(n=>n===document.activeElement)
  async function modele(id,pose){
    await page.waitForFunction(([id,pose])=>{
      const c=document.querySelector('#plateau canvas')?.dataset
      return document.querySelector('#plateau')?.dataset.modele===id&&c?.mouvement==='non'&&(!pose||pose===c.pose)
    },[id,pose],{timeout:60000})
  }
  async function controles(width,height){
    await page.setViewportSize({width,height})
    await page.evaluate(()=>document.fonts.ready)
    const masques=await el('#commandes button:not(.menu button),#outils button').evaluateAll(liste=>
      liste.filter(b=>{
        const r=b.getBoundingClientRect()
        if(!r.width||!r.height)return false
        return r.left<0||r.right>innerWidth||!b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
      }).map(b=>b.dataset.action))
    verifier(!masques.length,width+'×'+height+' commandes coupées ou couvertes '+masques.join(', '))
    verifier(await el('#rames').isVisible(),width+'×'+height+' choix des rames masqué')
  }

  await page.goto(url.href,{waitUntil:'domcontentloaded'})
  await el('#rames [data-rame]').first().waitFor()
  const ids=await el('#rames [data-rame]').evaluateAll(liste=>liste.map(b=>b.dataset.rame))
  assert.equal(new Set(ids).size,5,'Cinq rames attendues')
  await modele(ids[0],'depart')
  for(const id of ids){
    await el('#rames [data-rame="'+id+'"]').tap()
    await modele(id,'depart')
    assert.equal(param('rame'),id)
    assert.equal(await el('#rames [aria-pressed=true]').getAttribute('data-rame'),id)
    assert.equal(await el('#plan').getAttribute('data-train'),id)
    await action('portes').tap()
    await modele(id,'porte')
    await el('canvas[data-porte="2.400"]').waitFor()
    await action('miroir').tap()
    await el('canvas[data-cote="-1"]').waitFor()
    await action('reset').tap()
    await modele(id,'depart')
    await el('canvas[data-porte="0.000"][data-cote="1"]').waitFor()
    console.log('OK',id)
  }
  for(const [w,h] of [[320,568],[393,852],[844,390],[1440,900]])await controles(w,h)

  await action('options').press('Enter')
  await el('#voie').focus()
  await page.keyboard.press('Escape')
  verifier(await actif(action('options')),'Échap doit rendre le focus à Scène')
  await el('#plan [data-position="1"]').press('Enter')
  await page.keyboard.press('ArrowRight')
  verifier(param('voiture')==='2'&&await actif(el('#plan [data-position="2"]')),'Suivi du focus sur le profil')
  await action('bord').press('Enter')
  await el('#espaces [data-espace="salon-1"]').press('Enter')
  const dernier=ids.at(-1)
  await modele(dernier+'-salon-1','siege')
  await el('#vues [data-vue="1"]').click()
  await page.keyboard.press('n')
  assert.equal(param('ambiance'),'nuit')
  const salle=page.url()
  await el('#navigation a[href="#fichiers"]').click()
  await el('#fichiers').waitFor()
  await el('#navigation a[href="#volume"]').click()
  await el('#volume').waitFor()
  await el('#rames [data-rame="'+ids[0]+'"]').click()
  if(await el('body.a-bord').count())await page.keyboard.press('Escape')
  await modele(ids[0])
  if(await el('body.nuit').count())await action('lumiere').click()
  for(let i=0;i<5&&page.url()!==salle;i++)await page.goBack()
  assert.equal(page.url(),salle,'Historique du salon')
  await modele(dernier+'-salon-1','siege')
  verifier(await el('#vues [data-vue="1"][aria-pressed=true]').isVisible(),'Retour à la vue choisie')
  verifier(await el('body.nuit').count()===1,'Retour en ambiance de nuit')
  await page.keyboard.press('Escape')
  await modele(dernier,'voiture')
  verifier(param('voiture')==='2','Retour à la voiture de départ')
  await el('#navigation a[href="#fichiers"]').click()
  await el('#fichiers').waitFor()
  await el('.acces').press('Enter')
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#contenu'))
  verifier(await el('#fichiers').isVisible(),'Aller au contenu doit conserver la rubrique')
}finally{
  await navigateur.close()
  for(const e of echecs)console.error('ÉCHEC',e)
}
assert.equal(echecs.length,0,'Régressions dans la visite')
console.log('OK commandes, clavier, historique')
