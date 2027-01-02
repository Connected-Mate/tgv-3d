// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/chronologie.mjs http://127.0.0.1:8000/
// Un seul onglet. Aucun téléchargement, aucune capture, aucun enregistrement.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {anciennes,etapes,lienRame,lireStudio} from '../vitrine/studio/chronologie.mjs'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const racine=new URL(process.argv[2]||'http://127.0.0.1:8000/')
assert(racine.pathname.endsWith('/'))
const entree=new URL('?mode=historique',racine)
const local=entree.hostname==='127.0.0.1'
if(local)entree.searchParams.set('regie','1')
const erreurs=[],charges=[]
const formats=[[320,568],[390,844],[568,320],[667,375],[844,390],[810,700],[1366,900]]
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})

async function attendre(p,id,mode='historique',monde='studio'){
  const $=s=>p.locator(s)
  const historique=mode==='historique'
  const actif=`#studio.st-pret[data-mode="${mode}"][data-modele="${id}"][data-decor="${monde}"]`
  await $(actif+', #st-erreur:visible, #st-toast:visible').first().waitFor()
  assert(await $(actif).isVisible(),id+' · '+erreurs.join(', '))
  await $('#st-raccord').waitFor({state:'hidden'})
  assert.deepEqual(lireStudio(new URL(p.url()).searchParams),{mode,id,monde})
  assert.equal(await $('.st-modes [aria-pressed=true]').getAttribute('data-mode'),mode)
  assert.equal(await $('#st-frise').isVisible(),historique)
  assert.equal(await $('[data-page-st="volume"]').getAttribute('href'),lienRame(id,'volume',monde))
  assert.equal(await $('[data-choix]:visible').count(),id==='trio'?3:0)
  assert(await $('[data-s="filmer"]').isEnabled())
  if(historique){
    const etape=etapes.find(e=>e.id===id)
    assert.equal(await $('[data-jalon][aria-pressed=true]').getAttribute('data-jalon'),id)
    assert.equal(await $('[data-jalon][tabindex="0"]').getAttribute('data-jalon'),id)
    assert.equal(await $('.st-date a').getAttribute('href'),etape.source)
    assert.equal(await $('.st-date span').textContent(),etape.texte)
    assert.equal(await $('[data-s=avant]').isDisabled(),id==='patrick')
    assert.equal(await $('[data-s=apres]').isDisabled(),id==='m')
    const bord=$('[data-page-st=bord]')
    assert(await bord.isVisible())
    assert.equal(await bord.getAttribute('href'),lienRame(id,'bord',monde))
    assert.equal(await bord.textContent(),anciennes.includes(id)?'Voiture-bar':'À bord')
    assert.equal(await $('[data-s=retour]').isVisible(),false)
    assert((await p.title()).startsWith(String(etape.annee)))
  }
  if(local){
    await p.waitForFunction(()=>!!window.regie)
    const etat=await p.evaluate(()=>{
      const rames=window.regie.scene.rames
      return {chargees:[...rames.keys()],visibles:[...rames].filter(([,o])=>o.groupe.visible).map(([k])=>k).sort()}
    })
    assert.deepEqual(etat.visibles,id==='trio'?['atlantique','duplex','m']:[id])
    if(!anciennes.includes(id))assert(!etat.chargees.some(id=>anciennes.includes(id)))
  }
}

async function verifierFormats(p){
  for(const [width,height] of formats){
    await p.setViewportSize({width,height})
    const defauts=await p.evaluate(async()=>{
      await document.fonts.ready
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
      const erreurs=[]
      const controles=[...document.querySelectorAll('#studio :is(a,button,#st-titre,#st-ref)')]
        .filter(e=>e.checkVisibility({visibilityProperty:true}))
      const nom=e=>e.dataset.s||e.dataset.jalon||e.id||e.innerText
      for(const [i,e]of controles.entries()){
        const a=e.getBoundingClientRect()
        if(a.left< -1||a.top< -1||a.right>innerWidth+1||a.bottom>innerHeight+1)
          erreurs.push(nom(e)+' hors écran')
        for(const f of controles.slice(i+1)){
          const b=f.getBoundingClientRect()
          if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
            erreurs.push(nom(e)+' recouvre '+nom(f))
        }
      }
      return erreurs
    })
    assert.deepEqual(defauts,[],width+' × '+height+' · '+defauts.join(', '))
  }
}

try{
  const p=await navigateur.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'})
  const clic=s=>p.locator(s).click()
  p.setDefaultTimeout(75000)
  p.on('pageerror',err=>erreurs.push(err.message))
  p.on('response',r=>{if(r.status()>=400)erreurs.push(r.status()+' '+r.url())})
  p.on('request',r=>{
    const fichier=new URL(r.url()).pathname.match(/\/studio\/modeles\/(.+)\.glb$/)
    if(fichier)charges.push(fichier[1])
  })
  await p.goto(entree.href,{waitUntil:'domcontentloaded'})
  await attendre(p,'patrick')
  assert.deepEqual(charges,['patrick'])
  assert.deepEqual(await p.locator('[data-jalon] time').allTextContents(),etapes.map(e=>String(e.annee)))
  await clic('#st-defiler')
  await attendre(p,'argent')
  await clic('#st-defiler')
  assert.equal(await p.locator('#st-defiler').getAttribute('aria-pressed'),'false')
  await verifierFormats(p)
  await p.reload({waitUntil:'domcontentloaded'})
  await attendre(p,'argent')
  await clic('[data-jalon=argent]')
  await p.keyboard.press('Home')
  await attendre(p,'patrick')
  for(const {id} of etapes.slice(1)){
    await p.keyboard.press('ArrowRight')
    await attendre(p,id)
  }
  await p.keyboard.press('ArrowLeft')
  await attendre(p,'atlantique')
  await verifierFormats(p)
  await p.keyboard.press('End')
  await attendre(p,'m')
  await clic('#st-defiler')
  await attendre(p,'patrick')
  await clic('[data-s=tour]')
  await p.locator('#studio.st-discret').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('#studio:not(.st-discret)').waitFor()
  assert.equal(await p.locator('#st-defiler').getAttribute('aria-pressed'),'false')
  await clic('[data-monde=foret]')
  await attendre(p,'patrick','historique','foret')
  await clic('.st-modes [data-mode=inoui]')
  await attendre(p,'trio','inoui')
  await verifierFormats(p)
  await p.goBack()
  await attendre(p,'patrick','historique','foret')
  await p.goForward()
  await attendre(p,'trio','inoui')
  const bouton=p.locator('.st-modes [data-mode=historique]')
  const position=await bouton.boundingBox()
  await clic('.st-modes [data-mode=historique]')
  await attendre(p,'patrick')
  assert.deepEqual(await bouton.boundingBox(),position,'Le sélecteur a bougé au clic')
  assert.equal(await p.locator('.st-header nav>a:visible').count(),1)
  assert.equal(await p.locator('.st-header nav>a:visible').getAttribute('href'),'histoire/patrick/')
  assert.deepEqual(erreurs,[])
  console.log('Chronologie, sept étapes, lecture, navigation, travelling et formats validés.')
}finally{
  await navigateur.close()
}
