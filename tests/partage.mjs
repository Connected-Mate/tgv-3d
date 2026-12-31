// Exporte la même photographie depuis l'original puis depuis le lien copié.
// Les JPEG sont décodés et comparés dans Chrome, sans capture privée conservée.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [url='http://127.0.0.1:8000/',param='atlantique,oceane,m,reseau,duplex']=process.argv.slice(2)
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
const erreurs=[]
try{
  const p=await navigateur.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
  const lien=()=>new URL(p.url())
  const q=k=>lien().searchParams.get(k)
  const action=k=>p.locator('[data-action="'+k+'"]')
  const canvas=p.locator('#plateau canvas')
  p.setDefaultTimeout(45000)
  p.on('pageerror',err=>erreurs.push(err.message))
  p.on('response',r=>{if(r.status()>=400)erreurs.push(r.status()+' '+r.url())})
  const stable=async(id,pose='')=>{
    await p.waitForFunction(([id,pose])=>{
      const g=document.querySelector('#plateau'),d=g?.querySelector('canvas')?.dataset
      return g?.dataset.modele===id&&d?.mouvement==='non'&&(!pose||pose===d.pose)
        &&!document.body.classList.contains('indisponible')
    },[id,pose])
    await p.waitForTimeout(510)
  }
  async function jpeg(){
    const transfert=p.waitForEvent('download')
    await action('photo').click()
    const fichier=await transfert
    assert.match(fichier.suggestedFilename(),/\.jpg$/)
    try{
      const data=(await readFile(await fichier.path())).toString('base64')
      return await p.evaluate(async jpg=>{
        const blob=await (await fetch('data:image/jpeg;base64,'+jpg)).blob()
        const img=await createImageBitmap(blob)
        const c=new OffscreenCanvas(400,172)
        const ctx=c.getContext('2d',{willReadFrequently:true})
        ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height)
        const grille=ctx.getImageData(0,0,c.width,c.height).data
        const w=img.width,h=img.height
        img.close()
        return [w,h,Array.from(grille.filter((v,i)=>i%4!==3))]
      },data)
    }finally{await fichier.delete()}
  }
  async function comparer(id,label){
    await stable(id)
    const [w,h,a]=await jpeg()
    assert.equal(w,3840)
    assert.ok(h>1140&&h<2200,String(h))
    assert.ok(a.some(c=>c<40)&&a.some(c=>c>100),label+' vide')
    await action('options').click()
    await action('partager').click()
    const href=p.url()
    const cible=q('cadre')
    assert.ok(cible&&cible.split(',').length===7,label+' cadrage absent')
    await p.goto('about:blank')
    await p.goto(href)
    await stable(id)
    const [l,v,b]=await jpeg()
    assert.equal(l,w);assert.equal(v,h)
    const diff=a.map((c,i)=>Math.abs(c-b[i]))
    const moyenne=diff.reduce((x,y)=>x+y)/diff.length
    const ecarts=diff.filter(v=>v>12).length/diff.length
    console.log(id,label,w,h,moyenne.toFixed(4),ecarts.toFixed(6))
    if(moyenne>1.3||ecarts>.02)erreurs.push(id+' '+label+' lien décalé '+moyenne.toFixed(3))
  }
  for(const id of param.split(',')){
    await p.goto(new URL('?rame='+id+'#volume',url).href)
    await stable(id,'depart')
    const {x,y,width:w,height:h}=await canvas.boundingBox()
    await p.mouse.move(x+w*.59,y+h*.51)
    await p.mouse.down()
    await p.mouse.move(x+w*.63,y+h*.56,{steps:10})
    await p.mouse.up()
    await p.mouse.wheel(0,-95)
    await p.waitForTimeout(500)
    await action('lumiere').click()
    await p.waitForTimeout(920)
    await comparer(id,'orbite')
    await action('ensemble').click()
    await stable(id,'ensemble')
    await action('plus').click()
    await action('miroir').click()
    await comparer(id,'profil')
    const centre={x:w*.483,y:h*.5}
    await canvas.dblclick({position:centre,delay:35})
    await stable(id,'voiture')
    assert.equal(q('point'),'voiture')
    assert.equal(await action('ensemble').getAttribute('aria-pressed'),'false')
    assert.ok(+q('voiture')>0)
    await comparer(id,'double-clic')
  }
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
