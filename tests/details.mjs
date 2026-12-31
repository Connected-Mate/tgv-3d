// PLAYWRIGHT_PATH=/chemin/node_modules/playwright node tests/details.mjs http://127.0.0.1:8000/
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})

async function glisser(page,tactile){
  const {x,y,width,height}=await page.locator('#plateau canvas').boundingBox()
  const trajet=Array.from({length:11},(_,i)=>({x:x+width*(.42+.016*i),y:y+height*.48}))
  if(tactile){
    const session=await page.context().newCDPSession(page)
    const geste=(type,touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
    try{
      await geste('touchStart',[trajet[0]])
      for(const point of trajet.slice(1))await geste('touchMove',[point])
      await geste('touchEnd',[])
    }finally{await session.detach()}
  }else{
    await page.mouse.move(trajet[0].x,trajet[0].y)
    await page.mouse.down()
    for(const {x,y} of trajet.slice(1))await page.mouse.move(x,y)
    await page.mouse.up()
  }
}

async function verifier(width,height){
  const tactile=width===390
  const page=await navigateur.newPage({viewport:{width,height},hasTouch:tactile,isMobile:tactile,reducedMotion:'reduce'})
  const erreurs=[]
  page.on('pageerror',e=>erreurs.push(e.message))
  page.setDefaultTimeout(15000)
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async texte=>{window.lienCopie=texte}}})
  })
  const el=s=>page.locator(s)
  const action=k=>el('[data-action="'+k+'"]')
  const cliquer=l=>tactile?l.tap():l.click()
  const param=k=>new URL(page.url()).searchParams.get(k)
  const instant=el('input#instant[type=range]')
  const detail=el('select#detail')
  const stable=(id,pose,cote='')=>el('#plateau[data-modele="'+id+'"] canvas[data-mouvement="non"]'+
    '[data-pose="'+pose+'"]'+(cote?'[data-cote="'+cote+'"]':'')).waitFor({timeout:60000})
  async function image(n){
    await instant.waitFor()
    await el('#plateau canvas[data-porte="'+(n/25).toFixed(3)+'"]').waitFor()
    assert.equal(await instant.inputValue(),String(n))
    assert.equal(param('portes'),n===0?null:n===60?'ouvertes':String(n))
  }
  async function cadre(){
    await cliquer(action('options'))
    await cliquer(action('partager'))
    assert.equal(await page.evaluate(()=>window.lienCopie),page.url())
    const valeurs=param('cadre')?.split(',').map(Number)
    assert.ok(valeurs?.length===7&&valeurs.every(Number.isFinite),'Cadrage absent ou invalide')
    return valeurs
  }

  await page.goto(new URL('?rame=atlantique#volume',url).href,{waitUntil:'domcontentloaded'})
  await stable('atlantique','depart')
  const ids=await el('#rames [data-rame]').evaluateAll(l=>l.map(b=>b.dataset.rame))
  assert.equal(new Set(ids).size,5)
  for(const [i,id] of ids.entries()){
    await cliquer(el('#rames [data-rame="'+id+'"]'))
    await stable(id,'depart',1)
    const fin=await el('#plan [data-position]').count()-1
    assert.ok(fin>2)
    const arriere=(i%2===0)===tactile
    const cote=arriere?-1:1
    if(arriere){
      await el('#plan [data-position="'+fin+'"]').press('Enter')
      await cliquer(action('miroir'))
      await stable(id,'depart',cote)
    }
    for(const pose of ['nez','roues','raccord','toit','depart','porte']){
      await cliquer(action('options'))
      await detail.selectOption(pose)
      await detail.waitFor({state:'hidden'})
      assert.equal(await action('options').getAttribute('aria-expanded'),'false')
      await stable(id,pose,cote)
      assert.equal(param('rame'),id)
      assert.equal(param('point'),pose==='depart'?null:pose)
      assert.equal(param('sens'),cote===1?null:'droit')
      const position=pose==='porte'?(arriere?fin-1:1):(arriere?fin:0)
      assert.equal(Number(param('voiture')),position,id+' '+pose+' extrémité')
      await instant.waitFor({state:pose==='porte'?'visible':'hidden'})
    }
    assert.deepEqual(await instant.evaluate(n=>[n.min,n.max,n.step]),['0','60','1'])
    assert.equal(await page.getByRole('slider',{name:/porte/i}).count(),1)
    assert.ok(await instant.evaluate(n=>{
      const r=n.getBoundingClientRect()
      return r.left>=0&&r.right<=innerWidth&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n
    }),'Curseur inaccessible')
    await instant.press('Home')
    await image(0)
    await instant.press('ArrowRight')
    await image(1)
    await instant.press('End')
    await image(60)
    await instant.press('ArrowLeft')
    await image(59)
    if(i===ids.length-1)break
    await cliquer(action('reset'))
    await stable(id,'depart',1)
    await el('#plateau canvas[data-porte="0.000"]').waitFor()
  }
  console.log('OK',width,'détails et bornes des portes',ids.join(', '))
  const id=ids.at(-1),cote=tactile?-1:1
  await instant.press('Home')
  for(let i=0;i<5;i++)await instant.press('PageUp')
  await image(30)
  await instant.press('ArrowRight')
  await image(31)
  const voiture=param('voiture')
  await page.reload({waitUntil:'domcontentloaded'})
  await stable(id,'porte',cote)
  await image(31)
  await cliquer(action('bord'))
  await cliquer(el('#espaces [data-espace="salon-1"]'))
  await stable(id+'-salon-1','siege')
  assert.ok(await el('#course').isHidden())
  await cliquer(action('options'))
  assert.ok(await detail.isHidden())
  await page.keyboard.press('Escape')
  await cliquer(action('quai'))
  await stable(id,'porte',cote)
  assert.equal(param('voiture'),voiture)
  await image(31)
  await instant.press('Home')
  await image(0)
  await action('options').focus()
  await page.keyboard.press('p')
  await image(60)
  await page.keyboard.press('p')
  await image(0)

  await page.emulateMedia({reducedMotion:'no-preference'})
  await cliquer(action('animer'))
  await page.waitForFunction(()=>Number(document.querySelector('#instant').value)>=4)
  assert.match(await action('animer').getAttribute('aria-label'),/Suspendre/i)
  await cliquer(action('animer'))
  const pause=Number(await instant.inputValue())
  assert.ok(pause>0&&pause<59,'Suspension en cours de mouvement')
  await image(pause)
  await instant.press('ArrowRight')
  await image(pause+1)
  await page.waitForTimeout(300)
  assert.equal(await instant.inputValue(),String(pause+1),'La lecture doit rester en pause')
  await cliquer(action('animer'))
  await image(60)
  console.log('OK',width,'lien, retour à quai, raccourci P, pause et reprise')

  await page.emulateMedia({reducedMotion:'reduce'})
  await cliquer(action('reset'))
  await stable(id,'depart',1)
  await cliquer(action('ensemble'))
  await stable(id,'ensemble')
  await cliquer(action('plus'))
  const avant=await cadre()
  assert.ok(avant[6]>1)
  await glisser(page,tactile)
  await stable(id,'ensemble')
  const apres=await cadre()
  assert.ok(Math.abs(apres[0]-avant[0])>1,'La rame doit se déplacer horizontalement')
  assert.deepEqual(apres.slice(3),avant.slice(3),'Orientation, distance et zoom inchangés')
  assert.deepEqual(erreurs,[])
  console.log('OK',width,'glisser en vue entière',tactile?'au doigt':'à la souris')
  await page.close()
}
try{
  await verifier(1440,900)
  await verifier(390,844)
}finally{await navigateur.close()}
