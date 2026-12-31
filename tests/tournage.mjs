// Exercice de la prise vidéo à partir de la seule interface publique.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {mkdir} from 'node:fs/promises'

const {PLAYWRIGHT_PATH,CHROME_PATH,TGV_CONTROLE,WEBKIT}=process.env
const {chromium,webkit}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const adresse=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await (WEBKIT?webkit:chromium).launch(WEBKIT?{}:CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const problemes=[]
async function verifier(rame,decor,largeur,hauteur,complet){
  const mobile=hauteur>largeur
  const p=await navigateur.newPage({viewport:{width:largeur,height:hauteur},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile})
  try{
    p.on('pageerror',err=>problemes.push(err.message))
    p.setDefaultTimeout(75000)
    const url=new URL(adresse)
    if(rame!=='trio')url.searchParams.set('modele',rame)
    if(decor!=='studio')url.searchParams.set('decor',decor)
    await p.goto(url.href,{waitUntil:'domcontentloaded'})
    await p.locator('#studio.st-pret[data-modele="'+rame+'"][data-decor="'+decor+'"]').waitFor()
    const bouton=p.locator('[data-s="filmer"]')
    if(!await bouton.isVisible()){
      assert.equal(await p.evaluate(()=>!!(HTMLCanvasElement.prototype.captureStream&&globalThis.MediaRecorder&&['video/webm','video/mp4','video/mp4;codecs=avc1','video/webm;codecs=vp8'].some(t=>MediaRecorder.isTypeSupported(t)))),false)
      console.log('Enregistrement non proposé par le navigateur, commande bien masquée')
      return
    }
    const depart=Date.now()
    const activer=e=>mobile?e.tap():e.click()
    const preuve=async etape=>{
      if(!TGV_CONTROLE)return
      await p.screenshot({path:join(TGV_CONTROLE,rame+'-'+etape+'.png')})
    }
    await preuve('avant')
    await activer(bouton)
    await p.locator('#studio.st-discret #st-prise').waitFor({timeout:5000})
    await p.waitForTimeout(complet?3800:1460)
    await preuve('prise')
    if(!complet)await activer(p.locator('#st-prise'))
    const dialogue=p.locator('#st-clip[open]')
    await dialogue.waitFor({timeout:22000})
    const delai=(Date.now()-depart)/1000
    assert(delai>=1&&(!complet||delai>=9.65))
    await p.waitForFunction(()=>document.querySelector('#st-clip video').readyState>=2,null,{timeout:16000})
    const bilan=await p.evaluate(async()=>{
      const v=document.querySelector('#st-clip video')
      const a=document.querySelector('#st-clip a')
      const blob=await (await fetch(a.href)).blob()
      const c=document.createElement('canvas')
      c.width=48;c.height=32
      const g=c.getContext('2d')
      g.drawImage(v,0,0,c.width,c.height)
      const luminosite=g.getImageData(0,0,c.width,c.height).data.filter((_,i)=>i%4!==3)
      return {largeur:v.videoWidth,hauteur:v.videoHeight,nom:a.download,taille:blob.size,type:blob.type,clair:Math.max(...luminosite)}
    })
    for(const nom of ['largeur','hauteur'])assert(bilan[nom]>150)
    assert(Math.abs(largeur/hauteur-bilan.largeur/bilan.hauteur)<.02)
    assert(bilan.taille>8192&&bilan.clair>74)
    assert.match(bilan.nom,new RegExp('^tgv-3d-'+rame+'-'+decor+'\\.(webm|mp4)$'))
    const mime=bilan.nom.endsWith('.mp4')?'video/mp4':'video/webm'
    assert(bilan.type.startsWith(mime))
    console.log(rame,decor,delai,JSON.stringify(bilan))
    await preuve('apres')
    const [f]=await Promise.all([p.waitForEvent('download',{timeout:12500}),activer(dialogue.locator('a'))])
    assert.equal(f.suggestedFilename(),bilan.nom)
    if(TGV_CONTROLE)await f.saveAs(join(TGV_CONTROLE,bilan.nom))
    assert.equal(await f.failure(),null)
    await p.keyboard.press('Escape')
    await dialogue.waitFor({state:'hidden',timeout:4500})
    await p.waitForFunction(()=>!document.querySelector('#st-clip video').getAttribute('src'))
    await p.locator('#studio:not(.st-discret) [data-s="filmer"]').waitFor()
  }finally{await p.close()}
}
try{
  if(TGV_CONTROLE)await mkdir(TGV_CONTROLE,{recursive:true})
  await verifier('trio','studio',1280,720,true)
  await verifier('m','foret',390,844,false)
  assert.deepEqual(problemes,[])
}finally{await navigateur.close()}
