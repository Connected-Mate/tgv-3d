// Coordonnées métriques. X va du nez vers les voitures, Y mesure la hauteur
// au-dessus du rail, Z la distance latérale par rapport à l’axe de la voie.
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {Objectif,creerRendu} from '../objectif.mjs'
import {fanaux} from '../fanaux.mjs'
import {preparer,liberer} from '../matiere.mjs'
import {anciennes} from './chronologie.mjs'
import {calerEssieux} from './lointain.mjs'
import {plateau,fondDeStudio} from './plateau.mjs'

const {lerp,clamp,smoothstep}=T.MathUtils
const trio=['duplex','m','atlantique']
const lieu={duplex:[1.5,-5.04,1],m:[-1.79,0,1],atlantique:[1.67,5.04,1]}
const vecteur=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const source=new URL('modeles/',import.meta.url)

export function cadrage(modele,ratio,decor='studio'){
  const vertical=1-smoothstep(ratio,.68,1.52)
  const bas=modele==='atlantique'||modele==='reseau'||anciennes.includes(modele)
  if(modele==='trio'){
    const fov=T.MathUtils.radToDeg(2*Math.atan(lerp(.423,.417,vertical)/Math.min(1.86,ratio)))
    const distance=lerp(19.2,13.83,vertical)
    return {oeil:[-distance,lerp(2.61,5.54,vertical),lerp(.27,.01,vertical)],vise:[1,lerp(1.65,1.03,vertical),0],fov}
  }
  const m=modele==='m',x=m?7.34:8.28
  const vise=[lerp(x,m?4.7:5.09,vertical),lerp(bas?1.62:1.88,1.77,vertical),0]
  const angle=lerp(.615,.377,vertical),distance=lerp(23.4,18.75,vertical)
  return {oeil:[vise[0]-distance*Math.cos(angle),decor==='studio'?3.16:3.26,distance*Math.sin(angle)],
    vise,fov:T.MathUtils.radToDeg(2*Math.atan(lerp(.471,.223,vertical)/Math.min(ratio,2.1)))}
}

