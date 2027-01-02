// Playwright. Vérifier les pixels du tampon HDR avant la conversion en sRGB.
// Sur une arête fine, une modulation de couleur hors de la face peut donner
// un nombre négatif, puis un point noir intermittent dans le rendu final.
// node tests/rendu-salles.mjs http://127.0.0.1:8000/ [--complet]
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'

const {PLAYWRIGHT_PATH,CHROME_PATH}=process.env
const {chromium}=createRequire(import.meta.url)(PLAYWRIGHT_PATH?resolve(PLAYWRIGHT_PATH):'playwright')
const base=new URL(process.argv[2]||'http://127.0.0.1:8000/')
const complet=process.argv.includes('--complet')
const b=await chromium.launch({...(CHROME_PATH?{executablePath:CHROME_PATH}:{channel:'chrome'}),
  timeout:100000,args:['--disable-background-networking','--enable-gpu',...(process.platform==='darwin'?['--use-angle=metal']:[])]})

const erreurs=[]
try{
  const c=await b.newContext({serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:1272,height:824}})
  const p=await c.newPage()
  p.setDefaultTimeout(75000)
  p.on('pageerror',e=>erreurs.push(e.message))
  p.on('console',m=>{if(m.type()==='error')erreurs.push(m.text())})
  await p.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort())
  await p.goto(new URL('?rame=m&espace=salon-1&vue=5#volume',base).href,{waitUntil:'domcontentloaded'})
  await p.locator('#plateau[data-modele="m-salon-1"] canvas[data-pose=siege]').waitFor()
  const suivi=await p.evaluateHandle(async()=>{
    const [T,{Volume}]=await Promise.all([import('three'),import('./vitrine/volume.mjs')])
    const tracer=Volume.prototype.tracer
    let volume
    Volume.prototype.tracer=function(...a){
      Volume.prototype.tracer=tracer
      volume=this
      return tracer.apply(this,a)
    }
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
    const source={value:null}
    const mat=new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms:{source},
      vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:`
        uniform sampler2D source;
        void main(){
          vec4 p=texelFetch(source,ivec2(gl_FragCoord.xy),0);
          gl_FragColor=vec4(float(any(isnan(p))),float(any(isinf(p))),float(max(p.r,max(p.g,p.b))>.026),1.);
        }`})
    const feuille=new T.Mesh(new T.PlaneGeometry(2,2),mat)
    feuille.frustumCulled=false;scene.add(feuille)
    const lire=(n,avecAA)=>{
      const v=volume,r=v.rendu,gl=r.getContext()
      if(!v.objectif.hdr)throw Error('La plateforme ne permet pas de lire la cible HDR')
      const ancien=v.objectif.msaa
      if(!avecAA)v.objectif.msaa=0
      v.vue.aller('siege',n,1,0)
      v.tracer()
      const rt=v.objectif.cible,w=rt.width,h=rt.height
      source.value=rt.texture
      r.render(scene,camera)
      const image=new Uint8Array(4*w*h)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,image)
      let invalides=0,infinis=0,eclaires=0
      for(let j=0;j<image.length;j+=4){
        invalides+=image[j]>127
        infinis+=image[j+1]>127
        eclaires+=image[j+2]>127
      }
      source.value=null
      v.objectif.msaa=ancien
      return {id:v.identifiant,vue:n,jour:!v.heure.value,echantillons:rt.samples,
        pixels:w*h,invalides,infinis,eclaires,erreur:gl.getError(),perdu:gl.isContextLost()}
    }
    return {lire,pret:()=>volume?.pret}
  })
  await p.locator('#vues [data-vue="0"]').click()
  await p.waitForFunction(s=>s.pret(),suivi)
  const angles=await p.evaluate(async()=>await (await fetch('./vitrine/objectifs.json')).json())
  let vues=0,pixels=0,msaa=0
  const defauts=[]
  for(const [id,liste] of Object.entries(angles)){
    if(!complet&&!['m-salon-1','m-salon-bas-2','m-bar','duplex-salon-1','oceane-salon-2','atlantique-salon-1','reseau-salon-2'].includes(id))continue
    const [rame,...suite]=id.split('-'),espace=suite.join('-')
    const url=new URL('?rame='+rame+'&espace='+espace+'#volume',base).href
    await p.evaluate(url=>{
      history.pushState(null,'',url)
      dispatchEvent(new PopStateEvent('popstate'))
    },url)
    await p.locator('#plateau[data-modele="'+id+'"] canvas[data-pose=siege]').waitFor()
    await p.waitForFunction(s=>s.pret(),suivi)
    for(const nuit of [false,true]){
      if(nuit)await p.locator('[data-action="lumiere"]').click()
      await p.waitForLoadState('networkidle')
      for(const i of liste.keys()){
        const a=await suivi.evaluate((s,i)=>s.lire(i,true),i)
        const cas=id+' · '+i+' · '+(nuit?'soir':'jour')
        assert.equal(a.id,id)
        assert.equal(a.jour,!nuit,cas)
        assert.ok(!a.perdu&&!a.erreur&&a.eclaires>1000&&a.pixels>100000,cas+' '+JSON.stringify(a))
        if(a.invalides||a.infinis)defauts.push([cas,a.invalides,a.infinis])
        pixels+=a.pixels
        if(a.echantillons>0)msaa++
        vues++
      }
    }
    if(id==='m-salon-1'){
      const sans=await suivi.evaluate(s=>s.lire(5,false))
      assert.equal(sans.echantillons,0)
      assert.equal(sans.invalides+sans.infinis+sans.erreur,0)
    }
    console.log(id,liste.length*2,'rendus · défauts cumulés',defauts.length)
  }
  if(complet)assert.equal(vues,462)
  assert.deepEqual(erreurs,[])
  console.log(vues,'rendus dont',msaa,'avec MSAA ·',pixels,'pixels HDR contrôlés')
  assert.deepEqual(defauts,[])
}finally{
  await b.close()
}
