import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Lumiere,liberer,preparer,contact} from './matiere.mjs'
import {eclairageSalle} from './salles.mjs'
import {fanaux} from './fanaux.mjs'
import {eclairement} from './eclairement.mjs'
import {contreporte} from './contreporte.mjs'
import {paysage} from './dehors/paysage.mjs'
import {Objectif,creerRendu} from './objectif.mjs'
import {Cadre} from './cadre.mjs'
import {regrouper} from './instances.mjs'
import {assise} from './assise.mjs'
import {talus} from './talus.mjs'

const racine=new URL('../glb/',import.meta.url)
const borne=T.MathUtils.clamp
const reduit=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const loader=new GLTFLoader()
async function importer(nom,signal,avantLecture,source) {
  signal.throwIfAborted()
  const reponse=await fetch(source??new URL(nom+'.glb',racine),{signal})
  if(!reponse.ok)throw new Error('Modèle indisponible '+nom)
  const octets=await reponse.arrayBuffer()
  signal.throwIfAborted()
  avantLecture?.()
  return loader.parseAsync(octets,racine.href)
}

function libererModele(obj){
  obj.contreporte?.liberer();obj.feux?.liberer();obj.eclairage?.liberer();obj.dissocier?.()
  liberer(obj.g)
}

// Les dormants, le soufflet et le volume du sas restent solidaires de la caisse.
// Les deux côtés sont indépendants pour garder fermée la porte opposée au quai.
function pistes(glb) {
  const liste=[]
  for(const piste of glb.animations[0]?.tracks||[]){
    const match=/^((?:Marche|Porte)_R(\d+)_(G|D))\.position$/.exec(piste.name)
    if(!match)continue
    const noeud=glb.scene.getObjectByName(match[1])
    if(!noeud)throw new Error('Accès sans porte')
    // Dans le fichier autonome les deux côtés s’ouvrent successivement.
    // La visite ne garde que le cycle du quai visible. Échantillonner le
    // temps local évite une perte de précision pour les portes de droite.
    const action=piste.times.length===301?piste.clone():piste
    if(action!==piste){
      const debut=match[3]==='G'?0:150
      action.times=piste.times.slice(0,151)
      action.values=piste.values.slice(debut*3,(debut+151)*3)
    }
    const courbe=action.createInterpolant(new Float32Array(3))
    liste.push({noeud,courbe,cote:match[3]==='G'?1:-1,numero:+match[2]})
  }
  return liste
}

export function coupon(glb) {
  const liste=new Map(),groupe=new T.Group()
  glb.scene.updateMatrixWorld(true)
  glb.scene.traverse(o=>{
    if(!o.isMesh)return
    const cle=o.geometry.uuid+o.material.uuid
    if(!liste.has(cle))liste.set(cle,{geo:o.geometry,m:o.material,matrices:[]})
    liste.get(cle).matrices.push(o.matrixWorld)
  })
  for(const {geo,m,matrices} of liste.values()){
    const inst=new T.InstancedMesh(geo,m,matrices.length)
    matrices.forEach((v,i)=>inst.setMatrixAt(i,v))
    inst.receiveShadow=true
    inst.castShadow=false
    groupe.add(inst)
  }
  return groupe
}
function moduleVoie(glb,rame) {
  const g=new T.Group(),n=6,debut=(rame.length-48*n)/2
  const section=coupon(glb)
  talus(section)
  for(let i=0;i<n;i++){
    const troncon=i?section.clone():section
    troncon.position.x=debut+48*i
    g.add(troncon)
  }
  return g
}
// La coque et son marquage peuvent couvrir des échantillons différents du
// même pixel MSAA. Avec gl_FragDepth, le décalage matériel de la peinture
// ne suffit plus. Compenser la pente sur un pixel, en mètres côté caméra.
// Le plafond évite de faire ressortir la peinture au travers d’un obstacle
// en vue rasante. Ne pas modifier le tampon lu pour les ombres de contact.
function marquages(rame){
  const vus=new Set()
  rame.traverse(({material:m})=>{
    if(!m?.isMeshStandardMaterial||!m.polygonOffset||m.depthWrite||vus.has(m))return
    vus.add(m)
    const cle=m.customProgramCacheKey()+'-marquage',avant=m.onBeforeCompile
    m.customProgramCacheKey=()=>cle
    m.onBeforeCompile=function(shader,gl){
      avant.call(this,shader,gl)
      shader.fragmentShader=shader.fragmentShader.replace('#include <logdepthbuf_fragment>',`
        #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
          float marge=min(.04,fwidth(vViewPosition.z))+.00003;
          gl_FragDepth=vIsPerspective==0. ? gl_FragCoord.z :
            log2(max(1.,vFragDepth-marge))*logDepthBufFC*.5;
        #endif
      `)
    }
  })
}

