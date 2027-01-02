// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/studio.mjs http://127.0.0.1:8000/
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const racine=new URL(process.argv[2]||'http://127.0.0.1:8000/')
assert(racine.pathname.endsWith('/'))
const studio=new URL('./',racine)
const rames={m:'TGV M',duplex:'Duplex',atlantique:'Atlantique',oceane:'Océane',reseau:'Réseau'}
const erreurs=[]
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})

async function ouvrir(width,height,mobile=false){
  const p=await navigateur.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
    deviceScaleFactor:mobile?2:1,reducedMotion:mobile?'reduce':'no-preference'})
  p.setDefaultTimeout(75000)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('response',r=>{if(r.status()>=400)erreurs.push(r.status()+' '+r.url())})
  await p.goto(studio.href,{waitUntil:'domcontentloaded'})
  await attendre(p,'trio')
  return p
}

async function attendre(p,id,decor='studio'){
  const actif='#studio.st-pret[data-modele="'+id+'"][data-decor="'+decor+'"]'
  await p.locator(actif+', #st-erreur:visible, #st-toast:visible').first().waitFor()
  assert(await p.locator(actif).isVisible(),id+' · '+decor+' · '+erreurs.join(', '))
  await p.locator('#st-raccord').waitFor({state:'hidden'})
  const u=new URL(p.url())
  if(id==='trio')assert(['','#studio'].includes(u.hash))
  else assert.equal(u.hash,'#studio')
  assert.equal(u.searchParams.get('modele'),id==='trio'?null:id)
  assert.equal(u.searchParams.get('decor'),decor==='studio'?null:decor)
  assert.equal(await p.locator('[data-monde][aria-pressed=true]').getAttribute('data-monde'),decor)
  if(id==='trio'){
    assert.deepEqual(await p.locator('[data-choix]:visible').evaluateAll(l=>l.map(b=>b.dataset.choix).sort()),
      ['atlantique','duplex','m'])
    // Un bouton déplacé en left/top saute d'un pixel CSS à la fois lors du
    // tramage, même si le DOM conserve une position fractionnaire.
    const erreur=await p.locator('[data-choix]:visible').evaluateAll(boutons=>boutons.some(b=>{
      const s=getComputedStyle(b)
      return s.transform==='none'||parseFloat(s.left)!==0||parseFloat(s.top)!==0
    }))
    assert(!erreur,'Les étiquettes du trio doivent suivre la caméra en précision subpixel')
  }else{
    assert.equal(await p.locator('#st-titre').textContent(),rames[id])
    assert.equal(await p.locator('[data-choix]:visible').count(),0)
    for(const page of ['photos','fichiers','volume','bord']){
      const href=await p.locator('[data-page-st="'+page+'"]').evaluate(a=>a.href)
      assert.equal(href,new URL('?rame='+id+(page==='bord'?'&espace=salon-1#volume':'#'+page),racine).href)
    }
  }
}

async function disposition(p,width,height){
  await p.setViewportSize({width,height})
  // Sur mobile le tampon WebGL peut encore avoir le format précédent
  // alors que la fenêtre a déjà changé d’orientation.
  await p.waitForFunction(([w,h])=>{
    const c=document.querySelector('#st-scene canvas')
    return innerWidth===w&&innerHeight===h&&Math.abs(c.width*h-c.height*w)<=w+h
  },[width,height])
  const defauts=await p.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))
    const defauts=[]
    const d=document.documentElement
    if(d.scrollWidth>innerWidth+1||d.scrollHeight>innerHeight+1)defauts.push('page trop grande')
    const elements=[...document.querySelectorAll('#studio :is(a,button,#st-titre,#st-ref)')]
      .filter(e=>e.checkVisibility({visibilityProperty:true}))
    const nom=e=>e.dataset.s||e.dataset.choix||e.id||e.innerText
    for(const [i,e] of elements.entries()){
      const a=e.getBoundingClientRect()
      if(a.left< -1||a.top< -1||a.right>innerWidth+1||a.bottom>innerHeight+1)
        defauts.push(nom(e)+' hors écran '+[a.left,a.top,a.right,a.bottom].map(Math.round))
      for(const f of elements.slice(i+1)){
        const b=f.getBoundingClientRect()
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
          defauts.push(nom(e)+' recouvre '+nom(f))
      }
    }
    return defauts
  })
  assert.deepEqual(defauts,[],width+' × '+height+' · '+defauts.join(', '))
}

