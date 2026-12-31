// Retarder seulement la rame commandée, comme sur une connexion mobile.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const adresse=new URL('?modele=atlantique#studio',process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})

async function essai(mobile){
  const p=await navigateur.newPage({viewport:mobile?{width:390,height:844}:{width:1400,height:840},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1, reducedMotion:mobile?'reduce':'no-preference'})
  p.setDefaultTimeout(45000)
  const erreurs=[]
  p.on('pageerror',e=>erreurs.push(e.message))
  const agir=s=>mobile?p.locator(s).tap():p.locator(s).click()
  const suivant=()=>agir('[data-s="apres"]')
  const filmer=()=>agir('[data-s="filmer"]')
  const volume=async (id,decor='studio')=>{
    await p.locator('#studio.st-pret[data-modele="'+id+'"][data-decor="'+decor+'"]').waitFor()
    const u=new URL(p.url())
    assert.equal(u.searchParams.get('modele')||'trio',id)
    assert.equal(u.searchParams.get('decor')||'studio',decor)
  }
  async function retenir(id,actions,echec=false){
    const motif='**/vitrine/studio/modeles/'+id+'.glb'
    let ouvre
    const feu=new Promise(ok=>{ouvre=ok})
    await p.route(motif,async route=>{
      await feu
      return echec?route.abort('failed'):route.continue()
    },{times:1})
    try{
      const demande=p.waitForRequest(motif)
      await suivant()
      await demande
      await actions()
    }finally{ouvre()}
  }
  try{
    await p.goto(adresse.href,{waitUntil:'domcontentloaded'})
    await volume('atlantique')
    const capture=await p.locator('[data-s="filmer"]').isVisible()
    await retenir('oceane',async()=>{
      await agir('[data-monde="foret"]')
      if(capture)await filmer()
      else await agir('#st-tour')
    })
    await p.locator('#studio[data-decor="foret"]').waitFor()
    assert.equal(await p.locator('#studio').getAttribute('data-modele'),'oceane','La commande de décor a annulé la rame')
    await volume('oceane','foret')
    assert(await p.locator('#st-raccord').isHidden(),'Deux trains en surimpression')
    if(capture){
      await p.locator('#st-prise').waitFor()
      await p.waitForTimeout(1000)
      await agir('#st-prise')
      const lien=p.locator('#st-clip[open] a[download]')
      await lien.waitFor()
      assert.match(await lien.getAttribute('download'),/^tgv-3d-oceane-foret\.(webm|mp4)$/)
      await p.keyboard.press('Escape')
      await p.locator('#st-clip').waitFor({state:'hidden'})
    }else{
      await p.locator('#studio.st-discret').waitFor()
      await p.keyboard.press('Escape')
    }
    await retenir('reseau',async()=>{
      await suivant()
      await volume('trio')
    })
    await p.waitForLoadState('networkidle')
    assert.equal(await p.locator('#studio').getAttribute('data-modele'),'trio')
    // Le trio a déjà chargé le M et le Duplex. Repartir d’une page qui
    // n’a que l’Atlantique pour retarder les deux autres GLB à la demande.
    await p.goto(adresse.href,{waitUntil:'domcontentloaded'})
    await volume('atlantique')
    await retenir('oceane',async()=>{
      if(capture)await filmer()
      else await agir('#st-tour')
      await p.keyboard.press('Escape')
    })
    await volume('oceane')
    await p.waitForTimeout(260)
    assert(await p.locator('#studio:not(.st-discret)').isVisible(),'Démarrage après Échap')
    await retenir('reseau',()=>agir('#st-tour'),true)
    await p.locator('#st-toast').waitFor()
    assert(await p.locator('#studio:not(.st-discret)[data-modele="oceane"]').isVisible(),'En cas d’erreur la rame initiale doit rester active')
    await suivant()
    await volume('reseau')
    assert(await p.locator('#studio:not(.st-discret)').isVisible(),'Démarrage après une nouvelle sélection')
    assert(await p.locator('#st-wait').isHidden())
    assert.deepEqual(erreurs,[])
    console.log(mobile?'Mobile':'Ordinateur',capture?'· prise Océane en forêt':'· travelling Océane en forêt','· flèches rapides, annulation et nouvel essai vérifiés')
  }finally{await p.close()}
}
try{
  await essai(false)
  await essai(true)
}finally{await navigateur.close()}
