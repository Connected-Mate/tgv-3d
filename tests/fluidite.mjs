// Mesures sur les images de l'animation affichées par le moteur WebGL.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [url,ids='m,atlantique',taille='1440x900']=process.argv.slice(2)
const [width,height]=taille.split('x').map(Number)
const navigateur=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  args:process.platform==='darwin'?['--enable-gpu','--use-angle=metal']:[]})
try{
  const p=await navigateur.newPage({viewport:{width,height},hasTouch:width<700,reducedMotion:'no-preference'})
  const erreurs=[]
  p.on('pageerror',e=>erreurs.push(e.message))
  p.setDefaultTimeout(45000)
  for(const rame of ids.split(',')){
    await p.goto(new URL('?rame='+rame+'#volume',url).href)
    await p.waitForFunction(id=>document.querySelector('#plateau').dataset.modele===id,rame)
    await p.waitForTimeout(540)
    const stats=await p.evaluate(async()=>{
      const c=document.querySelector('#plateau canvas')
      const journal=[]
      const observateur=new MutationObserver(()=>{
        journal.push({t:performance.now(),porte:Number(c.dataset.porte),mobile:c.dataset.mouvement==='oui',
          pixels:c.width*c.height,complet:c.dataset.pose})
      })
      const instant=()=>new Promise(ok=>requestAnimationFrame(ok))
      const etape=async(action,attendu)=>{
        journal.length=0
        await instant()
        const debut=performance.now()
        document.querySelector('[data-action='+action+']').click()
        while(performance.now()-debut<20000){
          await instant()
          if(journal.length>1&&attendu(journal.at(-1)))break
        }
        if(!attendu(journal.at(-1)))throw new Error('Délai de '+action)
        return journal.map(f=>({...f,t:Math.round(f.t-debut)}))
      }
      observateur.observe(c,{attributes:true,attributeFilter:['data-porte']})
      const ouvrir=await etape('portes',f=>!f.mobile&&f.porte===2.4)
      await new Promise(ok=>setTimeout(ok,600))
      const fermer=await etape('portes',f=>!f.mobile&&f.porte===0)
      await new Promise(ok=>setTimeout(ok,460))
      const reculer=await etape('reset',f=>!f.mobile&&f.complet==='depart')
      observateur.disconnect()
      return {ouvrir,fermer,reculer}
    })
    for(const [nom,donnees] of Object.entries(stats)){
      const intervals=donnees.slice(1).map((f,i)=>f.t-donnees[i].t).sort((a,b)=>a-b)
      const n=donnees.length, duree=donnees.at(-1).t
      const quantile=q=>intervals[Math.floor((n-2)*q)]
      const fps=Math.round((n-1)*1000/(duree-donnees[0].t))
      if(nom!=='reculer'){
        const s=nom==='ouvrir'?1:-1
        assert.ok(donnees.every((f,i)=>!i||s*(f.porte-donnees[i-1].porte)>=0),'Inversion de porte')
        assert.ok(duree>=2200)
      }
      console.log(rame,nom,n+' vues',duree+' ms',fps+' i/s','p50/95/max',quantile(.5),quantile(.95),quantile(1),'ms',
        [...new Set(donnees.map(f=>Math.round(f.pixels/10000)/100))].join('/')+' Mpx')
    }
    assert.deepEqual(erreurs,[])
  }
}finally{await navigateur.close()}
