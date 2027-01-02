// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/deux-vues.mjs http://127.0.0.1:48923/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:48923/')
url.search='?rame=reseau&etude=reseau-interieur-4'
url.hash='photos'
const erreurs=[]

async function verifier(p,mobile){
  const boite=p.locator('dialog#etude')
  const action=k=>boite.locator('[data-etude="'+k+'"]')
  const curseur=boite.locator('[role=slider]')
  const act=b=>mobile?b.tap():b.click()
  async function charger(i){
    await boite.locator('.ep-scene[aria-busy=false] .ep-reel[src$="/reseau-interieur-'+i+'.webp"]').waitFor()
    await boite.locator('.ep-modele[src$="/reseau-interieur-etude-'+i+'.webp"]').waitFor()
    await p.evaluate(()=>document.fonts.ready)
  }
  async function mesurer(zoom=1){
    assert.equal(await action('paire').getAttribute('aria-pressed'),'true')
    assert.equal(await curseur.isVisible(),false)
    const [a,b]=await boite.evaluate(async d=>{
      // Laisser le ResizeObserver appliquer le nouveau cadrage après rotation.
      await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)))
      return ['.ep-portion','.ep-calque'].map(sel=>{
        const el=d.querySelector(sel), img=el.querySelector('img')
        const r=el.getBoundingClientRect(), i=img.getBoundingClientRect()
        return {x:r.x,y:r.y,w:r.width,h:r.height,l:i.width,t:i.height,
          dx:i.x-r.x+(i.width-r.width)/2,dy:i.y-r.y+(i.height-r.height)/2,
          ratio:img.naturalWidth/img.naturalHeight,clip:getComputedStyle(el).clipPath}
      })
    })
    const {width,height}=p.viewportSize()
    const proche=(x,y)=>assert.ok(Math.abs(x-y)<1,[width,height,x,y].join(' '))
    for(const c of [a,b]){
      assert.equal(c.clip,'none')
      assert.ok(c.w>100&&c.h>70&&c.x>=-.5&&c.y>=-.5&&c.x+c.w<=width+.5&&c.y+c.h<=height+.5)
      proche(c.l,c.t*c.ratio)
      if(zoom===1){proche(c.w,c.l);proche(c.h,c.t);proche(c.dx,0);proche(c.dy,0)}
    }
    for(const k of ['l','t','w','h','dx','dy'])proche(a[k],b[k])
    assert.ok(width>height?a.x+a.w<b.x:a.y+a.h<b.y,'Les deux vues doivent être distinctes')
    return b
  }

  await p.goto(url.href,{waitUntil:'domcontentloaded'})
  await charger(4)
  await curseur.press('ArrowRight')
  await act(action('paire'))
  const avant=await mesurer()
  const centre=r=>[r.x+r.w/2,r.y+r.h/2]
  await p.mouse.dblclick(...centre(avant))
  const gros=await mesurer(2.5)
  assert.ok(Math.abs(gros.l-2.5*avant.l)<1,'Zoom sur la seconde vue')
  assert.ok(Math.abs(gros.dx)<3&&Math.abs(gros.dy)<3,'Zoom centré sur le modèle')
  const [x,y]=centre(gros)
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+30,y+14,{steps:5})
  await p.mouse.up()
  const apres=await mesurer(2.5)
  assert.ok(Math.abs(apres.dx-gros.dx-30)<2,'Translation commune aux deux images')
  await p.keyboard.press('d')
  await curseur.waitFor()
  assert.equal(await curseur.getAttribute('aria-valuenow'),'55')
  await p.keyboard.press('d')
  await act(action('apres'))
  await charger(5)
  await mesurer()
  if(mobile){
    await p.setViewportSize({width:720,height:360})
    await mesurer()
  }
  await act(action('photo'))
  await curseur.waitFor()
  assert.equal(await action('paire').getAttribute('aria-pressed'),'false')
  assert.equal(await curseur.getAttribute('aria-valuenow'),'100')
  await p.keyboard.press('Escape')
  await boite.waitFor({state:'hidden'})
  await p.waitForURL(u=>u.hash==='#photos'&&u.searchParams.get('rame')==='reseau'&&!u.searchParams.has('etude'))
  await p.locator('#comparer').waitFor()
  console.log('Deux vues',mobile?'téléphone et rotation':'écran large','OK')
}

const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
try{
  for(const mobile of [false,true]){
    const viewport=mobile?{width:360,height:720}:{width:1440,height:900}
    const p=await navigateur.newPage({viewport,hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'})
    p.setDefaultTimeout(20000)
    p.on('pageerror',e=>erreurs.push(e.message))
    await verifier(p,mobile)
    await p.close()
  }
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
