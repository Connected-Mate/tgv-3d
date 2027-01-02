// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/patrimoine.mjs http://127.0.0.1:8000/
// Un seul onglet à la fois. Les fichiers sont vérifiés sans lancer de téléchargement.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH,PLAYWRIGHT_TIMEOUT}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const racine=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const timeout=Number(PLAYWRIGHT_TIMEOUT)||75000
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout,args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})
const fiches={
  patrick:{nom:'Patrick',numero:'01',longueur:'200,19 m',n:8},
  argent:{nom:'Atlantique',numero:'361',longueur:'237,59 m',n:10}
}
const erreurs=[]
const images=p=>p.evaluate(()=>new Promise(fin=>requestAnimationFrame(()=>requestAnimationFrame(()=>fin()))))
const commande=(p,nom)=>p.locator('[data-ph="'+nom+'"]')
const select=p=>p.locator('.ph-angles select')
const param=(p,k)=>new URL(p.url()).searchParams.get(k)
const pose=(p,point,t='0.000',sens=1)=>p.locator(
  '#ph-volume canvas[data-pose="'+point+'"][data-mouvement=non][data-porte="'+t+'"][data-cote="'+sens+'"]').waitFor()

async function page(mobile){
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800}
  const p=await navigateur.newPage({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(timeout)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('response',r=>{if(r.status()>=400)erreurs.push(r.status()+' '+r.url())})
  p.on('request',r=>{
    const f=new URL(r.url()).pathname
    const maquette=f.match(/\/(?:historique|glb|studio\/modeles)\/([^/]+)\.glb$/)
    if(maquette&&!['patrick','argent','voie','catenaire'].includes(maquette[1]))
      erreurs.push('Maquette inattendue '+f)
  })
  // Recueillir le lien partagé sans lire ni écrire le presse-papiers de la machine.
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async lien=>{window.lienCopie=lien}}}))
  return p
}

async function attendre(p,id){
  const {nom,numero,longueur,n}=fiches[id]
  const actif='#ph-volume[data-modele="'+id+'"][aria-busy=false]'
  await p.locator(actif+', .ph-sans:visible').first().waitFor()
  assert.ok(await p.locator(actif).isVisible(),id+' · '+erreurs.join(', '))
  assert.equal(new URL(p.url()).hash,'#patrimoine')
  assert.equal(param(p,'mode'),'historique')
  assert.equal(param(p,'modele'),id)
  assert.equal(await p.locator('[data-ancien][aria-pressed=true]').getAttribute('data-ancien'),id)
  assert.deepEqual(await p.locator('[data-ancien]').allTextContents(),['Patrick','Atlantique'])
  assert.equal(await p.locator('.ph-nom h1').textContent(),nom)
  assert.ok((await p.title()).includes(numero))
  const dimensions=await p.locator('.ph-nom span').textContent()
  assert.ok(dimensions.includes(longueur)&&dimensions.includes(n+' voitures'))
  assert.deepEqual(await p.locator('[data-caisse] span').allTextContents(),
    ['M1',...Array.from({length:n},(_,i)=>i===3?'Bar':String(i+1)),'M2'])
  assert.ok(await p.locator('.ph-indep').isVisible())
  assert.ok(await commande(p,'ouvrir').isEnabled())
  await images(p)
}

