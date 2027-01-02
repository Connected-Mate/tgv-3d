import {toucher} from './toucher.mjs'
import {polirRoue} from './bandage.mjs'
import {patinerRoulement} from './patine-roulement.mjs'
import {essieux} from './assise.mjs'
import {filtrerGrille} from './filtre-grille.mjs'
import * as T from 'three'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'

import {cyclorama,vernir} from './reflets.mjs'
const borne=T.MathUtils.clamp
export function liberer(groupe) {
  const ressources=new Set()
  groupe?.traverse(obj=>{
    if(obj.geometry)ressources.add(obj.geometry)
    for(const m of [obj.material].flat())if(m) {
      ressources.add(m)
      for (const k in m) if(m[k]?.isTexture) ressources.add(m[k])
    }
  })
  for(const r of ressources){
    if(r.isTexture)r.source?.data?.close?.()
    r.dispose()
  }
  groupe?.removeFromParent()
}

// Le boudin touche le plateau à |z|=.686, 26 mm sous le plan de roulement.
// Les trois rayons suivent le boudin, la largeur du bandage et la roue entière.
function appuis(rame){
  const n=128, largeur=2.4, profondeur=1.8
  const pixels=new Uint8Array(n*n*4)
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=((i+.5)/n-.5)*largeur,z=((j+.5)/n-.5)*profondeur
    const voile=(rx,rz,decalage)=>Math.exp(-((x/rx)**2+((z-decalage)/rz)**2))
    const lumiere=(1-.81*voile(.118,.058,0))
                 *(1-.64*voile(.222,.137,.064))
                 *(1-.37*voile(.456,.304,.059))
    pixels[(j*n+i)*4+3]=Math.round(255*(1-lumiere))
  }
  const map=new T.DataTexture(pixels,n,n)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true

  // Une seule géométrie pour toute la rame. Les UV vont vers l’extérieur.
  const positions=[],uv=[],indices=[]
  for(const x of essieux(rame))for(const cote of [-1,1]){
    const a=positions.length/3
    for(const v of [0,1])for(const u of [0,1]){
      positions.push(x+(u-.5)*largeur,-.026,cote*.686+(v-.5)*profondeur)
      uv.push(u,cote>0?v:1-v)
    }
    indices.push(a,a+2,a+1,a+1,a+2,a+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const t=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
  t.renderOrder=-2
  return t
}

// Dans le passage de roue, l'âme du châssis masque une partie du
// cyclorama éclairé derrière la rame. Les jours entre les organes
// s'éclaircissent progressivement à l'approche du sol et des extrémités.
function contrejour(rame){
  const w=256,h=96
  const pixels=new Uint8Array(w*h*4)
  const lisse=(lo,hi,x)=>T.MathUtils.smoothstep(x,lo,hi)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=Math.abs(((i+.5)/w-.5)*5.92),y=(j+.5)/h*1.35
    const base=.168+.193*lisse(1.11,2.733,x)
    const jour=lisse(base-.054,base+.285,y)*(1-lisse(.94,1.35,y))
    const bord=1-lisse(1.774,2.89,x)
    const toile=1-Math.exp(-3.52*jour*bord)
    pixels[(j*w+i)*4+3]=255*toile
  }
  const map=new T.DataTexture(pixels,w,h)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const axes=essieux(rame),positions=[],uv=[],indices=[]
  for(let i=0;i<axes.length;i+=2){
    const x=(axes[i]+axes[i+1])*.5
    const a=positions.length/3
    for(const v of [0,1])for(const u of [0,1]){
      positions.push(x+(u-.5)*5.92,1.35*v,0)
      uv.push(u,v)
    }
    indices.push(a,a+1,a+2,a+1,a+3,a+2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const m=new T.MeshBasicMaterial({map,transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false})
  m.forceSinglePass=true
  const t=new T.Mesh(geo,m)
  t.renderOrder=-3
  return t
}

// L'occlusion en pied de caisse subsiste au-delà de la zone d'ombre portée.
// Ne jamais poser une bande noire opaque sur le ballast ou sur les rails.
export function contact(rame) {
  const g=new T.Group()
  const w=256,h=96
  const pixels=new Uint8Array(w*h*4)
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const dx=Math.abs((2*i+1)/w-1),dz=Math.abs((2*j+1)/h-1)
    pixels[((h-j-1)*w+i)*4+3]=255*Math.exp(-4.3*dx**14-5*dz**2)
  }
  const map=new T.DataTexture(pixels,w,h)
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  const geo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const part=(x,l,b,k)=>{
    const m=new T.MeshBasicMaterial({map,transparent:true,opacity:k,depthWrite:false,toneMapped:false})
    const t=new T.Mesh(geo,m)
    t.scale.set(l,1,b);t.position.set(x,-.025,0)
    t.renderOrder=-2
    g.add(t)
  }
  const poutres=[{x:0,length:rame.power},...rame.caisses,{x:rame.length-rame.power,length:rame.power}]
  for(const {x,length} of poutres) {
    const avant=x===0?1:x+length>=rame.length-.005?-1:0
    const u=x+length/2+avant*.948
    part(u,length*1.18-Math.abs(avant)*1.59,6.42,.321)
    part(u,length*1.13-Math.abs(avant)*2.22,3.59,.48)
  }
  for(const {x} of rame.caisses.slice(1))part(x,4.7,4.8,.51)
  for(const d of [4.1,rame.power-3.1,rame.power+3.46]) {
    part(d,4.65,4.8,.56);part(rame.length-d,4.65,4.8,.56)
  }
  g.add(appuis(rame))
  const ensemble=new T.Group()
  const dessous=contrejour(rame)
  ensemble.add(g,dessous)
  ensemble.avecVoie=active=>{
    // En l’absence du plateau, la pénombre se prolonge entre les
    // deux files de rail, jusqu’à la hauteur des traverses.
    g.visible=!active
    const bas=active?-.192:0
    dessous.position.y=bas
    dessous.scale.y=1-bas/1.35
  }
  return ensemble
}

export function preparer(modele,exterieur,spec) {
  const uniques=new Set(), sources=[]
  modele.updateMatrixWorld(true)
  const roulement=exterieur&&patinerRoulement(modele,spec)
  modele.traverse(o=>{
    if(!o.isMesh)return
    const m=o.material
    const nom=m.name.toLowerCase()
    const marque=/marquage|identite|plaque|insigne|logo|encre|adh.sif/.test(nom)
    // La peinture suit la coque. C’est le panneau qui projette l’ombre.
    if(exterieur&&nom.startsWith('identite ')&&m.map&&m.alphaTest>0)m.transparent=true
    const imprime=exterieur&&marque&&m.transparent
    o.castShadow=!imprime&&(!m.transparent||m.alphaTest>.15||nom==='toile de store')
    o.receiveShadow=imprime||!m.transparent
    if(!exterieur&&nom==='toile de store'){o.renderOrder=3;m.depthWrite=false;m.forceSinglePass=true}
    if(uniques.has(m))return
    uniques.add(m)
    if(exterieur&&m.transparent&&marque) {
      m.depthWrite=false
      m.alphaTest=.024
      m.polygonOffset=true
      m.polygonOffsetFactor=-1
      m.polygonOffsetUnits=-1
      m.forceSinglePass=true
    }
    if(m.map)m.map.anisotropy=marque?16:8
    if(m.normalMap)m.normalMap.anisotropy=4
    if(!m.isMeshStandardMaterial)return
    if(exterieur&&m.transparent&&!marque) {
      m.depthWrite=false
      m.forceSinglePass=true
    }
    if(!exterieur){
      if(nom==='cristal'){m.depthWrite=false;m.forceSinglePass=true}
      if(nom==='clair frigo'){
        m.opacity=.064;m.depthWrite=false;m.roughness=.118
        m.metalness=.161;m.forceSinglePass=true
      }
      toucher(m)
    }
    if(exterieur&&!roulement.has(m)&&!polirRoue(m)){vernir(m,spec);filtrerGrille(m,spec)}
    if(m.emissive?.getHex()||m.emissiveMap){
      const lanterne=/diodes|lanterne|lentilles|feux|signalisation|optiques|fanal|veilleuse|fresnel|rouge arrière/.test(nom)
      sources.push({m,intensite:m.emissiveIntensity,coef:lanterne?4.7:exterieur?1.54:1.04})
    }
  })
  return sources
}

export class Lumiere {
  constructor(scene,renderer,modifier) {
    this.scene=scene;this.renderer=renderer;this.modifier=modifier
    this.ciels=new Map()
    const cle=this.cle=new T.DirectionalLight(0xfffaf0,1.64)
    cle.castShadow=true
    cle.shadow.mapSize.setScalar(Math.min(2048,renderer.capabilities.maxTextureSize))
    cle.shadow.bias=-.00015;cle.shadow.normalBias=.0085
    cle.shadow.radius=3
    this.fond=new T.HemisphereLight(0xffffff,0x8994a1,.54)
    this.contre=new T.DirectionalLight(0xc9d9f3,.65)
    this.contre.position.set(6,5,-4)
    this.sol=new T.Mesh(new T.PlaneGeometry(1050,1050).rotateX(-Math.PI/2),
      new T.ShadowMaterial({opacity:.066,depthWrite:false,transparent:true}))
    this.sol.position.y=-.027
    this.sol.renderOrder=-4
    this.sol.receiveShadow=true
    scene.add(cle,cle.target,this.fond,this.contre,this.sol)
    renderer.toneMapping=T.NeutralToneMapping
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFSoftShadowMap
    renderer.shadowMap.autoUpdate=false
    this.sources=[];this.sequence=0
  }
  environnement(soir) {
    if(!this.ciels.has(soir))this.ciels.set(soir,this.charger(soir))
    return this.ciels.get(soir)
  }
  async charger(soir) {
    const url=new URL(soir?'sunset_in_the_chalk_quarry.hdr':'kloppenheim_03.hdr',import.meta.url)
    const hdr=cyclorama(await new HDRLoader().setDataType(T.FloatType).loadAsync(url.href),soir)
    const gen=new T.PMREMGenerator(this.renderer)
    try{
      const rt=gen.fromEquirectangular(hdr)
      return rt
    }finally{gen.dispose();hdr.dispose()}
  }
  orienter(x,champ,forcer=false) {
    if(this.fauteuil){
      if(this.origine==='assise'&&!forcer)return
      this.origine='assise'
      const {cle}=this,c=cle.shadow.camera
      cle.target.position.set(-.164,.59,0)
      cle.position.set(1.82,3.83,this.soir?-1.98:2.73)
      c.left=-1.24;c.right=1.24;c.bottom=-1.18;c.top=1.18
      c.near=.5;c.far=9
      c.updateProjectionMatrix()
      this.renderer.shadowMap.needsUpdate=true
      return
    }
    if(this.salle){
      // La nappe de soleil est fixée à la voiture. En tournant la tête, on
      // ne recentre ni la projection ni les ombres des montants sur le tissu.
      if(this.origine==='salle'&&!forcer)return
      this.origine='salle'
      const {cle}=this,c=cle.shadow.camera
      cle.target.position.set(0,1.12,0)
      cle.position.set(-11.25,5.97,14)
      c.left=-8.52;c.right=8.52;c.bottom=-3.64;c.top=3.64
      c.near=.3;c.far=33
      c.updateProjectionMatrix()
      this.renderer.shadowMap.needsUpdate=true
      return
    }
    const extension=borne(Math.ceil(champ/6)*3.9,10,151)
    const origine=Math.round(x/4)*4
    if(!forcer&&this.origine===origine&&this.extension===extension)return
    this.origine=origine;this.extension=extension
    const {cle,soir}=this
    cle.target.position.set(origine,1.8,0)
    const cote=soir?-1:1
    cle.position.set(origine-(soir?78:45),soir?34:87,55*cote)
    const c=cle.shadow.camera
    // Au recentrage, décaler le cadre d’un nombre entier de texels dans
    // le plan de la lumière. Une arête fixe conserve ainsi son ombre.
    const axes=new T.Matrix4().lookAt(cle.position,cle.target.position,c.up).elements
    const hauteur=extension*.73+4
    const caler=(centre,pas)=>Math.round(centre/pas)*pas-centre
    const dx=caler(origine*axes[0],2*extension/cle.shadow.mapSize.x)
    const dy=caler(origine*axes[4],2*hauteur/cle.shadow.mapSize.y)
    c.left=dx-extension;c.right=dx+extension
    c.top=dy+hauteur;c.bottom=dy-hauteur
    c.near=.3;c.far=290
    c.updateProjectionMatrix()
    this.renderer.shadowMap.needsUpdate=true
  }
  regler({interieur=false,fauteuil=false,bar='',soir=false,feux=true,voie=false}) {
    const {scene,renderer,cle,contre,fond,sol}=this
    this.soir=soir;this.interieur=interieur;this.feux=feux
    const salle=interieur&&!fauteuil
    this.salle=salle;this.fauteuil=fauteuil
    sol.material.opacity=fauteuil?.012:.066
    sol.visible=!salle;sol.position.y=voie&&!interieur?-.742:fauteuil?-.001:interieur?-.032:-.026
    scene.environmentRotation.y=soir?-.26:.16
    scene.environmentIntensity=salle?(soir?.103:.374):soir?.62:.87
    renderer.toneMappingExposure=salle?(soir?1.116:1.064):soir?1.04:.922
    cle.color.set(salle?(soir?0x92abd7:0xfff6e8):soir?0xffbe88:0xfff5e7)
    cle.intensity=salle?(soir?.386:3.12):soir?.54:1.25
    cle.shadow.bias=salle?-.000189:-.00015
    cle.shadow.normalBias=salle?.00645:.0085
    contre.color.set(soir?0x92b7ff:0xc2d7ed)
    contre.intensity=salle?(soir?.171:.48):soir?.92:.69
    fond.color.set(soir?0x859dcc:salle?0xf9fcff:0xfffbf4)
    fond.groundColor.set(soir?0x434d67:salle?0xe4dcd3:0x9ca8b8)
    fond.intensity=salle?(soir?.534:2.08):soir?.34:.53
    // Au bar Océane, les grands diffuseurs des deux rives prennent le
    // relais du soleil sur le comptoir crème et la laque de la canopée.
    if(bar&&salle&&!soir){
      if(bar==='oceane'){
        cle.intensity=.351
        fond.intensity=1.227
        scene.environmentIntensity=.321
      }else if(bar==='atlantique'||bar==='reseau'){
        cle.intensity=.572
        fond.intensity=1.584
        scene.environmentIntensity=.357
      }else if(bar==='duplex'){
        cle.intensity=1.739
        fond.intensity=1.831
      }else if(bar==='m'){
        cle.intensity=1.766
        fond.intensity=2.14
      }
    }
    if(fauteuil){
      // Éclairer le tissu depuis la face avant du siège. Le reflet froid au
      // dos détache le bord de la coque, aussi en vue de côté.
      cle.color.set(soir?0xffdec6:0xfff6eb)
      cle.intensity=soir?1.13:1.885
      cle.shadow.normalBias=.00185;cle.shadow.bias=-.000096
      contre.position.set(-3.1,2.1,-1.7)
      contre.color.set(soir?0xb6cbff:0xeff4ff)
      contre.intensity=soir?1.14:1.71
      fond.intensity=soir?.523:.812
      scene.environmentIntensity=soir?.39:.595
      renderer.toneMappingExposure=soir?1.041:1.109
    }else contre.position.set(6,5,-4)
    for(const {m,intensite,coef} of this.sources) m.emissiveIntensity=feux?intensite*(soir?coef:1):0
    this.origine=null
    const k=++this.sequence
    return this.environnement(soir).then(r=>{
      if(this.sequence!==k)return
      scene.environment=r.texture;this.modifier()
    }).catch(()=>{this.ciels.delete(soir)})
  }
  actualiser(camera,centre) {
    const angle=camera.isOrthographicCamera?(camera.right-camera.left)/camera.zoom:
      2*camera.position.distanceTo(centre)*Math.tan(T.MathUtils.degToRad(camera.fov*.5))*camera.aspect
    this.orienter(centre.x,angle)
  }
}