export class Volume {
  constructor(plateau,retour,ressource) {
    this.ressource=ressource
    this.plateau=plateau;this.retour=retour
    this.tactile=matchMedia('(pointer:coarse)').matches
    this.rendu=creerRendu(this.tactile)
    this.rendu.setClearColor(0,0)
    this.scene=new T.Scene()
    this.cache=new Map();this.accessoires=new Map()
    this.importation=Promise.resolve()
    this.enAttente=new Map()
    this.perdu=false
    this.horloge=0;this.ticket=0;this.actif=true;this.charge=false
    this.heures={'1':0,'-1':0}
    this.desirs={'1':0,'-1':0}
    this.pret=false
    const canvas=this.rendu.domElement
    this.canvas=canvas
    canvas.tabIndex=0
    canvas.setAttribute('aria-label','Vue 3D de la rame. Flèches pour tourner, plus ou moins pour zoomer.')
    plateau.replaceChildren(canvas)
    this.heure={value:0}
    this.lampes={value:1}
    this.objectif=new Objectif(this.rendu)
    this.lumiere=new Lumiere(this.scene,this.rendu,()=>this.demande())
    this.vue=new Cadre(canvas,()=>this.demande(),()=>retour('manuel'),()=>this.rame)
    this.formater()
    this.observateur=new ResizeObserver(()=>this.formater())
    this.observateur.observe(plateau)
    this.pointeurs()
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.perdu=true;this.pret=false
      this.annuler()
      this.objectif.liberer()
      if(this.actif)this.retour('indisponible')
    })
    canvas.addEventListener('webglcontextrestored',()=>{
      this.perdu=false
      this.scene.environment=null
      this.lumiere.ciels.clear()
      if(this.actif)this.reprendre?.()
    })
  }
  pointeurs() {
    const canvas=this.canvas
    let pression,dernier,clics=0
    // Une seule résolution par geste. Le tirage complet est recalculé au repos.
    const affiner=()=>{
      this.main=false;clearTimeout(this.repos);this.demande()
    }
    const deplacer=()=>{
      this.main=true;clearTimeout(this.repos);this.repos=setTimeout(affiner,188)
    }
    this.deplacer=deplacer
    const glisse=actif=>{
      document.body.classList.toggle('glisse',actif)
      if(actif)deplacer()
      else if(this.main)affiner()
    }
    canvas.addEventListener('wheel',deplacer,{passive:true})
    canvas.addEventListener('pointerdown',e=>{
      clics++
      pression={x:e.clientX,y:e.clientY,t:performance.now(),id:e.pointerId}
      if(clics>1)dernier=null
    })
    canvas.addEventListener('pointermove',e=>{
      if(!pression)return
      if(Math.hypot(e.clientX-pression.x,e.clientY-pression.y)>6) {
        dernier=null;pression.glisse=true;glisse(true)
      }
    })
    const lever=e=>{
      glisse(false)
      if(!pression)return
      const {x,y,t,glisse:bouge}=pression
      pression=null;clics=0
      if(bouge||e.type!=='pointerup'||performance.now()-t>360||e.button!==0)return
      if(dernier&&t-dernier.t<320&&Math.hypot(dernier.x-x,dernier.y-y)<20){
        const r=canvas.getBoundingClientRect()
        const selection=this.vue.viser(this.rame,(x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2)
        if(selection)this.retour('viser',selection)
        dernier=null
      }else dernier={x,y,t}
    }
    for(const nom of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(nom,lever)
    addEventListener('blur',()=>{pression=null;dernier=null;clics=0;glisse(false)})
  }
  formater() {
    const w=this.plateau.clientWidth,h=this.plateau.clientHeight
    if(!w||!h||this.largeur===w&&this.hauteur===h)return
    this.largeur=w;this.hauteur=h
    this.dpr=Math.min(Math.max(1.95,devicePixelRatio||1),2.6,Math.sqrt(5.3e6/(w*h)))
    this.rapide=Math.min(this.tactile?1.52:1.04,this.dpr,Math.sqrt(1.33e6/(w*h)))
    this.objectif.liberer()
    this.rendu.setDrawingBufferSize(w,h,this.dpr)
    this.vue.format(w,h)
    this.demande()
  }
  afficher(visible) {
    this.actif=visible
    if(visible){this.formater();this.demande();return}
    this.annuler()
    if(this.tactile&&this.largeur){
      this.objectif.liberer()
      this.rendu.setDrawingBufferSize(1,1,1)
      this.largeur=0
    }
  }
  annuler(){
    this.ticket++
    if(this.trame)cancelAnimationFrame(this.trame)
    this.trame=this.horloge=0
    this.requete?.abort()
    this.requete=new AbortController()
    this.enAttente.clear()
    if(this.charge){
      this.charge=false
      this.plateau.classList.remove('changement')
      this.retour('attente',false)
    }
  }
  charger(nom,avantLecture){
    const {signal}=this.requete
    // Une lecture déjà en décodage ne peut plus être annulée. La laisser
    // finir puis sauter toutes les sélections intermédiaires, même sur Mac.
    // Sur écran tactile, libérer aussi la scène courante avant le décodage.
    const libererAvant=this.tactile?avantLecture:undefined
    const lecture=this.importation.then(()=>importer(nom,signal,libererAvant,this.ressource?.(nom)))
    this.importation=lecture.then(()=>{},()=>{})
    return lecture
  }
  vider(){
    this.scene.onBeforeRender=T.Scene.prototype.onBeforeRender
    this.rendu.renderLists.dispose()
    this.dehors?.liberer();this.dehors=null
    liberer(this.ombre);this.ombre=null
    this.baies=null
    this.rame=this.feux=this.eclairage=this.contreporte=this.spec=null
    this.lumiere.sources=[];this.pistes=[]
    for(const obj of this.cache.values())libererModele(obj)
    this.cache.clear()
  }
  async installer(spec,espace,vues,options,cadrage,reprise=false) {
    this.options={...options}
    const id=spec.id+(espace?'-'+espace:'')
    this.annuler()
    const ticket=this.ticket
    this.reprendre=()=>this.installer(spec,espace,vues,this.options,cadrage,reprise)
    this.identifiant=null
    if(this.perdu){this.retour('indisponible');return}
    const prets=this.cache.has(id)
    this.charge=true;this.pret=false
    if(this.tactile&&!prets)this.objectif.liberer()
    this.plateau.classList.toggle('changement',!prets)
    this.retour('attente',true)
    const env=this.lumiere.environnement(!!options.soir).catch(()=>null)
    try{
      let objet=this.cache.get(id)
      if(!objet){
        const glb=await this.charger(id,()=>this.vider())
        if(ticket!==this.ticket){liberer(glb.scene);return}
        objet={g:glb.scene}
        try{
          objet.pistes=pistes(glb)
          objet.sources=preparer(glb.scene,!espace,spec)
          if(!espace){
            marquages(glb.scene)
            objet.feux=fanaux(glb.scene,spec)
            objet.eclairage=eclairement(glb.scene,spec)
            objet.contreporte=contreporte(glb.scene,spec,objet.pistes)
            objet.selection=regrouper(glb.scene)
          }else objet.dissocier=eclairageSalle(glb.scene,spec,espace,this.heure,()=>this.demande(),this.lampes)
        }catch(err){libererModele(objet);throw err}
      }
      this.cache.delete(id)
      this.cache.set(id,objet)
      this.baies?.liberer()
      this.baies=objet.dissocier?.baies
      this.rame?.removeFromParent()
      liberer(this.ombre)
      this.ombre=null
      this.rame=objet.g;this.spec=spec;this.espace=espace
      this.feux=objet.feux
      this.eclairage=objet.eclairage
      this.contreporte=objet.contreporte
      this.scene.onBeforeRender=objet.selection||T.Scene.prototype.onBeforeRender
      this.scene.add(this.rame)
      this.dehors?.liberer()
      this.dehors=espace&&!espace.startsWith('fauteuil')?paysage(this.scene,spec,espace,()=>this.demande()):null
      if(!espace){
        this.ombre=contact(spec)
        this.scene.add(this.ombre)
      }
      this.lumiere.sources=objet.sources
      this.pistes=objet.pistes
      this.formater()
      if(!reprise){
        this.heures={1:0,'-1':0};this.desirs={1:0,'-1':0}
        this.attendreCadre=false
        this.vue.topologie(spec,espace,vues)
        this.vue.aller(cadrage.point,cadrage.numero,cadrage.cote,0)
      }
      this.positionner()
      this.identifiant=id
      // Conserver au plus une vue précédente. Sur téléphone, libérer aussitôt.
      const limite=this.tactile?1:2
      while(this.cache.size>limite) {
        const [cle,obj]=this.cache.entries().next().value
        libererModele(obj);this.cache.delete(cle)
      }
      await Promise.all([env,this.regler(this.options)])
      if(ticket!==this.ticket)return
      // Rétablir la vue partagée avant le premier rendu, portes comprises.
      if(!reprise)cadrage.ajuster?.()
      this.charge=false
      if(!this.tracer()||this.rendu.getContext().isContextLost())throw new Error('Rendu indisponible')
      this.pret=true
      this.reprendre=()=>this.installer(spec,espace,vues,this.options,cadrage,true)
      this.plateau.classList.remove('changement')
      this.retour('pret',id)
      if(reprise)this.demande()
    }catch(err){
      if(ticket!==this.ticket)return
      this.charge=false;this.pret=false
      this.objectif.liberer()
      this.plateau.classList.remove('changement')
      this.retour('indisponible',err)
    }finally{
      if(ticket===this.ticket)this.retour('attente',false)
    }
  }
  async chargerAccessoire(cle,ticket) {
    try{
      const fichier=await this.charger(cle)
      if(ticket!==this.ticket||this.espace||!this.options[cle]){
        liberer(fichier.scene);return
      }
      const objet=moduleVoie(fichier,this.spec)
      if(cle==='voie')this.assise=assise(objet,this.spec)
      this.accessoires.set(cle,objet)
      this.scene.add(objet)
      return objet
    }catch(err){
      if(ticket===this.ticket&&this.options[cle])throw err
    }finally{
      if(ticket===this.ticket)this.enAttente.delete(cle)
    }
  }
  async regler(options) {
    this.options={...options}
    if(!this.identifiant||this.perdu||!this.actif)return
    const interieur=!!this.espace
    const ticket=this.ticket
    this.ombre?.avecVoie(options.voie)
    this.heure.value=options.soir?1:0
    this.lampes.value=options.feux===false?0:1
    const amb=this.lumiere.regler({...options,interieur,fauteuil:this.vue.fauteuil,
      bar:this.espace==='bar'?this.spec?.id:''})
    this.dehors?.heure(!!options.soir)
    this.feux?.regler(!!options.soir,!!options.feux)
    this.eclairage?.regler(!!options.soir,!!options.feux)
    const acces=['voie','catenaire'].map(async cle=>{
      let objet=this.accessoires.get(cle)
      if(!options[cle]||interieur){
        if(objet)objet.visible=false
        return
      }
      if(!objet) {
        if(!this.enAttente.has(cle))this.enAttente.set(cle,this.chargerAccessoire(cle,ticket))
        objet=await this.enAttente.get(cle)
        if(!objet||ticket!==this.ticket)return
      }
      if(cle==='voie')this.assise(this.spec)
      if(cle==='catenaire'){
        // Les supports restent du côté opposé au premier regard.
        objet.rotation.y=Math.PI
        objet.position.x=this.spec.length
      }
      const n=objet.children.length
      objet.children.forEach((piece,i)=>{piece.position.x=(this.spec.length-48*n)/2+48*i})
      objet.visible=!!this.options[cle]&&!this.espace
      this.demande()
    })
    this.rendu.shadowMap.needsUpdate=true
    this.demande()
    await Promise.all([amb,...acces])
    this.demande()
  }
  get coteActif() {
    if(this.heures[1])return 1
    if(this.heures[-1])return -1
    return this.desirs[1]?1:-1
  }
  positionner() {
    for(const {noeud,cote,courbe} of this.pistes||[]){
      noeud.position.fromArray(courbe.evaluate(this.heures[cote]))
    }
    this.contreporte?.actualiser()
    this.rendu.shadowMap.needsUpdate=true
    const c=this.coteActif
    this.retour('course',{t:this.heures[c],anime:[1,-1].some(n=>this.heures[n]!==this.desirs[n])})
  }
  // Le fichier GLB contient déjà les courbes des deux vantaux et des
  // marchepieds. La lecture manuelle et la lecture continue les partagent.
  caler(image,cote=this.vue.cote) {
    if(this.espace||!this.pistes?.length)return
    this.attendreCadre=false
    const t=borne(Math.round(image),0,60)/25
    for(const c of [-1,1])this.heures[c]=this.desirs[c]=c===cote?t:0
    this.positionner();this.demande()
  }
  ouvrir(ouvert,cote=this.vue.cote,attendre=false) {
    if(this.espace||!this.pistes?.length)return
    this.attendreCadre=attendre&&!reduit()&&!!this.vue.mouvement
    const valeur=ouvert?2.4:0
    for(const c of [-1,1]){
      this.desirs[c]=ouvert&&cote===c?valeur:0
      if(reduit())this.heures[c]=this.desirs[c]
    }
    this.positionner();this.demande()
  }
  mouvement(dt) {
    if(this.attendreCadre){
      if(this.vue.mouvement)return true
      this.attendreCadre=false
      dt=0
    }
    // Finir la fermeture, marchepieds compris. La trame suivante
    // relira la dernière commande quand les deux côtés seront au repos.
    const cote=this.coteActif
    const d=this.desirs[cote]-this.heures[cote]
    if(!d)return false
    this.heures[cote]+=Math.sign(d)*Math.min(dt,Math.abs(d))
    if(Math.abs(this.desirs[cote]-this.heures[cote])<1e-6)this.heures[cote]=this.desirs[cote]
    this.positionner()
    return true
  }
  demande() {
    if(!this.actif||this.trame||this.charge||this.perdu||!this.pret)return
    this.trame=requestAnimationFrame(t=>{
      if(!this.actif||this.charge||this.perdu||!this.pret){this.trame=0;return}
      const dt=this.horloge?borne((t-this.horloge)/1000,0,.135):0
      const marche=!!this.vue.marche
      const bouge=this.vue.actualiser(t)
      if(marche)this.retour('allee',!bouge)
      const portes=this.mouvement(dt)
      this.horloge=t;this.trame=0
      this.tracer(bouge||portes||this.main)
      if(bouge||portes)this.demande()
      else this.horloge=0
    })
  }
  tracer(mobile=false) {
    if(!this.rame||!this.actif||this.charge||this.perdu)return false
    const detail=this.vue.mouvement?.detail||this.vue.marche
    const resolution=detail?Math.min(this.dpr,Math.sqrt((this.tactile?1.01e6:2.16e6)/(this.largeur*this.hauteur))):
      mobile?this.rapide:this.dpr
    if(this.rendu.getPixelRatio()!==resolution)this.rendu.setPixelRatio(resolution)
    const {vue}=this
    this.lumiere.actualiser(vue.camera,vue.centre)
    document.body.classList.toggle('proche',!!vue.rapproche)
    document.body.classList.toggle('premier-plan',!vue.entier&&(vue.point==='nez'||vue.point==='raccord')&&!vue.libre)
    document.body.classList.toggle('en-raccord',!vue.entier&&vue.point==='raccord'&&!vue.libre)
    this.objectif.tracer(this)
    this.canvas.dataset.pose=vue.entier?'ensemble':vue.point
    this.canvas.dataset.mouvement=vue.mouvement||vue.marche?'oui':'non'
    this.canvas.dataset.porte=String(Math.max(...Object.values(this.heures)).toFixed(3))
    this.canvas.dataset.cote=String(vue.cote)
    return true
  }
  async photographier() {
    if(!this.actif||!this.pret||this.charge||!this.rame||this.perdu)throw new Error('Préparation en cours')
    const c=document.createElement('canvas'),renderer=this.rendu
    const haut=this.hauteur>this.largeur,capacite=renderer.capabilities.maxTextureSize
    const facteur=Math.min(this.tactile?2560:3840,capacite)/Math.max(this.largeur,this.hauteur)
    const w=c.width=Math.round(this.largeur*facteur),h=c.height=Math.round(this.hauteur*facteur)
    try{
      try{
        this.objectif.liberer()
        renderer.setDrawingBufferSize(w,h,1)
        this.lumiere.actualiser(this.vue.camera,this.vue.centre)
        this.objectif.tracer(this)
        const gl=renderer.getContext()
        if(gl.isContextLost()||gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)throw new Error('Capture impossible')
        const ctx=c.getContext('2d',{alpha:false})
        const fond=ctx.createLinearGradient(w*.35,0,w*.65,h)
        const soir=this.options.soir
        const tons=soir?['#131b27','#354151','#232f39']:['#f5f7f8','#dee5ea','#f0f3f5']
        tons.forEach((teinte,i)=>fond.addColorStop(i*.5,teinte))
        ctx.fillStyle=fond;ctx.fillRect(0,0,w,h)
        ctx.drawImage(this.canvas,0,0)
      }finally{
        this.objectif.liberer()
        // setPixelRatio seul redimensionnerait d'abord la photo au DPR de l'écran.
        renderer.setDrawingBufferSize(this.largeur,this.hauteur,this.dpr)
        this.demande()
      }
      return await new Promise((ok,non)=>c.toBlob(b=>b?ok({b,w,h,haut}):non(new Error('Capture impossible')),'image/jpeg',.978))
    }finally{c.width=c.height=0}
  }
}