async function fichiers(p,id){
  const {nom,numero}=fiches[id]
  await commande(p,'fichiers').click()
  const fenetre=p.locator('.ph-fichiers[open]')
  await fenetre.waitFor()
  assert.equal(await fenetre.locator('h2').textContent(),nom+' · '+numero)
  await p.waitForFunction(()=>[...document.querySelectorAll('.ph-liens a span')].every(e=>e.textContent.endsWith(' Mo')))
  assert.deepEqual(await fenetre.locator('[data-format] b').allTextContents(),['GLB','Blender','USDZ'])
  const sha=await p.locator('html').getAttribute('data-revision')
  for(const ext of ['glb','blend','usdz']){
    const lien=fenetre.locator('[data-format="'+ext+'"]')
    const debut=sha?'https://raw.githubusercontent.com/Connected-Mate/tgv-3d/'+sha+'/':''
    assert.equal(await lien.getAttribute('href'),debut+'historique/'+id+'.'+ext)
    assert.ok(await lien.evaluate(a=>a.hasAttribute('download')||a.target==='_blank'&&a.relList.contains('noopener')))
    assert.match(await lien.locator('span').textContent(),/^\d+(?:,\d)? Mo$/)
  }
  assert.match(await fenetre.locator('.ph-sources').getAttribute('href'),/\/forge\/HISTOIRE\.md$/)
  const avant=p.url()
  await p.keyboard.press('p')
  assert.equal(p.url(),avant)
  await p.keyboard.press('Escape')
  await fenetre.waitFor({state:'hidden'})
}

async function formats(p,tailles){
  await p.evaluate(()=>document.fonts.ready)
  for(const [width,height] of tailles){
    await p.setViewportSize({width,height})
    await images(p)
    const soucis=await p.evaluate(()=>{
      const erreurs=[]
      const controles=document.querySelectorAll('#patrimoine :is(button,a,select)')
      for(const e of controles){
        const r=e.getBoundingClientRect()
        if(!r.width||!r.height)continue
        const nom=e.dataset.ph||e.getAttribute('aria-label')
        if(r.left< -1||r.top< -1||r.right>innerWidth+1||r.bottom>innerHeight+1)erreurs.push(nom+' hors écran')
        if(!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))erreurs.push(nom+' masqué')
      }
      if(getComputedStyle(document.querySelector('.ph-nom')).opacity==='0')erreurs.push('Titre absent')
      return erreurs
    })
    assert.deepEqual(soucis,[],width+' × '+height+' · '+soucis.join(', '))
  }
}

// Observer le rendu réel pendant le redimensionnement suivant. La méthode
// d’origine est restaurée avant même de dessiner cette première image.
async function observer(p){
  return p.evaluateHandle(async()=>{
    const {Volume}=await import(new URL('./vitrine/volume.mjs',document.baseURI).href)
    const tracer=Volume.prototype.tracer
    let volume
    Volume.prototype.tracer=function(...args){
      Volume.prototype.tracer=tracer
      volume=this
      return tracer.apply(this,args)
    }
    return ()=>volume
  })
}

async function acces(suivi,id,cote){
  const valeur=await suivi.evaluate(lire=>{
    const v=lire()
    const ecarts=v.pistes.map(({cote,courbe,noeud})=>{
      const repos=courbe.evaluate(0)
      const delta=noeud.position.distanceTo(noeud.position.clone().fromArray(repos))
      return [cote,delta]
    })
    return {n:ecarts.length,ouverts:ecarts.filter(([,d])=>d>.04).map(([c])=>c),
      erreur:v.rendu.getContext().getError(),id:v.identifiant}
  })
  assert.equal(valeur.id,id)
  assert.equal(valeur.erreur,0)
  assert.equal(valeur.n,4*fiches[id].n)
  assert.deepEqual(valeur.ouverts,cote?Array(2*fiches[id].n).fill(cote):[])
}

async function orienter(p,suivi,tactile){
  const {x,y,width,height}=await p.locator('#ph-volume canvas').boundingBox()
  const cadre=()=>suivi.evaluate(lire=>lire().vue.cadrageLibre())
  const avant=await cadre()
  const trajet=Array.from({length:9},(_,i)=>({x:x+width*(.57-.017*i),y:y+height*.48}))
  if(tactile){
    const cdp=await p.context().newCDPSession(p)
    const geste=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    try{
      await geste('touchStart',[trajet[0]])
      for(const point of trajet.slice(1))await geste('touchMove',[point])
      await geste('touchEnd',[])
    }finally{await cdp.detach()}
  }else{
    await p.mouse.move(trajet[0].x,trajet[0].y)
    await p.mouse.down()
    await p.mouse.move(trajet[1].x,trajet[1].y)
    // La main s’arrête au-delà des 400 ms de temporisation sans relâcher le bouton.
    await p.waitForTimeout(550)
    for(const {x,y} of trajet.slice(2))await p.mouse.move(x,y)
    await p.mouse.up()
  }
  await images(p)
  const apres=await cadre()
  assert.ok(Math.abs(+apres.split(',')[3]-avant.split(',')[3])>.03)
  await p.waitForFunction(c=>new URL(location.href).searchParams.get('cadre')===c,apres,{timeout:3500})
  assert.equal(await p.locator('body').evaluate(b=>b.classList.contains('glisse')),false)
}