async function camera(p){
  // Observer la prochaine image puis rétablir immédiatement la méthode de rendu.
  // Les changements de point de vue passent tous par les commandes publiques.
  const sonde=await p.evaluateHandle(async()=>{
    const {SceneStudio}=await import(new URL('vitrine/studio/scene.mjs',document.baseURI).href)
    const proto=SceneStudio.prototype,tracer=proto.tracer,sonde={}
    proto.tracer=function(...args){
      proto.tracer=tracer
      sonde.scene=this
      return tracer.apply(this,args)
    }
    return sonde
  })
  const bouton=s=>p.locator('[data-s="'+s+'"]').click()
  const cadre=async()=>{
    await p.waitForFunction(({scene:s})=>s&&!s.enCours&&!s.film,sonde)
    return sonde.evaluate(({scene:s})=>[...s.camera.position.toArray(),...s.orbite.target.toArray(),s.camera.fov])
  }
  // Le dernier pas de l’amortissement peut encore déplacer l’œil de
  // quelques millimètres. Un centimètre représente moins d’un pixel ici.
  const proche=(a,b)=>a.every((x,i)=>Math.abs(x-b[i])<.01)
  const distance=a=>Math.hypot(...a.slice(0,3).map((x,i)=>x-a[i+3]))
  const glisser=async()=>{
    await p.mouse.move(680,440)
    await p.mouse.down()
    await p.mouse.move(786,464,{steps:5})
    await p.mouse.up()
  }
  await bouton('recentrer')
  const origine=await cadre()
  await p.mouse.move(680,440)
  await p.mouse.wheel(0,-360)
  await p.waitForFunction(({scene:s})=>s.manuel,sonde)
  const zoom=await cadre()
  assert(distance(zoom)<distance(origine)-.1,'La molette doit rapprocher la caméra')
  await glisser()
  const tourne=await cadre()
  assert(!proche(zoom,tourne),'La caméra doit pivoter au glisser')
  for(const decor of ['foret','alpes','studio']){
    await p.locator('[data-monde="'+decor+'"]').click()
    await attendre(p,'m',decor)
    assert(proche(tourne,await cadre()),'Perte du cadrage dans le décor '+decor)
  }
  await p.keyboard.press('r')
  assert(proche(origine,await cadre()),'R doit retrouver le cadre de départ')
  for(const [nom,geste] of [
    ['clic',()=>p.mouse.click(680,440)],['glisser',glisser],
    ['molette',()=>p.mouse.wheel(0,90)],['Échap',()=>p.keyboard.press('Escape')]
  ]){
    await bouton('tour')
    await p.locator('#studio.st-discret').waitFor()
    await p.waitForFunction(({scene:s})=>!!s.film,sonde)
    const depart=await sonde.evaluate(({scene:s})=>s.camera.position.toArray())
    await p.waitForFunction(([{scene:s},a])=>s.camera.position.toArray().some((x,i)=>Math.abs(x-a[i])>.01),[sonde,depart])
    await geste()
    await p.locator('#studio:not(.st-discret)').waitFor({timeout:5000})
    assert(await sonde.evaluate(({scene:s})=>!s.film&&s.orbite.enabled),'Travelling encore actif après '+nom)
  }
  await sonde.dispose()
}

async function ordinateur(){
  const p=await ouvrir(1366,900)
  const bouton=s=>p.locator('[data-s="'+s+'"]').click()
  await disposition(p,1366,900)
  // Cliquer sur la caisse à hauteur du pare-brise, sans utiliser son étiquette.
  for(const id of ['duplex','atlantique','m']){
    const b=await p.locator('[data-choix="'+id+'"]').boundingBox()
    const x=b.x+b.width/2,y=450
    assert(await p.evaluate(([x,y])=>document.elementFromPoint(x,y).matches('#st-scene canvas'),[x,y]))
    await p.mouse.click(x,y)
    await attendre(p,id)
    if(id!=='m'){await bouton('retour');await attendre(p,'trio')}
  }
  console.log('Trio · sélection des trois motrices à la souris')
  await camera(p)
  await bouton('aide')
  await p.locator('#st-aide[open]').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('#st-aide').waitFor({state:'hidden'})
  for(const masquer of [()=>p.keyboard.press('h'),()=>bouton('discret')]){
    await masquer()
    await p.locator('#st-bas').waitFor({state:'hidden'})
    await p.keyboard.press('Escape')
    await p.locator('#st-bas').waitFor()
  }
  console.log('Caméra · zoom, rotation, trois décors, travelling, aide et raccourcis')
  for(const id of ['duplex','atlantique','oceane','reseau','trio']){
    await bouton('apres')
    await attendre(p,id)
  }
  await p.keyboard.press('ArrowLeft')
  await attendre(p,'reseau')
  await bouton('avant')
  await attendre(p,'oceane')
  for(const [page,cible] of [
    ['photos','#photos .ph-vue img[src]'],['fichiers','#f-liste .f-ouverture'],
    ['volume','#plateau[data-modele="oceane"] canvas[data-pose="depart"]'],
    ['bord','#plateau[data-modele="oceane-salon-1"] canvas[data-pose="siege"]'],
    ['modeles','a[href*="tgv-m/"]']
  ]){
    await p.locator(page==='modeles'?'#st-haut a[href="rames/"]':'[data-page-st="'+page+'"]').click()
    await p.locator(cible).first().waitFor()
    if(page==='modeles')assert.equal(p.url(),new URL('rames/',racine).href)
    else assert.equal(new URL(p.url()).searchParams.get('rame'),'oceane')
    await p.goBack()
    await attendre(p,'oceane')
  }
  await p.close()
  console.log('Cinq rames · photos, fichiers, visite 3D, salon Océane, catalogue et retour navigateur')
}

async function mobile(){
  const p=await ouvrir(390,844,true)
  for(const id of ['trio','atlantique']){
    if(id!=='trio')await p.locator('[data-choix="atlantique"]').tap()
    for(const [w,h] of [[320,568],[568,320],[667,375],[844,390],[390,844]]){
      await disposition(p,w,h)
      await attendre(p,id)
    }
  }
  await p.locator('#st-tour').tap()
  await p.locator('#studio.st-discret').waitFor()
  await p.touchscreen.tap(195,380)
  await p.locator('#studio:not(.st-discret)').waitFor()
  await p.locator('[data-page-st="bord"]').tap()
  await p.locator('#plateau[data-modele="atlantique-salon-1"] canvas[data-pose="siege"]').waitFor()
  assert.equal(new URL(p.url()).searchParams.get('espace'),'salon-1')
  await p.close()
  console.log('Mobile · cinq tailles, toucher, arrêt du travelling et salon de l’Atlantique')
}

try{
  await ordinateur()
  await mobile()
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
