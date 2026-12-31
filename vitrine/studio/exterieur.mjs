// Les panoramas sont issus de photographies à 360°. La même direction de
// lumière pilote le ciel, le reflet des vitres et les ombres sur la voie.
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {talus as bordure} from '../talus.mjs'
import {talus,hauteur} from './terrain/accotements.mjs'
import {assise} from '../assise.mjs'
import {coupon} from '../volume.mjs'

const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const chemin=(nom)=>new URL(nom,import.meta.url).href
const parametres={
  foret:{origine:.156,soleil:.6002,angle:39.4,brume:0x4d6352,lumiere:2.08,eclat:1.04,indirect:.86},
  alpes:{origine:.442,soleil:.6005,angle:42.1,brume:0xbbc5c6,lumiere:2.18,eclat:.986,indirect:1.07}
}

const lireCiel=`
      uniform sampler2D image;
      uniform float uDepart,taux,hauteur,attaque;
      vec3 paysage(vec3 dir){
        float u=atan(dir.z,dir.x)/6.283185307+uDepart;
        float v=asin(clamp(dir.y,-1.,1.))/3.14159265+.5;
        v+=hauteur*(1.-smoothstep(.47,.86,v));
        vec3 c=texture2D(image,vec2(u,clamp(v,.0,1.))).rgb;
        c*=taux;
        c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),attaque);
        return c;
      }
`

// Projeter le même rayon sur la photographie et sur l’extrémité du
// maillage. Seule la prairie lointaine se fond dans l’image à 360°.
function lisiere(terrain,ciel,nom){
  const traites=new Set()
  terrain.traverse(o=>{
    const m=o.material
    if(m?.name!=='Accotement'||traites.has(m))return
    traites.add(m)
    const base=m.onBeforeCompile,cle=m.customProgramCacheKey()
    const bord=nom==='foret'?'8.2,21.':'7.9,27.'
    m.customProgramCacheKey=()=>cle+'-lisiere-'+nom
    m.onBeforeCompile=function(code,r){
      base.call(this,code,r)
      Object.assign(code.uniforms,ciel.material.uniforms)
      code.fragmentShader=lireCiel+code.fragmentShader.replace('#include <fog_fragment>',`
        #include <fog_fragment>
        vec3 rayonCiel=-vViewPosition*mat3(viewMatrix);
        vec3 pointSol=rayonCiel+cameraPosition;
        vec3 paysageAuLoin=paysage(normalize(rayonCiel));
        float versHorizon=max(smoothstep(${bord},abs(pointSol.z)),smoothstep(42.,98.,abs(pointSol.x)));
        gl_FragColor.rgb=mix(gl_FragColor.rgb,linearToOutputTexel(vec4(paysageAuLoin,1.)).rgb,versHorizon);
      `)
    }
  })
}

