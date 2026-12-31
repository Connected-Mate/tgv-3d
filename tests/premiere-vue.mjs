// Une URL partagée doit déjà être exacte à la première image produite par WebGL.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [url='http://127.0.0.1:8000/',param='m,atlantique,cadrage,duplex,oceane,reseau']=process.argv.slice(2)
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
const erreurs=[]
const sonde=`
const tracerNatif=Volume.prototype.tracer
window.images3d=[]
Volume.prototype.tracer=function(...args){
  const res=tracerNatif.apply(this,args)
  if(res){
    const c=document.createElement('canvas')
    c.width=252;c.height=144
    c.getContext('2d').drawImage(this.canvas,0,0,c.width,c.height)
    window.images3d.push({...this.canvas.dataset,cadre:this.vue.cadrageLibre(),pixels:c.toDataURL()})
  }
  return res
}
`
const cas={
  m:['voiture=1&point=porte&portes=30',1.2,1],
  atlantique:['voiture=1&point=porte&sens=droit&portes=ouvertes',2.4,-1],
  cadrage:['cadre=25.386,2.50,1.45,-0.348,0.076,5.046,32&portes=12',.48,1],
  duplex:['voiture=2&point=porte&portes=47&ambiance=nuit',1.88,1],
  oceane:['voiture=1&point=porte&sens=droit&portes=9',.36,-1],
  reseau:['voiture=2&point=porte&portes=60&voie=1',2.4,1]
}
try{
  const page=await navigateur.newPage({viewport:{width:1380,height:875}})
  page.setDefaultTimeout(60000)
  page.on('pageerror',e=>erreurs.push(e.message))
  await page.route(/\/vitrine\/volume\.mjs(\?.*)?$/,async route=>{
    const reponse=await route.fetch()
    await route.fulfill({response:reponse,body:await reponse.text()+'\n'+sonde})
  })
  for(const plan of param.split(',')){
    const [recherche,temps,cote]=cas[plan]
    const id=plan==='cadrage'?'atlantique':plan
    await page.goto(new URL('?rame='+id+'&'+recherche+'#volume',url).href)
    await page.waitForFunction(k=>document.querySelector('#plateau')?.dataset.modele===k&&window.images3d?.length,id)
    const resultat=await page.evaluate(async()=>{
      for(let j=0;j<7;j++)await new Promise(r=>requestAnimationFrame(r))
      const [a]=window.images3d
      return window.images3d.map(({pixels,...p})=>({...p,taille:pixels.length,identique:pixels===a.pixels}))
    })
    console.log(plan,resultat.map(p=>[p.pose,p.porte,p.cote,p.cadre,p.identique]))
    const [premiere]=resultat
    assert.ok(premiere.taille>5400,'première image vide')
    assert.equal(+premiere.porte,temps,'position initiale')
    assert.equal(+premiere.cote,cote)
    if(plan!=='cadrage')assert.equal(premiere.pose,'porte')
    else {
      const vise=new URLSearchParams(recherche).get('cadre').split(',').map(Number)
      premiere.cadre.split(',').forEach((z,i)=>assert.ok(Math.abs(+z-vise[i])<.0001,'cadrage libre'))
    }
    for(const p of resultat){
      assert.equal(p.cadre,premiere.cadre)
      assert.equal(+p.porte,temps)
      assert.ok(p.identique,'image modifiée après ouverture')
    }
  }
  assert.deepEqual(erreurs,[])
}finally{
  await navigateur.close()
}