export class SceneStudio {
  constructor(conteneur,modeles,changement){
    this.donnees=modeles
    this.changement=changement
    this.tactile=matchMedia('(pointer:coarse)').matches
    this.scene=new T.Scene()
    this.rendu=creerRendu(this.tactile,false)
    this.rendu.toneMapping=T.NeutralToneMapping
    this.rendu.setClearColor(0,0)
    this.rendu.shadowMap.enabled=true
    this.rendu.shadowMap.autoUpdate=false
    this.rendu.shadowMap.type=T.PCFSoftShadowMap
    this.rendu.info.autoReset=false
    this.canvas=this.rendu.domElement
    this.canvas.tabIndex=0
    this.canvas.setAttribute('aria-label','Studio 3D. Faites glisser pour tourner, pincez ou utilisez la molette pour zoomer.')
    conteneur.append(this.canvas)
    this.camera=new T.PerspectiveCamera(32,1,.43,310)
    this.orbite=new OrbitControls(this.camera,this.canvas)
    this.orbite.enableDamping=true
    this.orbite.dampingFactor=.106
    this.orbite.rotateSpeed=.48
    this.orbite.panSpeed=.51
    this.orbite.zoomSpeed=.78
    this.orbite.maxPolarAngle=Math.PI*.509
    this.orbite.minAzimuthAngle=-Math.PI+.033
    this.orbite.maxAzimuthAngle=-.033
    this.orbite.minPolarAngle=.31
    this.orbite.screenSpacePanning=true
    this.orbite.minDistance=2.1
    this.orbite.maxDistance=44
    this.orbite.addEventListener('change',()=>this.demande())
    this.orbite.addEventListener('start',()=>{this.manuel=true;this.changement('toucher')})
    this.loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    this.rames=new Map()
    this.promesses=new Map()
    this.lointain={image:{value:null},uDepart:{value:0},taux:{value:1},hauteur:{value:0},attaque:{value:0}}
    this.glace=new Objectif(this.rendu)
    this.plateau=plateau(this.rendu,this.scene,this.camera,!this.tactile)
    this.observateur=new ResizeObserver(()=>this.taille())
    this.observateur.observe(conteneur)
    this.cadre=conteneur
    this.taille()
    this.rayon=new T.Raycaster()
    this.canvas.addEventListener('webglcontextlost',ev=>{
      ev.preventDefault();this.perte=true
      this.changement('perte')
    })
    this.canvas.addEventListener('webglcontextrestored',()=>location.reload())
  }
  taille(){
    // Une rotation du téléphone ne doit pas changer la taille de la piste en cours.
    if(this.prise)return
    const w=this.cadre.clientWidth,h=this.cadre.clientHeight
    if(!w||!h||w===this.w&&h===this.h)return
    this.w=w;this.h=h
    this.camera.aspect=w/h
    this.camera.updateProjectionMatrix()
    this.rendu.setDrawingBufferSize(w,h,Math.min(this.tactile?2:1.85,window.devicePixelRatio,Math.sqrt((this.tactile?1.8:3.6)*1e6/(w*h))))
    if(this.modele&&!this.manuel)this.recentrer()
    // Replacer les trois étiquettes avant le premier affichage après rotation.
    // Le prochain rendu WebGL peut arriver une image plus tard.
    if(this.modele==='trio')this.changement('image')
    this.demande()
  }
  async importer(id){
    if(!this.promesses.has(id)){
      const promesse=this.loader.loadAsync(new URL(id+'.glb?v=15',source).href).then(glb=>{
        const groupe=glb.scene
        groupe.name=id
        const spec=this.donnees[id]
        const sources=preparer(groupe,true,spec)
        for(const {m,intensite,coef} of sources)m.emissiveIntensity=intensite*coef
        calerEssieux(groupe,spec)
        const feux=fanaux(groupe,spec)
        feux.regler(true,true)
        fondDeStudio(groupe,this.lointain)
        groupe.visible=false
        this.scene.add(groupe)
        this.rames.set(id,{groupe,spec,feux})
        return groupe
      }).catch(e=>{this.promesses.delete(id);throw e})
      this.promesses.set(id,promesse)
    }
    return this.promesses.get(id)
  }
  async preparer(modele,decor,progres=()=>{}){
    const liste=modele==='trio'?trio:[modele]
    const taches=liste.map(id=>this.importer(id))
    if(decor!=='studio'){
      taches.push(import('./exterieur.mjs').then(({Exterieur})=>{
        this.milieu??=new Exterieur(this.scene,this.rendu,this.tactile,this.lointain)
        return this.milieu.charger(decor)
      }))
    }
    let faits=0
    await Promise.all(taches.map(t=>t.then(()=>progres(++faits/taches.length))))
  }
  // Le studio ne conserve pas les deux livrées d’époque en mémoire GPU
  // pendant la visite des cinq rames INOUI. Ne retirer qu’un groupe masqué.
  libererAnciennes(){
    for(const id of anciennes){
      const objet=this.rames.get(id)
      if(!objet||objet.groupe.visible)continue
      this.promesses.delete(id)
      this.rames.delete(id)
      objet.feux.liberer()
      objet.groupe.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
      liberer(objet.groupe)
    }
  }
  cadrer({oeil,vise,fov}){
    this.camera.fov=fov;this.camera.updateProjectionMatrix()
    this.camera.position.fromArray(oeil)
    this.orbite.target.fromArray(vise)
    this.camera.lookAt(this.orbite.target)
    this.camera.updateMatrixWorld()
  }
  recenterOrbite(){
    this.orbite.enableDamping=false
    this.orbite.update()
    this.orbite.enableDamping=true
  }
  recentrer(){
    this.manuel=false
    this.recenterOrbite()
    this.cadrer(cadrage(this.modele,this.camera.aspect,this.decor))
    this.orbite.update()
    this.demande()
  }
  installer(modele,decor,maintenir=false){
    const groupe=modele==='trio'
    this.modele=modele;this.decor=decor
    const liste=groupe?trio:[modele]
    this.liste=liste
    this.orbite.minDistance=groupe?12:2.1
    this.orbite.minAzimuthAngle=groupe?-2.25:-Math.PI+.045
    this.orbite.maxAzimuthAngle=groupe?-.91:-.045
    this.orbite.maxDistance=groupe?36:39
    for(const [id,objet]of this.rames){
      objet.groupe.visible=liste.includes(id)
      if(!objet.groupe.visible)continue
      const [x,z]=groupe?lieu[id]:[0,0]
      objet.groupe.position.set(x,0,z)
      objet.groupe.updateMatrixWorld(true)
      objet.feux.regler(decor==='studio',true)
    }
    this.feux=this.rames.get(groupe?'m':modele).feux
    this.voisins=groupe?[this.rames.get('duplex').feux,this.rames.get('atlantique').feux]:[]
    if(!anciennes.includes(modele))this.libererAnciennes()
    if(decor==='studio'){
      this.milieu?.cacher()
      this.plateau.activer(groupe?trio.map(i=>lieu[i]):[[0,0,1]])
    }else{
      this.plateau.cacher()
      this.milieu.activer(decor,this.donnees[modele])
    }
    this.rendu.shadowMap.needsUpdate=true
    if(!maintenir)this.recentrer()
    this.demande()
  }
  projection(id){
    const g=this.rames.get(id).groupe
    const v=vecteur(g.position.x+.8,-.25,g.position.z).project(this.camera)
    return {x:(1+v.x)*this.w/2,y:(1-v.y)*this.h/2,visible:Math.abs(v.z)<1}
  }
  identifier(x,y){
    const r=this.canvas.getBoundingClientRect()
    this.rayon.setFromCamera(new T.Vector2((x-r.x)/r.width*2-1,1-(y-r.y)/r.height*2),this.camera)
    let id=null,minimum=Infinity
    for(const nom of this.liste){
      const o=this.rames.get(nom).groupe
      const p=this.rayon.intersectObject(o,true)[0]
      if(p&&p.distance<minimum){minimum=p.distance;id=nom}
    }
    return id
  }
  borner(){
    const t=this.orbite.target,c=this.camera.position
    const groupe=this.modele==='trio'
    const z=clamp(t.z,groupe?-6:-1.64,groupe?6:1.64),y=clamp(t.y,.12,4.18),x=clamp(t.x,-.4,groupe?5.8:20.9)
    c.x+=x-t.x;c.y+=y-t.y;c.z+=z-t.z;t.set(x,y,z)
    c.y=clamp(c.y,.19,21.)
    const az=this.orbite.getAzimuthalAngle()
    if(az>0||az<-Math.PI){
      // Les deux flancs sont visitables. La caméra reste devant le groupe examiné.
      c.x=Math.min(c.x,x+.001)
    }
    if(c.x>0&&!groupe&&Math.abs(c.z)<1.9&&c.y<4.6)c.z=Math.sign(c.z||1)*1.9
    this.camera.lookAt(t)
    this.camera.updateMatrixWorld()
  }
  demande(){
    if(this.enCours||this.perte||!this.modele||this.fixe)return
    this.enCours=requestAnimationFrame(t=>{
      this.enCours=0
      if(this.fixe||this.perte)return
      if(this.film)this.film(t)
      else{this.orbite.update();this.borner()}
      this.tracer()
      if(this.film)this.demande()
    })
  }
  tracer(){
    const rendu=this.rendu
    rendu.info.reset()
    if(this.decor==='studio')this.plateau.refleter()
    else this.milieu?.actualiser(this.camera)
    this.glace.tracer({rendu,vue:{camera:this.camera,centre:this.orbite.target,entier:false,salle:false},
      scene:this.scene,feux:this.feux,voisins:this.voisins,options:{soir:this.decor==='studio',voie:true}})
    this.changement('image')
  }
}

