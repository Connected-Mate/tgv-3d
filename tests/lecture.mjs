// Lecture locale en deux formats. Les liens de téléchargement visent les fichiers originaux de GitHub.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const accueil=new URL('?rame=m#fichiers',process.argv[2]||'http://127.0.0.1:8000/')
let publication
const extrait=vertical=>new URL('vitrine/studio/boucles/'+(vertical?'vertical':'paysage')+'.mp4',accueil).href
const film=vertical=>publication+'TGV-3D-'+(vertical?'vertical':'paysage')+'.mp4'
const plans=[0,42,203,305]
const milieu=image=>(image-.5)/30
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})

async function essai(width,height,reduit=false,panne=false){
  const vertical=height>width
  const page=await navigateur.newPage({viewport:{width,height},hasTouch:vertical,
    reducedMotion:reduit?'reduce':'no-preference',serviceWorkers:'block'})
  const video=page.locator('#film video')
  const bouton=id=>page.locator('#f-'+id)
  const chapitres=page.locator('#film .f-plans button[data-debut]')
  let erreurs=0,requetes=0,bloquer=panne
  // Ne jamais consigner les redirections signées de GitHub, même si le chargement échoue.
  page.on('pageerror',()=>erreurs++)
  page.on('request',r=>{
    if(r.resourceType()==='media'||/\.mp4$/i.test(new URL(r.url()).pathname))requetes++
  })
  const lien=async portrait=>{
    await bouton('film-fichier').waitFor()
    assert(await bouton('film-fichier').evaluate((a,url)=>a.href===url,film(portrait)),
      'Le téléchargement doit viser le MP4 public du format affiché')
  }
  const etat=async(portrait,t,lecture=false,vitesse=1)=>{
    await page.waitForFunction(({src,t,lecture,vitesse})=>{
      const v=document.querySelector('#film video')
      return v?.currentSrc===src&&v.readyState>=2&&!v.seeking&&v.paused!==lecture&&
        v.playbackRate===vitesse&&(lecture?v.currentTime>t&&v.currentTime<t+2:Math.abs(v.currentTime-t)<.009)
    },{src:extrait(portrait),t,lecture,vitesse},{timeout:60000})
    const [w,h,d,options]=await video.evaluate(v=>[v.videoWidth,v.videoHeight,v.duration,
      v.muted&&v.playsInline&&v.controls&&v.loop])
    assert.deepEqual([w,h],portrait?[1080,1920]:[1920,1080])
    assert(Math.abs(d-15)<.01&&options,'Durée ou options du lecteur incorrectes')
    await lien(portrait)
  }
  const cadrage=async()=>{
    await page.evaluate(()=>document.fonts.ready)
    assert(await page.evaluate(()=>{
      const rects=['video','h1','#f-plus','#f-moins','#f-alt','#f-vitesse','#f-film-fichier','.f-plans']
        .map(s=>document.querySelector('#film '+s).getBoundingClientRect())
      return document.documentElement.scrollWidth<=innerWidth+1&&rects.every((a,i)=>
        a.left>=-1&&a.right<=innerWidth+1&&a.width>0&&a.height>0&&
        rects.slice(i+1).every(b=>a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1))
    }),'Débordement ou chevauchement des commandes')
  }
  // Comparer la partie visible du lecteur à l’image réellement décodée.
  // Les bandes latérales, les coins et les commandes natives sont exclus.
  const verifierVue=async()=>{
    const capture=await video.screenshot({scale:'css'})
    const ecart=await video.evaluate(async(v,src)=>{
      const img=new Image()
      img.src=src
      await img.decode()
      const c=document.createElement('canvas'),s=c.getContext('2d',{willReadFrequently:true})
      c.width=256;c.height=128
      s.imageSmoothingQuality='high'
      const k=Math.min(img.width/v.videoWidth,img.height/v.videoHeight)
      const w=v.videoWidth*k,h=v.videoHeight*k
      const echantillon=(source,x,y,largeur,hauteur)=>{
        s.drawImage(source,x+.12*largeur,y+.075*hauteur,.76*largeur,.38*hauteur,0,0,c.width,c.height)
        // Moyenne spatiale pour rendre la mesure indépendante du filtre vidéo.
        const pixels=s.getImageData(0,0,c.width,c.height).data
        const plan=new Float32Array(16*8*3)
        for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
          const i=4*(y*c.width+x),j=3*((y>>4)*16+(x>>4))
          for(let k=0;k<3;k++)plan[j+k]+=pixels[i+k]/256
        }
        return plan
      }
      const a=echantillon(img,(img.width-w)/2,(img.height-h)/2,w,h)
      const b=echantillon(v,0,0,v.videoWidth,v.videoHeight)
      return a.reduce((r,x,i)=>r+Math.abs(x-b[i]),0)/a.length
    },'data:image/png;base64,'+capture.toString('base64'))
    assert(ecart<9,'Image affichée différente de la vidéo à '+width+' px, écart '+ecart.toFixed(2))
  }
  const placer=async image=>{
    await video.evaluate((v,t)=>{
      v.pause()
      v.currentTime=t
    },milieu(image))
    await etat(vertical,milieu(image))
  }
  const pas=async(sens,image)=>{
    await bouton(sens).click()
    await etat(vertical,milieu(image))
    assert.match(await bouton('repere').textContent(),new RegExp('\\b'+image+'\\s*/\\s*450\\b'))
  }
  try{
    if(panne)await page.route(url=>url.href===extrait(vertical),
      route=>bloquer?route.abort('internetdisconnected'):route.continue())
    await page.goto(accueil.href)
    await bouton('lire').waitFor()
    const version=await page.locator('#f-archive small').innerText()
    assert.match(version,/^v\d+\.\d+(?:\.\d+)?$/)
    publication='https://github.com/Connected-Mate/tgv-3d/releases/download/'+version+'/'
    assert(await bouton('lire').evaluate(a=>a.hash==='#film'))
    assert(await page.locator('#navigation a[href="#film"]').isVisible())
    assert.equal(requetes,0,'Une vidéo est demandée avant l’ouverture du lecteur')
    await bouton('lire').click()
    await page.waitForURL(u=>u.hash==='#film')
    await video.waitFor({state:'attached'})
    assert.match(await page.locator('#film h1').innerText(),/Du studio aux Alpes/i)
    if(panne){
      await bouton('incident').waitFor()
      const message=await bouton('incident').innerText()
      assert(/indisponible|impossible|erreur|échou|connexion|réseau|(?:ne |n’).*pas/i.test(message),
        'Le message doit indiquer le problème de lecture')
      assert(!/https?:\/\//i.test(message),'Le message révèle une adresse de téléchargement')
      await lien(vertical)
      assert(requetes>0)
      const avant=requetes
      bloquer=false
      await bouton('reessayer').click()
      await bouton('incident').waitFor({state:'hidden'})
      await page.waitForFunction(()=>document.querySelector('#film video')?.readyState>=2,null,{timeout:60000})
      assert(requetes>avant,'Réessayer doit relancer le chargement')
    }else{
      await etat(vertical,0,!reduit)
      assert(requetes>0)
      await cadrage()
      if(reduit)await etat(vertical,0)
      else{
        await video.evaluate(v=>{v.currentTime=14.75})
        await etat(vertical,0,true)
      }
      assert.deepEqual(await chapitres.evaluateAll(liste=>liste.map(b=>Math.round(Number(b.dataset.debut)*30))),plans)
      await placer(159)
      await verifierVue()
      assert(await bouton('repere').isVisible(),'Compteur masqué après une avance manuelle')
      await placer(1)
      await pas('moins',1)
      await placer(449)
      await pas('plus',450)
      await pas('plus',450)
      await pas('moins',449)
      await placer(42)
      await pas('plus',43)
      assert.equal(await chapitres.nth(1).getAttribute('aria-current'),'true')
      await pas('moins',42)
      assert.equal(await chapitres.first().getAttribute('aria-current'),'true')
      await bouton('vitesse').click()
      await etat(vertical,milieu(42),false,.5)
      if(width===390){
        // Simuler les modes natifs absents de certains navigateurs sans
        // fenêtre. La vidéo, les métadonnées et le changement de taille sont réels.
        const tourner=async(width,height)=>{
          await page.setViewportSize({width,height})
          await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>{
            requestAnimationFrame(()=>requestAnimationFrame(r))
          })))
        }
        await video.evaluate(v=>{
          Object.defineProperty(document,'pictureInPictureElement',{configurable:true,value:v})
          v.dispatchEvent(new Event('enterpictureinpicture'))
        })
        await tourner(height,width)
        await etat(vertical,milieu(42),false,.5)
        await video.evaluate(v=>{
          delete document.pictureInPictureElement
          v.dispatchEvent(new Event('leavepictureinpicture'))
        })
        await etat(!vertical,milieu(42),false,.5)
        await video.evaluate(v=>{
          Object.defineProperty(v,'webkitDisplayingFullscreen',{configurable:true,value:true})
          v.dispatchEvent(new Event('webkitbeginfullscreen'))
        })
        await tourner(width,height)
        await etat(!vertical,milieu(42),false,.5)
        await video.evaluate(v=>{
          delete v.webkitDisplayingFullscreen
          v.dispatchEvent(new Event('webkitendfullscreen'))
        })
        await etat(vertical,milieu(42),false,.5)
      }
      await page.setViewportSize({width:height,height:width})
      await etat(!vertical,milieu(42),false,.5)
      await cadrage()
      await bouton('alt').click()
      await etat(vertical,milieu(42),false,.5)
      await page.setViewportSize({width,height})
      await cadrage()
      await page.setViewportSize({width:height,height:width})
      await cadrage()
      await etat(vertical,milieu(42),false,.5)
      // Deux changements avant les métadonnées du premier chargement.
      await bouton('alt').evaluate(b=>{
        b.click()
        b.click()
      })
      await etat(vertical,milieu(42),false,.5)
      for(const [i,debut] of plans.entries()){
        await chapitres.nth(i).click()
        await etat(vertical,debut/30,true,.5)
        assert.equal(await chapitres.nth(i).getAttribute('aria-current'),'true')
      }
      const position=await video.evaluate(v=>v.currentTime)
      await bouton('alt').click()
      await etat(!vertical,position,true,.5)
    }
    const ancien=await video.elementHandle()
    await page.evaluate(()=>{location.hash='fichiers'})
    await bouton('lire').waitFor()
    assert.equal(await video.count(),0)
    assert(await ancien.evaluate(v=>v.paused&&!v.isConnected),'Le lecteur continue après la sortie')
    assert.equal(erreurs,0,'Erreur JavaScript pendant la visite')
    console.log(width+'×'+height+' · '+(panne?'panne et reprise':reduit?'mouvements réduits':'lecture automatique')+' · sortie vérifiée')
  }finally{await page.close()}
}
try{
  await essai(1440,900)
  await essai(390,844,true)
  await essai(568,320,true)
  await essai(320,568,false,true)
  const tablette=await navigateur.newPage({viewport:{width:790,height:820},reducedMotion:'reduce'})
  try{
    await tablette.goto(new URL('#film',accueil).href)
    await tablette.waitForFunction(()=>document.querySelector('#film video')?.videoWidth===1920)
    await tablette.locator('#f-alt').click()
    await tablette.waitForFunction(()=>document.querySelector('#film video')?.videoHeight===1920)
    console.log('790×820 · paysage automatique et portrait manuel')
  }finally{await tablette.close()}
}finally{await navigateur.close()}
