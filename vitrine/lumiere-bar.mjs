import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'

import {carafe} from './verre-bar.mjs'
import {miroir} from './miroir-bar.mjs'
import {reglette} from './reglette-bar.mjs'
import {grain} from './toucher.mjs'
import {brut} from './chemins.mjs'
import {champ} from './parcours-bar.mjs'

const racine=new URL(brut||'../',import.meta.url)
const obtenir=chemin=>new URL('historique/'+chemin,racine).href
const mauvais=g=>!g.attributes.uv||g.attributes.uv.count!==g.attributes.position.count

const point=([x,y,z])=>new T.Vector3(x,z,-y)

function verre(source,env){
  // La réfraction est limitée aux petits volumes du service. Les grandes
  // fenêtres ont une seule surface transparente et reflètent le plafond.
  if(!source.transparent||!/(Gobelet|Buvette|Eau plate|bouteille nervurée)/i.test(source.name))return source
  const m=new T.MeshPhysicalMaterial()
  const nom=source.name
  m.name=nom
  m.color.copy(source.color)
  m.roughness=Math.min(.044,source.roughness)
  m.ior=/boisson|eau plate/i.test(nom)?1.336:1.482
  m.transmission=/vin boisson/i.test(nom)?.32:/vin verre/i.test(nom)?.63:.962
  m.thickness=/bouteille|verre|boisson/i.test(nom)?.045:.021
  m.attenuationDistance=.057
  m.attenuationColor.copy(source.color)
  m.specularIntensity=1
  m.envMap=env
  m.envMapIntensity=1.45
  m.transparent=false
  m.side=T.FrontSide
  return m
}

