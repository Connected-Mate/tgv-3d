// Recette du lecteur sur les deux montages terminés, en écran large et sur mobile.
// node tests/cinema.mjs http://127.0.0.1:8000/ [dossier-des-apercus]
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve,join} from 'node:path'
import {mkdir} from 'node:fs/promises'
const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const [url='http://127.0.0.1:8000/',dossier]=process.argv.slice(2)
const base=new URL(url)
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const cadrages=[[1440,900],[390,844],[320,667],[844,390],[740,520],[1024,768]]
const duree=48,ips=25
try{
  if(dossier)await mkdir(dossier,{recursive:true})
  const erreurs=[]
  for(const [width,height] of cadrages){
    const page=await navigateur.newPage({viewport:{width,height},hasTouch:width<900})
    try{
      page.on('pageerror',e=>erreurs.push(e.message))
      page.on('response',r=>{if(r.status()>=400)erreurs.push([r.status(),new URL(r.url()).pathname])})
      await page.goto(new URL('#film',base).href,{waitUntil:'domcontentloaded'})
      const video=page.locator('#film video')
      const bouton=id=>page.locator('#film #f-'+id)
      const etat=async(vert,t,lecture=false,vitesse=1)=>{
        const nom=vert?'flotte-mobile':'flotte'
        await page.waitForFunction(({nom,t,lecture,vitesse})=>{
          const v=document.querySelector('#film video')
          return v&&v.currentSrc.endsWith('/'+nom+'.mp4')&&!v.seeking&&v.readyState>=2&&
            v.paused!==lecture&&Math.abs(v.playbackRate-vitesse)<.01&&
            (lecture?(v.currentTime>t&&v.currentTime<t+2):Math.abs(v.currentTime-t)<.012)
        },{nom,t,lecture,vitesse},{timeout:20000})
        const [w,h,d,p]=await video.evaluate(v=>[v.videoWidth,v.videoHeight,v.duration,v.poster])
        assert.equal(h>w,vert)
        assert.ok(Math.abs(d-duree)<.01,d)
        assert.ok(p.endsWith('/films/'+nom+'.jpg'))
        assert.equal(new URL(await bouton('film-fichier').getAttribute('href'),base).href,
          new URL('films/'+nom+'.mp4',base).href)
        assert.equal(await bouton('alt').textContent(),vert?'Paysage':'Portrait')
      }
      const net=()=>page.waitForFunction(()=>document.querySelector('#film video')?.readyState>=1)
      const vertical=height>width
      await net()
      await etat(vertical,0)
      const voir=async()=>{
        const result=await page.evaluate(()=>{
          const boites=Array.from(document.querySelectorAll('#film .f-options button,#f-film-fichier,#film h1,#film video'),el=>{
            const {left,right,top,bottom}=el.getBoundingClientRect()
            return {left,right,top,bottom}
          })
          const debord=boites.some(b=>b.left<-.1||b.right>innerWidth+.1||b.bottom-b.top<20)
          const superpose=boites.some((a,i)=>boites.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5))
          return {debord,superpose,horizontal:document.documentElement.scrollWidth>innerWidth}
        })
        assert.deepEqual(result,{debord:false,superpose:false,horizontal:false},width+' px '+JSON.stringify(result))
      }
      await voir()
      assert.deepEqual(await page.locator('#film [data-debut]').evaluateAll(ls=>ls.map(b=>+b.dataset.debut)),[0,9,15,24,33])
      const arreter=t=>video.evaluate((v,t)=>{v.pause();v.currentTime=t},t)
      await arreter(9-.02)
      await etat(vertical,8.98)
      await bouton('plus').click()
      await etat(vertical,9.02)
      assert.equal(await page.locator('#film [aria-current=true]').getAttribute('data-debut'),'9')
      await bouton('moins').click()
      await etat(vertical,8.98)
      assert.equal(await page.locator('#film [aria-current=true]').getAttribute('data-debut'),'0')
      await page.keyboard.press('.')
      await etat(vertical,9.02)
      await page.keyboard.press(',')
      await etat(vertical,8.98)
      await bouton('vitesse').click()
      await bouton('vitesse').click()
      await etat(vertical,8.98,false,.25)
      await voir()
      if(dossier)await page.screenshot({path:join(dossier,'film-'+width+'.png')})
      if(width===390||width===1440){
        await page.setViewportSize({width:height,height:width})
        await etat(!vertical,8.98,false,.25)
        await page.setViewportSize({width,height})
        await etat(vertical,8.98,false,.25)
        await voir()
      }
      // Deux changements dans la même tâche, avant les nouvelles métadonnées.
      await bouton('alt').evaluate(b=>{b.click();b.click()})
      await etat(vertical,8.98,false,.25)
      await page.locator('#film [data-debut="24"]').click()
      await etat(vertical,24,true,.25)
      await bouton('alt').click()
      await etat(!vertical,24,true,.25)
      await bouton('alt').evaluate(b=>{b.click();document.querySelector('#film [data-debut="33"]').click()})
      await etat(vertical,33,true,.25)
      await bouton('plus').click()
      assert.equal(await video.evaluate(v=>v.paused),true)
      await arreter(47.98)
      await etat(vertical,47.98,false,.25)
      await bouton('plus').click()
      await etat(vertical,47.98,false,.25)
      await arreter(.02)
      await etat(vertical,.02,false,.25)
      await bouton('moins').click()
      await etat(vertical,.02,false,.25)
      await page.evaluate(()=>location.hash='fichiers')
      await page.waitForFunction(()=>!document.querySelector('#film video'))
      await page.locator('#f-piece').waitFor({state:'visible'})
      assert.equal(await video.count(),0)
      console.log(width+'×'+height+' · cadrage, 5 chapitres, pas de 40 ms, rotation, vitesse et sortie vérifiés')
    }finally{await page.close()}
  }
  assert.deepEqual(erreurs,[])
}finally{await navigateur.close()}
