// Vérifier que le défilement d'un album ne lit jamais les originaux.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const url=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const navigateur=await chromium.launch(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'})
const soucis=[]
try{
  for(const [width,height] of [[1440,900],[390,844],[2024,1460]]){
    const page=await navigateur.newPage({viewport:{width,height},hasTouch:width<600,reducedMotion:'reduce'})
    page.setDefaultTimeout(45000)
    page.on('pageerror',err=>soucis.push(err.message))
    const fichiers=[]
    page.on('request',req=>{
      const chemin=new URL(req.url()).pathname
      if(chemin.includes('/planches/')&&chemin.endsWith('.webp'))fichiers.push(chemin)
    })
    await page.goto(new URL('?rame=duplex#photos',url).href,{waitUntil:'domcontentloaded'})
    const cases=page.locator('#photos .ph-grille .ph-vue')
    await cases.first().waitFor({state:'visible'})
    const nombre=await cases.count()
    assert.equal(nombre,74)
    const controle=async()=>{
      await page.waitForFunction(()=>{
        const images=[...document.querySelectorAll('#photos .ph-grille img')].filter(a=>{
          const r=a.parentElement.getBoundingClientRect()
          return r.top<innerHeight&&r.bottom>0
        })
        return images.length>0&&images.every(n=>n.complete&&n.naturalWidth>0)
      })
      return page.evaluate(()=>{
        const liste=[...document.querySelectorAll('#photos .ph-grille img')].filter(n=>n.complete&&n.naturalWidth>0)
        const tailles=performance.getEntriesByType('resource').filter(n=>n.name.includes('/planches/'))
        return {chargees:liste.length,largeur:Math.max(...liste.map(n=>n.naturalWidth)),
          megapixels:Math.round(liste.reduce((a,n)=>a+n.naturalWidth*n.naturalHeight,0)/1e5)/10,
          ko:Math.round(tailles.reduce((a,n)=>a+n.encodedBodySize,0)/1024)}
      })
    }
    await page.waitForLoadState('networkidle')
    const debut=await controle()
    const controles=[debut]
    for(const n of [36,73,3]){
      await cases.nth(n).scrollIntoViewIfNeeded()
      await page.waitForLoadState('networkidle')
      controles.push(await controle())
    }
    const originaux=fichiers.filter(p=>!p.endsWith('-mini.webp'))
    console.log(width,'première vue',JSON.stringify(debut),'jusqu’à',Math.max(...controles.map(c=>c.megapixels)),
      'Mpx,',controles.at(-1).ko,'Kio cumulés,',originaux.length,'originaux')
    assert.deepEqual(originaux,[],'Original demandé par une vignette')
    assert.ok(controles.every(c=>c.largeur===1280&&c.chargees<=24),'Grille trop lourde ou réduite à des miniatures')
    await cases.first().click()
    await page.waitForFunction(()=>document.querySelector('.ph-ecran img')?.naturalWidth>=1728)
    const loupe=await page.locator('.ph-ecran img').evaluate(a=>[a.naturalWidth,a.naturalHeight])
    assert.deepEqual(loupe,width<600?[1728,2160]:[3840,2160])
    assert.equal(fichiers.filter(p=>!p.endsWith('-mini.webp')).length,1)
    await page.keyboard.press('Escape')
    await page.close()
  }
  assert.deepEqual(soucis,[])
}finally{
  await navigateur.close()
}