// Même sens de laminage et mêmes fréquences que dans la scène de 1989.
// Échantillonnage dans le repère du train, indépendant de la caméra.
// Les niveaux de détail de la texture filtrent les stries sous un pixel.
function brosser(shader){
  shader.uniforms.uPatine={value:grain()}
  shader.fragmentShader='uniform sampler2D uPatine;\n'+shader.fragmentShader
    .replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      vec2 acier=vec2(lieuBar.x+.81*lieuBar.z,lieuBar.y);
      vec2 biais=vec2(lieuBar.z-.78*lieuBar.x,lieuBar.y);
      float marques=texture2D(uPatine,acier*(12.3/128.)).b-.5;
      marques+=.62*(texture2D(uPatine,biais*(29.7/128.)).b-.5);
      marques+=.34*(texture2D(uPatine,acier*(78.8/128.)).b-.5);
      marques+=.17*(texture2D(uPatine,biais*(201.5/128.)).b-.5);
      vec2 filBar=acier*vec2(.572,14.99);
      float grainBar=texture2D(uPatine,filBar).b-.5;
      grainBar+=.57*(texture2D(uPatine,biais*vec2(.31,4.78)).b-.5);
      float poidsBar=1.-smoothstep(1.55,5.3,128.*fwidth(filBar.y));
      grainBar*=poidsBar;
      diffuseColor.rgb*=1.+marques*.226+grainBar*.155;
      roughnessFactor=clamp(roughnessFactor+.206*marques+.121*grainBar,.126,.42);
    `)
}

function ancrer(model,lumiere,id,env,table){
  const p=id==='patrick'
  const sonde=point(p?[4.212,-.424,1.416]:[8.984,-.458,1.537])
  const ext=new T.Vector3(p?.96:2.39,.003,-1.2)
  const fin=new T.Vector3(p?6.913:15.423,2.079,1.2)
  const regles={
    barAtlas:{value:lumiere},bornes0:{value:ext},bornes1:{value:fin},
    centreSonde:{value:sonde}
  }
  const entete=`
  uniform sampler2D barAtlas;
  centroid varying vec2 planBar;
  centroid varying vec3 pointBar;
  centroid varying vec3 lieuBar;
  vec3 lireBar(vec2 uv) {
    return 8.0*pow(max(texture2D(barAtlas,uv).rgb,vec3(0.)),vec3(2.5));
  }
  `
  const controles=`
    uniform vec3 bornes0;
    uniform vec3 bornes1;
    uniform vec3 centreSonde;
    vec3 refletBar( vec3 direction,float r ) {
      vec3 origine=clamp(lieuBar,bornes0+0.001,bornes1-0.001);
      vec3 v=(mix(bornes0,bornes1,step(vec3(0.),direction))-origine)/
        (step(vec3(0.),direction)*2.-1.)/max(abs(direction),vec3(.00001));
      vec3 rencontre=origine+direction*min(v.x,min(v.y,v.z));
      return normalize(mix(direction,normalize(rencontre-centreSonde),1.-r*r));
    }
  `
  // Tirage sRGB. Ajustement du contraste sur les vues de référence Cycles.
  const developper=`
    #include <colorspace_fragment>
    #ifdef TONE_MAPPING
    vec3 rgbBar=gl_FragColor.rgb;
    float valeur=dot(rgbBar,vec3(.213,.715,.072));
    float ton=clamp(valeur,.001,.999);
    float contraste=pow(ton/(1.-ton),1.35);
    float gris=contraste/(contraste+1.26);
    float saturation=1.30*(.73+.27*gris/max(valeur,.003));
    gl_FragColor.rgb=clamp(vec3(gris+.025-.039*valeur)+(rgbBar-vec3(valeur))*saturation,0.,1.);
    #endif
  `
  const marques=new Set(),memos=new Map()
  model.traverse(o=>{
    if(!o.isMesh)return
    const g=o.geometry
    if(mauvais(g))throw new Error("Éclairement incomplet")
    g.setAttribute('luminaire',g.attributes.uv1??g.attributes.uv)
    if(!memos.has(o.material))memos.set(o.material,verre(o.material,env))
    const m=o.material=memos.get(o.material)
    if(!m.isMeshStandardMaterial||marques.has(m))return
    marques.add(m)
    const eau=carafe(o)
    const brosse=m.name==='Inox · brossé 18/10'
    if(m.map)m.map.anisotropy=4
    if(m.emissiveMap)m.emissiveMap.anisotropy=4
    const poli=table&&m.name.startsWith('Miroir · inox embouti')
    m.onBeforeCompile=shader=>{
      if(poli)Object.assign(shader.uniforms,table.uniforms)
      Object.assign(shader.uniforms,regles)
      shader.vertexShader=entete+'attribute vec2 luminaire;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        planBar=luminaire;
        lieuBar=position;
        pointBar=luminaire.y>.875?lireBar(luminaire):vec3(0.);
        #include <project_vertex>
      `)
      const rayon=T.ShaderChunk.envmap_physical_pars_fragment.replace('envMapRotation * reflectVec','envMapRotation * refletBar(reflectVec,roughness)')
      const lumi=T.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );',`
        vec3 flux=planBar.y>.875?pointBar:lireBar(planBar);
        irradiance += flux*PI;
        iblIrradiance += getIBLIrradiance( geometryNormal )*.025;
      `)
      shader.fragmentShader=entete+controles+shader.fragmentShader
       .replace('#include <envmap_physical_pars_fragment>',poli?table.entete+table.modifier(rayon):rayon)
       .replace('#include <lights_fragment_maps>',lumi)
       .replace('#include <colorspace_fragment>',developper)
      eau?.(shader)
      if(brosse)brosser(shader)
    }
    m.customProgramCacheKey=()=>brosse?'inox-du-bar':poli?'reflet-du-plateau':eau?'refraction-du-verre':'eclairement-de-la-voiture'
    if(p)reglette(m)
  })
}


function liberer(modele){
  const ressources=new Set()
  modele?.traverse(o=>{
    if(!o.isMesh)return
    ressources.add(o.geometry)
    for(const m of [o.material].flat()){
      ressources.add(m)
      for(const tex of Object.values(m))if(tex?.isTexture)ressources.add(tex)
    }
  })
  for(const t of ressources){
    if(t.isTexture)t.image?.close?.()
    t.dispose()
  }
}

export async function ouvrir(code,regard,signaler,progression){
  const ancien=code==='patrick'
  const canvas=document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(54,1,.047,35.)
  const r=new T.WebGLRenderer({canvas,antialias:true})
  const gl=r.getContext()
  const images=[]
  let maquette,table,ferme=false
  const perte=e=>{
    e.preventDefault()
    if(!ferme)signaler()
  }
  canvas.addEventListener('webglcontextlost',perte)
  function quitter(){
    if(ferme)return
    ferme=true
    canvas.removeEventListener('webglcontextlost',perte)
    canvas.remove()
    table?.quitter()
    liberer(maquette)
    for(const tex of images)tex.dispose()
    scene.clear()
    r.dispose()
    r.forceContextLoss()
  }

  try{
    let charge=0
    const garder=async promesse=>{
      const t=await promesse
      if(ferme){
        if(t.scene)liberer(t.scene)
        else t.dispose()
      }else{
        if(t.scene)maquette=t.scene
        else images.push(t)
        progression(++charge)
      }
      return t
    }
    const chargeur=new T.TextureLoader()
    const [,env,paysage,carte]=await Promise.all([
      garder(new GLTFLoader().loadAsync(obtenir(code+'-bar.glb'))),
      garder(new HDRLoader().loadAsync(obtenir('lumiere/'+code+'-reflet.hdr'))),
      garder(chargeur.loadAsync(obtenir('lumiere/prairie.webp'))),
      garder(chargeur.loadAsync(obtenir('lumiere/'+code+'-carte.webp')))
    ])
    if(ferme||gl.isContextLost())throw Error('Contexte interrompu')
    if(carte.image.width>r.capabilities.maxTextureSize)throw Error('Texture trop grande')
    r.transmissionResolutionScale=.85
    r.toneMapping=T.AgXToneMapping
    r.toneMappingExposure=ancien?1.425:1.04
    paysage.colorSpace=T.SRGBColorSpace
    env.mapping=paysage.mapping=T.EquirectangularReflectionMapping
    scene.environment=env
    scene.environmentIntensity=.83
    scene.background=paysage
    scene.backgroundIntensity=2.5*(ancien?2.84:1.70)
    scene.backgroundRotation.y=-(ancien?147:122)*Math.PI/180
    carte.generateMipmaps=false
    carte.minFilter=T.LinearFilter
    carte.flipY=false
    if(ancien)table=miroir(r,scene)
    ancrer(maquette,carte,code,env,table)
    scene.add(maquette)
    const cible=new T.Vector3()
    let dernier
    function taille(image=false){
      const w=Math.max(1,regard.clientWidth),h=Math.max(1,regard.clientHeight)
      const densite=image?3840/Math.max(w,h):Math.min(devicePixelRatio,2.25,Math.sqrt(4_000_000/(w*h)))
      const l=Math.round(w*densite),k=Math.round(h*densite)
      if(canvas.width!==l||canvas.height!==k)r.setSize(l,k,false)
      camera.aspect=w/h
    }
    function tracer(pose){
      if(ferme||gl.isContextLost())return
      dernier=pose
      const {x,y,z,site,azimut,focale}=pose
      camera.position.set(x,z,-y)
      cible.set(Math.cos(azimut)*Math.cos(site),Math.sin(site),-Math.sin(azimut)*Math.cos(site))
      camera.lookAt(cible.add(camera.position))
      camera.fov=champ(focale,camera.aspect)
      camera.updateProjectionMatrix()
      table?.projeter(camera)
      r.render(scene,camera)
    }
    taille()
    await r.compileAsync(scene,camera)
    if(gl.isContextLost())throw Error('Contexte perdu')
    regard.prepend(canvas)
    return {
      tracer,quitter,
      redimensionner(){taille();if(dernier)tracer(dernier)},
      image(){
        if(!dernier||ferme||gl.isContextLost())return Promise.reject(Error('Vue absente'))
        try{
          taille(true)
          tracer(dernier)
          return new Promise((ok,non)=>canvas.toBlob(b=>b?ok(b):non(Error('Image absente')),'image/png'))
        }finally{
          taille()
          tracer(dernier)
        }
      }
    }
  }catch(e){quitter();throw e}
}