async function bureau(){
  const p=await page(false)
  const bouton=nom=>commande(p,nom)
  const caisse=n=>p.locator('[data-caisse="'+n+'"]')
  const angle=async(point,n=0)=>{
    await select(p).selectOption(point)
    await pose(p,point)
    assert.equal(param(p,'point'),point==='depart'?null:point)
    assert.equal(param(p,'voiture'),n?String(n):null)
    assert.equal(await p.locator('[data-caisse][aria-pressed=true]').count(),point==='ensemble'?0:1)
  }
  await p.goto(new URL('?mode=historique&modele=patrick&decor=foret#studio',racine).href,{waitUntil:'domcontentloaded'})
  await p.locator('#studio.st-pret[data-mode=historique][data-modele=patrick][data-decor=foret]').waitFor()
  await p.locator('#st-raccord').waitFor({state:'hidden'})
  await p.locator('[data-page-st=volume]').click()
  await attendre(p,'patrick')
  const suivi=await observer(p)
  await formats(p,[[810,700],[1024,726],[1366,800]])
  await fichiers(p,'patrick')
  assert.ok(await bouton('precedent').isDisabled())
  for(const point of ['nez','roues','raccord','toit','ensemble'])await angle(point)
  assert.equal(await p.locator('.ph-centre strong').textContent(),fiches.patrick.longueur)
  await bouton('plus').click()
  assert.ok(+param(p,'cadre').split(',')[6]>1)
  await bouton('origine').click()
  await pose(p,'depart')
  await orienter(p,suivi,false)
  console.log('OK rotation à la souris, zoom et cadrages de la motrice')
  await caisse(4).click()
  await pose(p,'voiture')
  assert.equal(await p.locator('.ph-centre strong').textContent(),'Voiture-bar')
  assert.equal(param(p,'cadre'),null)
  await angle('porte',4)
  assert.ok(await suivi.evaluate(lire=>{
    const v=lire(),bar=v.spec.caisses[3]
    return v.vue.centre.x>bar.center&&Math.abs(v.vue.centre.x-bar.porte)<.5
  }),'La porte du bar est côté voiture 5')
  await p.emulateMedia({reducedMotion:'no-preference'})
  await bouton('ouvrir').click()
  await p.waitForFunction(()=>{
    const t=Number(document.querySelector('#ph-volume canvas').dataset.porte)
    return t>0&&t<2.4
  })
  await pose(p,'porte','2.400')
  await acces(suivi,'patrick',1)
  await p.emulateMedia({reducedMotion:'reduce'})
  await p.keyboard.press('f')
  await pose(p,'porte','2.400',-1)
  await acces(suivi,'patrick',-1)
  console.log('OK Sud-Est, portes et marchepieds indépendants sur chaque flanc')
  assert.equal(param(p,'sens'),'droite')
  assert.equal(param(p,'portes'),'ouvertes')
  assert.equal(await bouton('ouvrir').getAttribute('aria-label'),'Fermer les portes')
  await p.keyboard.press('p')
  await pose(p,'porte','0.000',-1)
  await acces(suivi,'patrick',0)
  await p.keyboard.press('r')
  await pose(p,'depart')
  await caisse(9).click()
  assert.ok(await bouton('suivant').isDisabled())
  await p.locator('[data-ancien=argent]').click()
  await attendre(p,'argent')
  assert.equal(param(p,'voiture'),'11')
  assert.equal(await p.locator('.ph-centre strong').textContent(),'Motrice arrière')
  assert.equal(await caisse(11).getAttribute('aria-pressed'),'true')
  await bouton('precedent').click()
  await pose(p,'voiture')
  assert.equal(param(p,'voiture'),'10')
  await fichiers(p,'argent')
  await bouton('ouvrir').click()
  await pose(p,'porte','2.400')
  await acces(suivi,'argent',1)
  await bouton('soir').click()
  await p.waitForURL(u=>u.searchParams.get('ambiance')==='soir')
  await p.keyboard.press('v')
  await p.waitForURL(u=>u.searchParams.get('voie')==='1')
  assert.ok(await suivi.evaluate(lire=>{
    const v=lire()
    return v.heure.value===1&&v.lampes.value===1&&v.accessoires.get('voie')?.visible
  }))
  await bouton('plus').click()
  await bouton('partager').click()
  const lien=await p.evaluate(()=>window.lienCopie)
  assert.equal(lien,p.url())
  assert.equal(param(p,'cadre'),await suivi.evaluate(lire=>lire().vue.cadrageLibre()))
  await suivi.dispose()
  await p.close()
  return lien
}

