// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/variantes.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
url.hash='photos'
url.searchParams.delete('photo')
const noms={jour:'Jour',soir:'Soir',fond:'Studio'}
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const echecs=[]

async function verifier(page,id){
  const {width,height}=page.viewportSize()
  const contexte=width+'×'+height+' '+id
  const el=s=>page.locator(s)
  const action=k=>el('#tirage [data-photo-action="'+k+'"]')
  const bouton=k=>el('#tirage [data-ambiance="'+k+'"]')
  const filtre=el('#photos .ph-lumiere select')
  const grille=el('#photos .ph-vue img')
  const photo=el('#tirage .ph-ecran img')
  const cadrage=()=>photo.evaluate(img=>{
    const m=new DOMMatrix(getComputedStyle(img).transform)
    return [m.a,m.d,m.e,m.f]
  })
  let portrait=height>width
  const fichier=(sujet,amb)=>id+'-studio-'+amb+'-'+sujet
  const source=f=>'planches/'+f+'.webp'
  const ouvrir=(sujet,amb)=>el('#photos .ph-vue:has(img[data-original="'+source(fichier(sujet,amb))+'"])').click()
  const rames=el('#photos .ph-titre select')
  if(await rames.inputValue()!==id)await rames.selectOption(id)
  await el('#photos .ph-vue img[data-original^="planches/'+id+'-studio-"]').first().waitFor()
  await page.evaluate(()=>document.fonts.ready)
  const toutes=await grille.evaluateAll(imgs=>imgs.map(img=>img.dataset.original))
  const partielle=toutes.length===42
  assert.ok(toutes.length===74||(partielle&&['atlantique','reseau'].includes(id)),contexte+' nombre de vues '+toutes.length)

  async function vue(sujet,amb,attendu,lumiere=''){
    const f=fichier(sujet,amb)
    const diagnostic=contexte+' '+f
    await el('#tirage[open]').waitFor()
    const param=new URL(page.url()).searchParams
    assert.equal(param.get('rame'),id,diagnostic)
    assert.equal(param.get('photo'),f,diagnostic)
    assert.equal(await filtre.inputValue(),lumiere,diagnostic)
    const liste=lumiere?toutes.filter(s=>s.startsWith('planches/'+id+'-studio-'+lumiere+'-')):toutes
    const i=liste.indexOf(source(f))
    assert.ok(i>=0,diagnostic)
    assert.equal(await el('#tirage .ph-index').innerText(),String(i+1).padStart(2,'0')+' / '+liste.length,diagnostic)
    assert.ok((await el('#tirage .ph-detail').innerText()).endsWith(noms[amb]),diagnostic)
    assert.equal(await action('format').getAttribute('aria-pressed'),String(portrait),diagnostic)
    if(sujet==='profil'&&amb==='fond'){
      const titre=portrait?'Vue plongeante':'La motrice de profil'
      assert.equal(await el('#titre-photo').textContent(),titre,diagnostic)
      assert.ok((await el('#tirage .ph-ecran img').getAttribute('alt')).startsWith(titre+' · '),diagnostic)
    }
    const original=new URL(source(f+(portrait?'-tel':'')),page.url()).href
    assert.equal(await el('#tirage .ph-original').evaluate(a=>a.href),original,diagnostic)
    assert.equal(await photo.evaluate(img=>img.src),original,diagnostic)
    await page.waitForFunction(src=>{
      const img=document.querySelector('#tirage .ph-ecran img')
      return img.complete&&img.currentSrc===src&&img.naturalWidth>0
    },original)
    if(attendu)assert.deepEqual(await cadrage(),attendu,diagnostic+' cadrage')
    const choix=Object.keys(noms).filter(k=>toutes.includes(source(fichier(sujet,k))))
    for(const k of Object.keys(noms)){
      const visible=await bouton(k).isVisible()
      if(choix.length===1&&k===amb&&!visible)continue
      assert.equal(visible,choix.includes(k),diagnostic+' disponibilité '+k)
      if(visible)assert.equal(await bouton(k).getAttribute('aria-pressed'),String(k===amb),diagnostic+' sélection '+k)
    }
    const couverts=await el('#tirage button:visible,#tirage a:visible').evaluateAll(elements=>elements.filter(b=>{
      const r=b.getBoundingClientRect()
      return r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight||
        !b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    }).map(b=>b.dataset.ambiance||b.dataset.photoAction||b.className))
    assert.deepEqual(couverts,[],diagnostic+' commandes coupées ou couvertes')
  }

  async function deplacer(){
    for(let i=0;i<3;i++)await action('plus').click()
    await page.keyboard.press('Shift+ArrowLeft')
    await page.keyboard.press('Shift+ArrowDown')
    const cadre=await cadrage()
    assert.ok(cadre[0]>1&&cadre[2]>0&&cadre[3]<0,contexte+' agrandissement et déplacement')
    return cadre
  }

  const initial=[1,1,0,0]
  const depart=partielle?'fond':'jour'
  await ouvrir('motrice',depart)
  await vue('motrice',depart,initial)
  const cadre=await deplacer()
  if(!partielle){
    await bouton('soir').click()
    await vue('motrice','soir',cadre)
    await page.keyboard.press('l')
    await vue('motrice','fond',cadre)
  }
  await page.keyboard.press('l')
  await vue('motrice',depart,cadre)
  await action('fermer').click()

  if(!partielle){
    await ouvrir('profil','jour')
    await vue('profil','jour',initial)
    const profil=await deplacer()
    await bouton('soir').click()
    await vue('profil','soir',profil)
    await bouton('fond').click()
    await vue('profil','fond',initial)
    await deplacer()
    await bouton('jour').click()
    await vue('profil','jour',initial)
    await action('fermer').click()
  }

  await filtre.selectOption('jour')
  await ouvrir('bord-premiere','jour')
  await vue('bord-premiere','jour',initial,'jour')
  if(width===1440){
    await action('format').click()
    portrait=!portrait
    await vue('bord-premiere','jour',initial,'jour')
  }
  const salle=await deplacer()
  await bouton('soir').click()
  await vue('bord-premiere','soir',salle,'soir')
  await page.keyboard.press('l')
  await vue('bord-premiere','jour',salle,'jour')
  await page.keyboard.press('l')
  await vue('bord-premiere','soir',salle,'soir')
  const prefixe='planches/'+id+'-studio-soir-'
  const soir=toutes.filter(s=>s.startsWith(prefixe))
  const suivant=(soir.indexOf(source(fichier('bord-premiere','soir')))+1)%soir.length
  await action('apres').click()
  await vue(soir[suivant].slice(prefixe.length,-5),'soir',initial,'soir')
  await action('avant').click()
  await vue('bord-premiere','soir',initial,'soir')
  await page.keyboard.press('Escape')
  await el('#tirage').waitFor({state:'hidden'})
  assert.deepEqual(await grille.evaluateAll(imgs=>imgs.map(img=>img.dataset.original)),soir,contexte+' grille du soir')
  await filtre.selectOption('')
  console.log('OK',contexte,toutes.length,'vues')
}

try{
  for(const [width,height] of [[1440,900],[390,844],[320,568],[844,390]]){
    const page=await navigateur.newPage({viewport:{width,height},hasTouch:true,reducedMotion:'reduce'})
    page.setDefaultTimeout(60000)
    page.on('pageerror',e=>echecs.push(width+' '+e.message))
    await page.goto(url.href,{waitUntil:'domcontentloaded'})
    await page.locator('#photos .ph-titre select').waitFor()
    const ids=await page.locator('#photos .ph-titre option').evaluateAll(options=>options.map(o=>o.value))
    assert.ok(ids.length>=2,'Choix des rames')
    const essais=new Set([ids[0],ids.at(-1)])
    if(width===1440)for(const id of ['reseau','atlantique'])essais.add(id)
    for(const id of essais)await verifier(page,id)
    await page.close()
  }
}finally{
  await navigateur.close()
}
assert.deepEqual(echecs,[],'Erreurs dans la photothèque')