function panorama(texture,nom){
  texture.colorSpace=T.SRGBColorSpace
  texture.wrapS=T.RepeatWrapping
  texture.anisotropy=4
  const p=parametres[nom],foret=nom==='foret'
  const shader=new T.ShaderMaterial({
    uniforms:{image:{value:texture},uDepart:{value:p.origine},taux:{value:foret?.81:1.053},
      hauteur:{value:foret?.007:.025},attaque:{value:foret?.12:.04}},
    side:T.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        vec4 cible=projectionMatrix*vec4(mat3(viewMatrix)*direction,1.);
        gl_Position=cible.xyww;
      }`,
    fragmentShader:`
      ${lireCiel}
      varying vec3 direction;
      void main(){
        vec3 c=paysage(normalize(direction));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const ciel=new T.Mesh(new T.SphereGeometry(12,46,26),shader)
  ciel.frustumCulled=false;ciel.renderOrder=-50
  ciel.name='Horizon · '+nom
  return ciel
}

function assemblerVoie(source,lit){
  // Doubler la portée du coupon de démonstration. Les fils et les
  // pendules suivent la portée, les fûts et les consoles gardent leur section.
  if(!lit)source.scene.traverse(o=>{
    if(/^(Poteau|Console)_/.test(o.name))o.position.x*=2
    else if(/^(Contact|Feeder|Pendules|Porteur|Protection)_/.test(o.name))o.scale.x=2
  })
  const voie=coupon(source)
  if(lit)bordure(voie)
  voie.traverse(o=>{
    if(!o.isMesh)return
    if(o.material.name==='Ombre du ballast'){o.visible=false;return}
    o.receiveShadow=true
    o.castShadow=!lit||/Rail|Roulement|Flanc/.test(o.material.name)
    if(o.material.map)o.material.map.anisotropy=8
  })
  const groupe=new T.Group()
  for(let n=lit?-2:-1;n<(lit?5:3);n++){
    const m=n===0?voie:voie.clone()
    m.position.x=lit?-6+48*n:1.5+96*n
    if(!lit)m.scale.z=-1
    if(lit&&n!==0&&n!==-1){
      for(const o of m.children)if(!['LGV_Ballast','LGV_Retombee','LGV_Roulement','LGV_Traverses',
        'LGV_Flanc','LGV_Beton','LGV_Traverses_beton'].includes(o.material?.name))o.visible=false
    }
    groupe.add(m)
  }
  return groupe
}

function boisement(gltf){
  const g=new T.Group()
  const plant=[
    [-14,-20,2.38,2.1],[-6,-26,2.26,.6],[2.5,-27,2.76,3.8],[10.1,-22.3,2.72,1.03],
    [17.1,-14.5,2.12,4.2],[26.5,-10.5,2.58,5.1],[37,-11.6,1.91,2.2],
    [46.2,-11,2.23,.22],[56.3,-14,2,1.7],[64,-10,1.19,2.9],
    [-13.4,26.,2.52,1.1],[-5.7,26.8,2.46,5.2],[3,27.6,2.68,.48],
    [12.7,22.6,2.71,2.2],[20.7,16.9,2.07,5.6],[27.6,9.85,1.66,4.13],[37,12,2.15,3.2],
    [47.1,10.1,1.31,2.35],[55.2,12.6,2.2,3.4],[62.4,11.3,1.54,1.08]
  ]
  const axe=vec(0,1,0),q=new T.Quaternion(),m=new T.Matrix4()
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse(o=>{
    if(!o.isMesh)return
    const feuillage=/feuill/i.test(o.material.name)
    const mat=o.material
    mat.side=T.DoubleSide
    if(mat.map)mat.map.anisotropy=4
    if(feuillage){mat.alphaToCoverage=false;mat.color.multiplyScalar(.94)}
    for(let k=0;k<plant.length;k+=5){
      const tiges=plant.slice(k,k+5)
      const inst=new T.InstancedMesh(o.geometry,mat,tiges.length)
      for(const [j,[x,z,e,rot]]of tiges.entries()){
        // La base des grands arbres doit passer derrière le sous-bois,
        // là où le terrain se fond dans l’image du lointain.
        const etage=T.MathUtils.smoothstep(Math.abs(z),9,26)
        const pied=hauteur('foret',x,z)-.24-1.91*etage
        m.compose(vec(x,pied,z),q.setFromAxisAngle(axe,rot),vec(e,e*(1.01+.2*Math.sin(rot))+.42*etage,e))
        m.multiply(o.matrixWorld)
        inst.setMatrixAt(j,m)
        inst.setColorAt(j,new T.Color(1,.95+.045*Math.cos(x),.87+.09*Math.sin(z)))
      }
      inst.computeBoundingSphere()
      inst.castShadow=true;inst.receiveShadow=true
      g.add(inst)
    }
  })
  return g
}

export class Exterieur{
  constructor(scene,rendu,tactile){
    this.scene=scene;this.rendu=rendu;this.tactile=tactile
    this.commun=new T.Group()
    this.commun.visible=false
    scene.add(this.commun)
    this.stock=new Map();this.lieux=new Map()
    const direct=this.direct=new T.DirectionalLight(0xfff1de,2.44)
    direct.castShadow=true
    direct.shadow.mapSize.setScalar(Math.min(tactile?2048:4096,rendu.capabilities.maxTextureSize))
    direct.shadow.radius=3.1
    direct.shadow.normalBias=.023
    direct.shadow.bias=-.000066
    Object.assign(direct.shadow.camera,{left:-23,right:23,top:21,bottom:-21,near:1,far:101})
    direct.shadow.camera.updateProjectionMatrix()
    direct.target.position.set(11,1,0)
    this.hemisphere=new T.HemisphereLight(0xdce9ff,0xd7cebd,.52)
    this.retour=new T.DirectionalLight(0xfffcf6,.71)
    this.retour.position.set(-5.4,6.6,4.7)
    this.commun.add(direct,direct.target,this.hemisphere,this.retour)
  }
  charger(nom){
    if(!this.stock.get(nom)){
      const promesse=this.creer(nom).catch(e=>{this.stock.delete(nom);throw e})
      this.stock.set(nom,promesse)
    }
    return this.stock.get(nom)
  }
  async creer(nom){
    const monde=new T.Group()
    const type=nom==='foret'?'foret':'campagne'
    const glb=new GLTFLoader()
    if(!this.rails){
      this.rails=Promise.all(['voie','catenaire'].map(i=>glb.loadAsync(chemin('../../glb/'+i+'.glb'))))
        .then(([v,c])=>{
          this.voie=assemblerVoie(v,true)
          this.commun.add(this.voie,assemblerVoie(c,false))
        })
        .catch(e=>{this.rails=null;throw e})
    }
    const terrain=talus(type)
    const [image,hdr,arbre]=await Promise.all([
      new T.TextureLoader().loadAsync(chemin('panoramas/'+nom+'.webp')),
      new HDRLoader().setDataType(T.FloatType).loadAsync(chemin('panoramas/'+nom+'.hdr')),
      nom==='foret'?glb.loadAsync(chemin('terrain/feuillu.glb')):null,
      this.rails,terrain.pret
    ])
    // Le soleil directionnel est déjà calculé à part. Écrêter uniquement son disque
    // avant convolution évite d’en doubler l’intensité dans le vernis.
    const d=hdr.image.data
    for(let i=0;i<d.length;i+=4){
      const k=Math.min(1,16/Math.max(.00001,d[i],d[i+1],d[i+2]))
      d[i]*=k;d[i+1]*=k;d[i+2]*=k
    }
    const gen=new T.PMREMGenerator(this.rendu)
    const env=gen.fromEquirectangular(hdr)
    gen.dispose();hdr.dispose()
    const ciel=panorama(image,nom)
    lisiere(terrain,ciel,nom)
    monde.visible=false
    monde.add(terrain,ciel)
    if(arbre)monde.add(boisement(arbre))
    this.scene.add(monde)
    this.lieux.set(nom,{monde,env,ciel,terrain})
  }
  activer(nom,fiche){
    if(this.appuis)this.appuis(fiche)
    else this.appuis=assise(this.voie,fiche)
    this.cacher()
    const {monde,env}=this.lieux.get(nom)
    this.commun.visible=monde.visible=true
    this.nom=nom
    const cfg=parametres[nom],foret=nom==='foret'
    const a=2*Math.PI*(cfg.soleil-cfg.origine),h=cfg.angle*Math.PI/180
    this.direct.position.set(Math.cos(a)*Math.cos(h),Math.sin(h),Math.sin(a)*Math.cos(h)).multiplyScalar(59).add(this.direct.target.position)
    this.direct.intensity=cfg.lumiere
    this.retour.intensity=foret?.54:.49
    this.hemisphere.intensity=foret?.79:.69
    this.scene.environment=env.texture
    this.scene.environmentRotation.set(0,2*Math.PI*(cfg.origine-.5),0)
    this.scene.environmentIntensity=cfg.indirect
    this.scene.background=null
    this.scene.fog=new T.Fog(new T.Color(cfg.brume),foret?34:38,foret?132:174)
    this.rendu.toneMappingExposure=cfg.eclat
  }
  actualiser(camera){
    this.lieux.get(this.nom).ciel.position.copy(camera.position)
  }
  cacher(){
    this.commun.visible=false
    for(const {monde} of this.lieux.values())monde.visible=false
  }
}