async function telephone(lien){
  const p=await page(true)
  await p.goto(lien,{waitUntil:'domcontentloaded'})
  await attendre(p,'argent')
  await pose(p,'porte','2.400')
  assert.equal(p.url(),lien)
  const suivi=await observer(p)
  await p.setViewportSize({width:375,height:667})
  await images(p)
  await acces(suivi,'argent',1)
  assert.equal(param(p,'cadre'),await suivi.evaluate(lire=>lire().vue.cadrageLibre()))
  for(const nom of ['soir','voie','ouvrir'])assert.equal(await commande(p,nom).getAttribute('aria-pressed'),'true')
  await commande(p,'origine').tap()
  await pose(p,'depart')
  await formats(p,[[320,568],[568,320],[667,375],[740,390],[844,390],[390,844]])
  await fichiers(p,'argent')
  await orienter(p,suivi,true)
  await p.locator('[data-caisse="4"]').tap()
  await commande(p,'ouvrir').tap()
  await pose(p,'porte','2.400')
  await p.locator('[data-ancien=patrick]').tap()
  await attendre(p,'patrick')
  await pose(p,'porte','2.400')
  await acces(suivi,'patrick',1)
  assert.equal(param(p,'voiture'),'4')
  assert.equal(await p.locator('.ph-centre strong').textContent(),'Voiture-bar')
  await suivi.dispose()
  await p.locator('.ph-retour').tap()
  await p.locator('#studio.st-pret[data-mode=historique][data-modele=patrick][data-decor=foret]').waitFor()
  const retour=new URL(p.url())
  assert.equal(retour.hash,'#studio')
  assert.deepEqual(Object.fromEntries(retour.searchParams),{mode:'historique',modele:'patrick',decor:'foret'})
  await p.close()
}

async function sansWebGL(){
  const p=await page(true)
  await p.addInitScript(()=>{
    const contexte=HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext=function(n,...suite){
      return String(n).includes('webgl')?null:contexte.call(this,n,...suite)
    }
  })
  await p.goto(new URL('?mode=historique&modele=argent#patrimoine',racine).href,{waitUntil:'domcontentloaded'})
  await p.locator('.ph-sans').waitFor()
  assert.ok(await commande(p,'ouvrir').isDisabled())
  assert.ok(await select(p).isDisabled())
  assert.ok(await commande(p,'reessayer').isEnabled())
  await fichiers(p,'argent')
  await p.close()
}

try{
  await sansWebGL()
  console.log('OK téléchargements accessibles sans WebGL')
  const lien=await bureau()
  console.log('OK deux maquettes, huit cadrages, extrémités, portes, éclairage, voie et téléchargements')
  await telephone(lien)
  console.log('OK lien partagé, vue tactile, rotation, bar et retour à la frise dans le même décor')
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
