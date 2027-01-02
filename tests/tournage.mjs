// Exercice de la prise vidéo à partir de la seule interface publique.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {mkdir} from 'node:fs/promises'
import {anciennes} from '../vitrine/studio/chronologie.mjs'

const {PLAYWRIGHT_PATH,CHROME_PATH,TGV_CONTROLE,WEBKIT}=process.env
const {chromium,webkit}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const adresse=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await (WEBKIT?webkit:chromium).launch(WEBKIT?{}:CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const problemes=[]
async function verifier(rame,decor,largeur,hauteur,complet,mode){
  const mobile=hauteur>largeur
  const p=await navigateur.newPage({viewport:{width:largeur,height:hauteur},deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile})
  try{
    p.on('pageerror',err=>problemes.push(err.message))
    p.setDefaultTimeout(75000)
    const url=new URL(adresse)
    const historique=anciennes.includes(rame)
    if(historique)url.searchParams.set('mode','historique')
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
    await p.waitForTimeout(540)
    const depart=Date.now()
    const activer=e=>mobile?e.tap():e.click()
    const preuve=async etape=>{
      if(!TGV_CONTROLE)return
      await p.screenshot({path:join(TGV_CONTROLE,rame+'-'+etape+'.png')})
    }
    await preuve('avant')
    if(historique)await activer(p.locator('#st-defiler'))
    await activer(bouton)
    await p.locator('#studio.st-discret #st-prise').waitFor({timeout:35000})
    if(historique)assert.equal(await p.locator('#st-defiler').getAttribute('aria-pressed'),'false')
    if(mode){
      const barre=p.locator('#st-mixage')
      await barre.waitFor()
      if(mode==='auto')await activer(barre.locator('#st-auto'))
      // Un geste de lecture en plein écran ne doit pas arrêter la prise.
      if(mobile)await p.touchscreen.tap(largeur/2,hauteur/2)
      else await p.mouse.click(largeur/2,hauteur/2)
      assert(await p.locator('#st-prise').isVisible())
      const voir=async monde=>{
        await p.waitForFunction(k=>document.querySelector('#studio').dataset.decor===k,monde,{timeout:4800})
        assert.equal(await barre.locator('[data-plan="'+monde+'"]').getAttribute('aria-pressed'),'true')
      }
      if(mode==='manuel'){
        await p.waitForTimeout(1680)
        await activer(barre.locator('[data-plan="foret"]'))
      }
      await voir('foret')
      await preuve('prise')
      if(mode==='manuel'){
        await p.waitForTimeout(2720)
        await p.keyboard.press('3')
      }
      await voir('alpes')
      if(mode==='auto')await voir('studio')
      assert.equal(await p.locator('#st-prise').isVisible(),true)
    }else{
      await p.waitForTimeout(complet?3800:1460)
      await preuve('prise')
      if(!complet)await activer(p.locator('#st-prise'))
    }
    const dialogue=p.locator('#st-clip[open]')
    await dialogue.waitFor({timeout:22000})
    if(historique){
      assert.equal(await p.locator('#studio').getAttribute('data-modele'),rame)
      assert.equal(await p.locator('#studio').getAttribute('data-mode'),'historique')
      assert.equal(await p.locator('[data-jalon][aria-pressed=true]').getAttribute('data-jalon'),rame)
    }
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
    assert.match(bilan.nom,new RegExp('^tgv-3d-'+rame+'-'+(mode?'multi':decor)+'\\.(webm|mp4)$'))
    const mime=bilan.nom.endsWith('.mp4')?'video/mp4':'video/webm'
    assert(bilan.type.startsWith(mime))
    console.log(rame,decor,delai,JSON.stringify(bilan))
    await preuve('apres')
    if(mode){
      const rapport=await p.evaluate(async()=>{
        const v=document.querySelector('#st-clip video'),photo=document.createElement('canvas')
        photo.width=24;photo.height=12
        const ctx=photo.getContext('2d',{willReadFrequently:true})
        const lecture=[],instants=[1,3.8,6.65,9.52]
        // Mesurer le quart supérieur au-dessus de la rame, à trois moments
        // bien séparés. Le minuteur de la page ne suffit pas à valider le MP4.
        await new Promise((ok,ko)=>{
          if(typeof v.requestVideoFrameCallback!=='function')return ok()
          const delai=setTimeout(()=>ko(new Error('Lecture vidéo incomplète')),22000)
          const passage=(_,m)=>{
            const t=m.mediaTime
            if(t>=instants[lecture.length]){
              ctx.drawImage(v,0,0,v.videoWidth,v.videoHeight*.22,0,0,24,12)
              const px=ctx.getImageData(0,0,24,12).data
              const teinte=[0,1,2].map(c=>Math.round(px.reduce((a,x,i)=>a+(i%4===c?x:0),0)/(px.length/4)))
              lecture.push({t,teinte})
            }
            if(lecture.length<instants.length)v.requestVideoFrameCallback(passage)
            else{clearTimeout(delai);ok()}
          }
          v.requestVideoFrameCallback(passage)
          v.play().catch(ko)
        })
        return lecture
      })
      if(rapport.length){
        assert(rapport.every((a,i)=>Math.abs(a.t-[1,3.8,6.65,9.52][i])<.9))
        for(let i=0;i<3;i++){
          const a=rapport[i].teinte,b=rapport[(i+1)%3].teinte
          assert(Math.hypot(...a.map((x,j)=>x-b[j]))>15,JSON.stringify(rapport))
        }
        if(mode==='auto'){
          const delta=rapport[0].teinte.map((x,j)=>x-rapport[3].teinte[j])
          assert(Math.hypot(...delta)<28,JSON.stringify(rapport))
        }
        console.log('Trois décors décodés et fin de prise',JSON.stringify(rapport))
      }
      assert.equal(await p.locator('#st-mixage').isVisible(),false)
      const dernier=mode==='auto'?'studio':'alpes'
      assert.equal(await p.locator('#studio').getAttribute('data-decor'),dernier)
      assert.equal(new URL(p.url()).searchParams.get('decor'),dernier==='studio'?null:dernier)
      assert.equal(await p.locator('[data-monde="'+dernier+'"]').getAttribute('aria-pressed'),'true')
    }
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
  await verifier('duplex','studio',390,844,true,'manuel')
  await verifier('atlantique','studio',1280,720,true,'auto')
  await verifier('patrick','studio',1280,720,true,'auto')
  await verifier('argent','alpes',390,844,false)
  assert.deepEqual(problemes,[])
}finally{await navigateur.close()}

