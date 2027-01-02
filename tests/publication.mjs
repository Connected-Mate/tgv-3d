// Depuis la racine du dépôt. PLAYWRIGHT_PATH peut désigner un Playwright local.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const racine=new URL(process.argv[2]||'http://127.0.0.1:8000/')
assert(racine.pathname.endsWith('/'))
const enLigne=racine.protocol==='https:'
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const problemes=[]
const serie=['m','duplex','oceane','reseau','atlantique']
const urls=['rames/',...serie.map(id=>'rames/tgv-'+id+'/')]
const mention='Projet et dépôt indépendants, sans affiliation avec le groupe SNCF.'
const familles=new Set()
function observer(p){
  p.setDefaultTimeout(75000)
  p.on('pageerror',err=>problemes.push(err.message))
  p.on('response',r=>{if(r.status()>=400)problemes.push(r.status()+' '+r.url())})
}
async function verifier(p){
  await p.evaluate(()=>document.fonts.ready)
  const {plus,manque}=await p.evaluate(()=>({
    plus:document.documentElement.scrollWidth-innerWidth,
    manque:[...document.images].filter(im=>im.currentSrc&&im.complete&&!im.naturalWidth).map(im=>im.src)
  }))
  assert(plus<=1,'Débordement de '+plus+' pixels sur '+p.url())
  assert.deepEqual(manque,[])
}
try{
  const p=await navigateur.newPage({javaScriptEnabled:false,viewport:{width:1366,height:900}})
  observer(p)
  await p.goto(racine.href)
  assert.equal(await p.locator('#independance>span').innerText(),mention)
  assert.equal(await p.locator('#independance a.fiches').getAttribute('href'),'rames/')
  assert.equal(await p.locator('#rames>a:visible').count(),5)
  assert.equal(await p.locator('h1:visible').count(),1)
  for(const [width,height]of [[320,568],[844,390],[1366,900]]){
    await p.setViewportSize({width,height})
    await verifier(p)
  }
  await p.locator('#independance a.fiches').click()
  assert.equal(p.url(),new URL(urls[0],racine).href)
  const appellations=new Set()
  for(const [k,url] of urls.entries()){
    if(k)await p.goto(new URL(url,racine).href)
    assert.equal(await p.locator('h1').count(),1)
    assert.equal(await p.locator('aside.notice').innerText(),mention)
    const titre=await p.title()
    assert(!appellations.has(titre)&&titre.includes('3D'))
    appellations.add(titre)
    const canonique=await p.locator('link[rel=canonical]').getAttribute('href')
    assert.equal(canonique,'https://connected-mate.github.io/tgv-3d/'+url)
    const donnees=JSON.parse(await p.locator('script[type="application/ld+json"]').textContent())
    const infos=donnees['@graph'][0]
    assert.equal(infos.url,canonique)
    assert.equal(infos['@type'],k?'3DModel':'CollectionPage')
    if(k){
      const id=url.split('tgv-')[1].split('/')[0]
      const ciblePhoto=new URL(await p.locator('.reportage a[data-visite*="espace="]').getAttribute('data-visite'),p.url())
      assert.equal(ciblePhoto.searchParams.get('rame'),id)
      assert.equal(ciblePhoto.searchParams.get('espace'),['m','duplex','atlantique'].includes(id)?'bar':'salon-1')
      assert.equal(Number(ciblePhoto.searchParams.get('vue')),({m:6,duplex:1})[id]||0)
      const grosPlan=new URL(await p.locator('.visites a:last-child').getAttribute('href'),p.url())
      assert.equal(grosPlan.searchParams.get('rame'),id)
      assert.equal(grosPlan.searchParams.get('espace'),id==='reseau'?'salon-2':'salon-1')
      assert.equal(Number(grosPlan.searchParams.get('vue')),({m:7,oceane:6})[id]||5)
      assert.equal(grosPlan.hash,'#volume')
      assert.equal(infos.encoding.length,3)
      assert.equal(infos.image.length,6)
      assert.equal(await p.locator('.selection a[data-visite*="photo="][href$=".webp"] img[alt]').count(),3)
      assert.equal(await p.locator('a[data-visite][href$=".webp"]:visible').count(),6)
      const fichiers=await p.locator('a[data-visite]').evaluateAll(liens=>liens.map(l=>l.href))
      for(const src of fichiers){
        const u=new URL(src)
        if(enLigne)assert.equal(u.hostname,'raw.githubusercontent.com')
        else assert.equal(u.hostname,racine.hostname)
        assert.match(u.pathname,/\/planches\/[a-z0-9-]+\.webp$/)
        assert(!u.pathname.endsWith('-mini.webp'))
      }
      assert.equal(await p.locator('a.telecharger').count(),3)
      const lien=await p.locator('a.telecharger').first().getAttribute('href')
      const cible=new URL(lien,p.url())
      assert.equal(cible.href,new URL('glb/'+serie[k-1]+'.glb',racine).href)
      for(const a of await p.locator('a.telecharger').all()){
        const u=new URL(await a.getAttribute('href'),p.url())
        if(enLigne&&u.hostname!==racine.hostname){
          assert.equal(u.hostname,'raw.githubusercontent.com')
          assert.match(u.pathname,/^\/Connected-Mate\/tgv-3d\/[0-9a-f]{40}\//)
        }
      }
      familles.add(await p.locator('.heros h1').innerText())
    }
    for(const [width,height]of [[320,568],[390,844],[844,390],[1440,900]]){
      await p.setViewportSize({width,height})
      await verifier(p)
    }
  }
  assert.equal(familles.size,5)
  await p.close()
  console.log('Catalogue sans script · six pages, quatre tailles, quinze liens de modèles')
  const s=await navigateur.newPage({viewport:{width:1440,height:900},hasTouch:true})
  observer(s)
  await s.goto(new URL('rames/tgv-oceane/',racine).href)
  assert.equal(await s.locator('.selection a[href*="photo="] img[alt]').count(),3)
  assert.equal(await s.locator('a[data-visite][href*="rame=oceane"]').count(),6)
  await s.locator('.reportage section').first().locator('a').last().click()
  await s.locator('canvas[data-porte="2.400"]').waitFor()
  assert.equal(await s.locator('#plan').getAttribute('data-train'),'oceane')
  assert.equal(new URL(s.url()).searchParams.get('voiture'),'8')
  assert.equal(await s.locator('#aide-fiches a[href^="rames/tgv-"]').count(),5)
  await s.locator('[data-action="portes"]').tap()
  await s.locator('canvas[data-porte="0.000"]').waitFor()
  for(const [width,height]of [[1440,900],[1111,720],[920,768],[744,1024],[390,844],[320,568],[667,375],[844,390]]){
    await s.setViewportSize({width,height})
    await s.waitForTimeout(140)
    await verifier(s)
    const dims=await s.evaluate(()=>{
      const pos=sel=>document.querySelector(sel).getBoundingClientRect()
      const a=pos('.marque'),b=pos('#navigation'),c=pos('.en-tete-droite'),d=pos('#independance'),plateau=pos('#plateau')
      return {traverse:b.y>=a.bottom-1||b.left>=a.right-1&&b.right<=c.left+1,enTete:d.y>=-1,hauteur:plateau.height}
    })
    assert(dims.traverse&&dims.enTete&&dims.hauteur>=155,width+'×'+height+' '+JSON.stringify(dims))
  }
  await s.locator('#navigation a[href="#fichiers"]').tap()
  await s.locator('#f-liste .f-ouverture').waitFor()
  const archive=s.locator('#f-archive')
  const edition=await archive.locator('small').innerText()
  assert.match(edition,/^v\d+\.\d+$/)
  const base='https://github.com/Connected-Mate/tgv-3d/releases/download/'+edition+'/'
  assert.equal(await archive.getAttribute('href'),base+'tgv-3d.zip')
  const videos=s.locator('#f-liste [data-film]')
  assert.equal(await videos.count(),2)
  for(const [nom,format] of [['paysage','16:9'],['vertical','9:16']]){
    const a=s.locator('[data-film="'+nom+'"]')
    assert.equal(await a.getAttribute('href'),base+'TGV-3D-'+nom+'.mp4')
    assert.ok((await a.getAttribute('aria-label')).includes(format+' · MP4'))
    assert.equal(await a.getAttribute('rel'),'noopener')
  }
  for(const [width,height] of [[1440,900],[1131,800],[790,820],[564,700],[390,844],[320,568],[844,390]]){
    await s.setViewportSize({width,height})
    await s.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await verifier(s)
    const visibles=await videos.evaluateAll(el=>el.every(a=>{
      const r=a.getBoundingClientRect(), l=a.closest('li').getBoundingClientRect()
      return r.width>=44&&r.height>=44&&r.left>=l.left-1&&r.right<=l.right+1&&a.scrollWidth<=a.clientWidth+1
    }))
    assert(visibles,'Téléchargements MP4 à '+width+' px')
  }
  await s.locator('#navigation a[href="#photos"]').tap()
  await s.locator('#photos img[src]').first().waitFor()
  await verifier(s)
  assert.deepEqual(problemes,[])
  console.log('Océane · accès 8, ouverture, fermeture, fichiers, photothèque et huit tailles')
}finally{
  await navigateur.close()
}
