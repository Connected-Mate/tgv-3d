import * as T from 'three'
import {approche} from './approche.mjs'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'

const {clamp,lerp,degToRad,radToDeg}=T.MathUtils
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const circle=2*Math.PI
const reduit=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const ecart=(a,b)=>a+T.MathUtils.euclideanModulo(b-a+Math.PI,circle)-Math.PI
const fov=(angle,ratio,mini=22)=>clamp(radToDeg(2*Math.atan(angle/(2*ratio))),mini,76)
const lisse=t=>t*t*t*(10+t*(6*t-15))
const angles=(camera,t)=>{
  const v=camera.position.clone().sub(t)
  const d=v.length()||1
  return {x:t.x,y:t.y,z:t.z,a:Math.atan2(v.x,v.z),h:Math.asin(clamp(v.y/d,-1,1)),d,fov:camera.fov}
}

function oeilCarreLarge(rame,espace){
  const premiere=espace.endsWith('-1')
  if(rame.id==='m')return [-.71,1.368,premiere?-.33:-.192]
  if(rame.decks===1)return [-.94,1.46,premiere?-.21:-.16]
  return [-.87,1.425,premiere?-.31:-.158]
}

// Changement de flanc. Garder la même arche en mètres à tous les grossissements.
function arche(debut,{oeil,recul,hauteur,avance},u) {
  const s=Math.sin(Math.PI*u),c=Math.cos(Math.PI*u)
  // Près du nez, décaler le regard plutôt que d'avancer dans la caisse.
  const x=debut.x-(Math.abs(oeil.z)<2?avance*s:0),z=debut.z*c
  const dx=oeil.x-debut.x+avance*s
  const dy=oeil.y-debut.y+hauteur*s
  const dz=(oeil.z+recul*s)*c-z
  return {x,y:debut.y,z,d:Math.hypot(dx,dy,dz),a:Math.atan2(dx,dz),
    h:Math.atan2(dy,Math.hypot(dx,dz)),fov:debut.fov}
}

// Mesurer une seule fois la demi-arche, symétrique. Sur un détail, le
// changement d’échelle compte autant que le changement de direction.
// Le logarithme donne le même poids au rapprochement et à l’éloignement.
function cadence(debut,survol) {
  const n=96,longueur=[0]
  let p=debut
  for(let i=1;i<=n;i++){
    const q=arche(debut,survol,lisse(i/(2*n)))
    longueur[i]=longueur[i-1]+Math.hypot(ecart(p.a,q.a)-p.a,q.h-p.h,.4*Math.log(q.d/p.d))
    p=q
  }
  return t=>{
    if(t===0||t===1)return t
    // Accélération et freinage sur le premier et le dernier dixième.
    const x=Math.min(t,1-t)
    const cible=longueur[n]*((x<.1?5*x*x:x-.05)/.45)
    let i=1
    while(i<n&&longueur[i]<cible)i++
    const part=(cible-longueur[i-1])/(longueur[i]-longueur[i-1])
    const u=lisse((i-1+part)/(2*n))
    return t<.5?u:1-u
  }
}

export class Cadre {
  constructor(canvas,demande,main,modele=()=>null) {
    this.modele=modele
    this.origine=vec();this.visee=vec()
    this.demande=demande
    this.main=main
    this.ratio=1
    this.lentille=new T.PerspectiveCamera(29,1,.065,680)
    this.profil=new T.OrthographicCamera(-1,1,1,-1,.1,640)
    this.camera=this.lentille
    this.camera.position.set(-11,4.14,16)
    this.orbite=new OrbitControls(this.camera,canvas)
    const o=this.orbite
    o.enableDamping=false
    o.zoomToCursor=true
    o.zoomSpeed=.96
    o.rotateSpeed=.64
    o.screenSpacePanning=true
    o.addEventListener('change',()=>{
      if(this.geste){
        this.limiterApproche()
        this.memoriser()
      }
      this.demande()
    })
    o.addEventListener('end',()=>{this.geste=false})
    o.addEventListener('start',()=>{
      this.main()
      this.mouvement=null;this.libre=true
      this.geste=!this.espace&&!this.entier
      if(this.geste)this.memoriser()
    })
    canvas.addEventListener('wheel',e=>{
      if(!this.salle)return
      e.preventDefault();this.main()
      this.zoomer(Math.sign(e.deltaY)>0?.86:1.16)
    },{passive:false})
    this.pointeurs=new Map()
    const pince=()=>{const [a,b]=this.pointeurs.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0}
    canvas.addEventListener('pointermove',e=>{
      if(!this.salle||!this.pointeurs.has(e.pointerId))return
      const avant=pince()
      this.pointeurs.set(e.pointerId,{x:e.clientX,y:e.clientY})
      const apres=pince()
      if(avant>5&&apres>5)this.zoomer(apres/avant)
    })
    canvas.addEventListener('pointerdown',e=>this.pointeurs.set(e.pointerId,{x:e.clientX,y:e.clientY}))
    for(const nom of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(nom,e=>this.pointeurs.delete(e.pointerId))
  }
  // Angle et centre de visée dans le repère du modèle. La distance est
  // conservée en mètres, y compris si le lien est lu sur un autre écran.
  cadrageLibre(){
    const {x,y,z,a,h,d,fov}=angles(this.camera,this.centre)
    return [x,y,z,a,h,d,this.entier?this.camera.zoom:fov].map(v=>{
      // Les coordonnées au milieu de l’allée peuvent frôler zéro.
      // Ne pas produire de notation exponentielle dans une URL décimale.
      const court=Number(v.toFixed(7))
      return court&&Math.abs(court)<1e-6?v.toFixed(7):court
    }).join(',')
  }
  reprendre(texte){
    if(typeof texte!=='string'||texte.length>117||!/^-?\d+(?:\.\d+)?(?:,-?\d+(?:\.\d+)?){6}$/.test(texte))return false
    const [x,y,z,a,h,d,angle]=texte.split(',').map(Number)
    const interieur=!!this.espace
    const min=this.entier?1:7,max=this.entier?100:111
    if(angle<min||angle>max||Math.abs(a)>3.141593||Math.abs(h)>1.533||d<=0)return false
    if(x< -420||x>this.rame.length+420||Math.abs(y)>200||Math.abs(z)>360)return false
    if(interieur&&(Math.abs(x)>19||Math.abs(y)>12||Math.abs(z)>12))return false
    if(this.entier) {
      if(Math.abs(Math.sin(a))>.00001||Math.abs(h)>.00001||Math.abs(d-100)>.02)return false
      this.profil.zoom=angle
    }else if(d<this.orbite.minDistance-.00001||d>this.orbite.maxDistance+.00001)return false
    if(this.longueurAllee){
      const pied=this.departAllee.clone()
      pied.x+=clamp(x-pied.x,0,this.longueurAllee)
      if(pied.distanceTo(vec(x,y,z))>this.orbite.minDistance+1e-6)return false
    }else if(this.salle&&this.centre.distanceTo(vec(x,y,z))>.0031){
      // Au carré, un lien peut venir d'un autre format d'écran. L'œil
      // reste sur le segment portrait–paysage, la cible à 1,5 mm de l'œil.
      if(this.numero!==1||!this.espace.startsWith('salon')||!this.vues[1])return false
      const ligne=new T.Line3(vec(...this.vues[1].eye),vec(...oeilCarreLarge(this.rame,this.espace)))
      const cible=vec(x,y,z)
      if(ligne.closestPointToPoint(cible,true,vec()).distanceTo(cible)>this.orbite.minDistance+1e-6)return false
    }
    this.mouvement=null;this.libre=true
    this.marche=null
    this.placer(x,y,z,a,h,d,angle)
    this.recul=this.longueurAllee>0&&this.distanceAllee>=this.longueurAllee-.001
    return true
  }
  get centre(){return this.orbite.target}
  get entier(){return this.camera===this.profil}
  get cote(){return this.camera.position.z<0?-1:1}
  get rapproche(){
    return !this.entier&&(this.salle||this.libre||this.point!=='depart'&&this.camera.position.distanceTo(this.centre)<17||this.point==='porte'||this.point==='nez'||this.point==='raccord')
  }
  topologie(rame,espace,vues) {
    this.rame=rame
    this.espace=espace
    this.vues=vues
    this.fauteuil=espace.startsWith('fauteuil')
    this.salle=Boolean(espace)&&!this.fauteuil
    this.definir(false)
  }
  definir(entier) {
    this.geste=false
    const o=this.orbite
    this.camera=entier?this.profil:this.lentille
    o.object=this.camera
    o.enableRotate=!entier
    o.mouseButtons.LEFT=entier?T.MOUSE.PAN:T.MOUSE.ROTATE
    o.touches.ONE=entier?T.TOUCH.PAN:T.TOUCH.ROTATE
    o.enableZoom=!this.salle
    o.enablePan=!this.salle
    o.zoomToCursor=!this.espace
    o.rotateSpeed=this.salle?-.235:.45
    o.panSpeed=entier?.92:.82
    o.minDistance=this.salle?.0015:this.fauteuil?.22:.25
    o.maxDistance=this.salle?.0015:this.fauteuil?8:395
    o.minPolarAngle=.045
    o.maxPolarAngle=this.salle?Math.PI-.044:this.fauteuil?2.54:Math.PI*.57
    o.minZoom=1;o.maxZoom=100
    this.camera.near=this.espace?.012:entier?.1:.042
    this.camera.far=this.espace?195:940
    this.camera.updateProjectionMatrix()
  }
  format(w,h) {
    this.hauteurCadre=h
    this.ratio=w/Math.max(1,h)
    this.lentille.aspect=this.ratio
    this.lentille.updateProjectionMatrix()
    if(!this.rame)return
    if(this.entier) {
      this.echelleProfil()
    }else if(!this.libre) {
      this.aller(this.point,this.numero,this.cote,0)
    }
  }
  echelleProfil(){
    const a=this.profil
    const l=this.rame.length*1.098
    a.left=-l/2;a.right=l/2;a.top=l/this.ratio*.5;a.bottom=-a.top
    a.updateProjectionMatrix()
  }
  placer(x,y,z,a,h,d,angle) {
    this.geste=false
    this.centre.set(x,y,z)
    const c=this.camera
    c.position.set(x+Math.sin(a)*Math.cos(h)*d,y+Math.sin(h)*d,z+Math.cos(a)*Math.cos(h)*d)
    if(!this.entier) c.fov=angle
    c.updateProjectionMatrix()
    this.orbite.update();this.demande()
  }
  cadrage(point,numero,sens) {
    const r=this.rame,a=this.ratio
    const mobile=clamp((1.53-a)/.9,0,1)
    const arriere=numero===r.cars+1
    const signe=arriere?-1:1
    const bout=x=>arriere?r.length-x:x
    const bas=r.decks===1
    const ca=r.caisses[Math.max(0,numero-1)]
    const az=t=>sens<0?Math.PI-t:t
    const v=(x,y,z,angle,h,d,largeur,mini=22)=>({x,y,z:z*sens,a:az(angle),h,d,fov:fov(largeur,a,mini)})
    if(point==='ensemble')return v(r.length/2,2.1,0,0,0,100,1)
    if(point==='porte'&&ca?.porte) {
      // Sur les rames à deux niveaux, le vantail coulisse vers le bout
      // de caisse. En portrait garder sa course entière et l’afficheur.
      const versSalle=ca.porte<ca.center?1:-1
      const cible=ca.porte+versSalle*(bas?.38:lerp(.38,-.22,mobile))
      const largeur=lerp(1.46,r.id==='m'?.72:.65,mobile)
      const vue=v(cible,lerp(1.456,1.776,mobile),1.35,-.18,.047,6.35,largeur,36)
      // Une fois l’angle vertical plafonné, reculer pour préserver la largeur.
      const champ=2*a*Math.tan(degToRad(vue.fov/2))
      vue.d*=Math.max(1,largeur/champ)
      return vue
    }
    if(point==='voiture'&&ca)return v(ca.center,bas?1.77:2.08,0,-.146,.085,30,ca.length/30*1.22,17)
    if(point==='raccord')return v(bout(r.power+3.46),2.06,0,0,.03,24,lerp(.96,.54,mobile),20)
    if(point==='nez')return v(bout(2.72),1.563,0,-1.022*signe,.143,12.4,lerp(1.19,.73,mobile),24)
    if(point==='toit')return v(bout(r.power-5.3),3.7,0,-.625*signe,.415,14.4,1.08,24)
    if(point==='roues'){
      // Viser le milieu des deux boîtes du bogie moteur. La légère
      // obliquité agrandit la roue au premier plan.
      const pivot=r.id==='m'?14.866:r.id==='patrick'?19.02:19.1
      const angle=lerp(-.223,-.142,mobile)*signe
      const largeur=lerp(.944,.826,mobile)
      const vue=v(bout(pivot-.091),lerp(.49,.819,mobile),.86,angle,.081,7.04,largeur,26)
      const champ=2*a*Math.tan(degToRad(vue.fov/2))
      vue.d*=Math.max(1,largeur/champ)
      return vue
    }
    const m=r.id==='m'
    const d=lerp(m?22.18:26.41,m?12.4:14.11,mobile)
    const cible=lerp(m?8.21:10.15,m?4.8:5.63,mobile)
    const azimut=lerp(-1.026,-1.298,mobile)
    // En paysage sur téléphone, laisser le nez au-dessus des commandes du bas.
    const basEcran=clamp((315-(this.hauteurCadre??315))/146,0,1)*clamp((a-1.65)/.7,0,1)
    return v(bout(cible),lerp(bas?1.58:1.78,1.956,mobile)-.61*basEcran,0,azimut*signe,lerp(.063,.093,mobile),
      d*(1+.124*basEcran),lerp(.916,.64,mobile),21.22)
  }
  aller(point='depart',numero=0,sens=1,duree=775) {
    this.libre=false
    this.point=point;this.numero=numero
    this.marche=null;this.recul=false
    this.mouvement=null
    if(this.espace){
      this.definir(false)
      const vue={...(this.vues[numero]||this.vues[0])}
      if(!numero&&this.espace.startsWith('salon')){
        vue.target=[-.48,.742,vue.target[2]-.16]
        vue.fov=52;vue.portrait=73
      }
      if(numero===1&&this.espace.startsWith('salon')){
        // Le bord du carré reste lisible sur écran large, sans accorder
        // le tiers du cadre à l'arrière du premier appuie-tête.
        const m=this.rame.id==='m',un=this.rame.decks===1
        const large=clamp((this.ratio-1.11)/.95,0,1)
        const eye=oeilCarreLarge(this.rame,this.espace)
        const target=m?[.215,.913,.752]:[.246,.874,.901]
        vue.eye=vue.eye.map((a,i)=>lerp(a,eye[i],large))
        vue.target=vue.target.map((a,i)=>lerp(a,target[i],large))
        vue.fov=lerp(vue.fov,m?43.8:un?46:47,large)
      }
      if(numero===2&&this.espace.startsWith('salon')){
        const large=clamp((this.ratio-1.15)/1.07,0,1)
        const m=this.rame.id==='m',first=this.espace.endsWith('-1')
        // À hauteur d’œil le bord du plateau doit rester entier, même
        // dans une fenêtre panoramique. La plongée dépend du pas des sièges.
        vue.fov=lerp(vue.fov,first?55.5:57.5,large)
        const niveau=first?(m?.776:.661):(m?.732:.633)
        vue.target=[vue.target[0],lerp(vue.target[1],niveau,large),vue.target[2]]
      }
      if(!numero&&this.fauteuil)vue.fov=lerp(vue.fov,32,clamp((this.ratio-1)/.8,0,1))
      const e=vec(...vue.eye),t=vec(...vue.target)
      if(this.salle)t.sub(e).setLength(.0015).add(e)
      this.centre.copy(t)
      this.departAllee=this.longueurAllee?t.clone():null
      this.camera.position.copy(e)
      this.camera.fov=lerp(vue.fov,vue.portrait,clamp((1.55-this.ratio)/.99,0,1))
      this.camera.updateProjectionMatrix()
      this.orbite.update()
      this.demande(); return
    }
    const changement=this.entier!==(point==='ensemble')
    this.definir(point==='ensemble')
    this.profil.zoom=1
    this.echelleProfil()
    const fin=this.cadrage(point,numero,sens)
    if(!changement&&duree&&!this.entier&&!reduit())this.glisser(fin,duree)
    else this.appliquer(fin)
  }
  // Dans l’allée, on déplace l’œil ET la visée sur leur axe longitudinal.
  // Les extrémités restent en retrait des cloisons et des portes vitrées.
  get longueurAllee(){
    if(this.numero!==0||!this.espace?.startsWith('salon-'))return 0
    return this.rame.id==='m'?7.4:10.4
  }
  get distanceAllee(){
    return this.longueurAllee?clamp(this.centre.x-this.departAllee.x,0,this.longueurAllee):0
  }
  placerAllee(metres){
    if(!this.longueurAllee||!Number.isFinite(metres))return
    const x=this.departAllee.x+clamp(metres,0,this.longueurAllee)
    this.camera.position.x+=x-this.centre.x
    this.centre.x=x
    this.camera.updateMatrixWorld()
    this.libre=true
    this.mouvement=null
  }
  marcher(){
    if(!this.longueurAllee||this.marche)return
    const debut=this.distanceAllee
    const vers=this.recul?0:this.longueurAllee
    const trajet=Math.abs(vers-debut)
    if(trajet<.001)return
    const rampe=Math.min(.48,trajet/1.05)
    this.marche={debut,vers,rampe,duree:trajet/1.05+rampe,temps:0,date:null}
    this.mouvement=null
    this.demande()
  }
  avancer(t){
    const p=this.marche
    // Intégrale d’une vitesse qui démarre et s’arrête progressivement.
    // Une image lente ne doit pas faire bondir le visiteur à la rangée suivante.
    if(p.date!==null)p.temps=Math.min(p.duree,p.temps+clamp((t-p.date)/1000,0,.08))
    p.date=t
    const s=Math.min(p.temps,p.duree-p.temps),a=p.rampe
    const part=s<a?s*s*s*(1-.5*s/a)/(a*a):s-.5*a
    const u=part/(p.duree-a)
    this.placerAllee(lerp(p.debut,p.vers,p.temps<p.duree/2?u:1-u))
    if(p.temps<p.duree)return true
    this.marche=null
    this.recul=!this.recul
    return false
  }
  // Un panoramique depuis un point fixe dans la salle. Les deux positions
  // ne sont jamais interpolées à travers les dossiers ou les parois du train.
  detail(duree){
    if(!this.espace||reduit()||duree<=0)return
    const debut=angles(this.camera,this.centre)
    const sens=this.numero%2===0?1:-1
    const champ=Math.min(1,this.ratio)*degToRad(debut.fov)
    const fin={...debut,a:debut.a+sens*(this.fauteuil?.103:champ*.037),
      fov:Math.max(7,debut.fov*.946)}
    this.libre=true
    this.mouvement={debut,fin,arc:0,detail:true,rythme:t=>t*t*(3-2*t),date:performance.now(),duree}
    this.demande()
  }
  figerDetail(){
    if(!this.mouvement?.detail)return
    this.mouvement=null
    this.demande()
  }
  appliquer(q){this.placer(q.x,q.y,q.z,q.a,q.h,q.d,q.fov)}
  glisser(fin,duree=700,survol=null){
    const debut=angles(this.camera,this.centre)
    fin.a=ecart(debut.a,fin.a)
    const trajet=Math.abs(fin.x-debut.x)
    const arc=Math.min(64,trajet*.32)
    if(reduit()||duree<=0){this.mouvement=null;this.appliquer(fin);return}
    const rythme=survol?cadence(debut,survol):lisse
    this.mouvement={debut,fin,arc,survol,rythme,date:performance.now(),duree:survol?duree:Math.min(1710,duree+trajet*4)}
    this.demande()
  }
  actualiser(t) {
    if(this.marche)return this.avancer(t)
    if(!this.mouvement)return false
    const {debut,fin,arc,survol,rythme,date,duree}=this.mouvement
    const u=rythme(clamp((t-date)/duree,0,1))
    let q
    if(survol&&u>0&&u<1)q=arche(debut,survol,u)
    else{
      q={}
      for(const k of Object.keys(fin))q[k]=lerp(debut[k],fin[k],u)
      q.d+=Math.sin(u*Math.PI)*arc
    }
    this.appliquer(q)
    if(u>=1)this.mouvement=null
    return u<1
  }
  memoriser(){
    this.origine.copy(this.camera.position)
    this.visee.copy(this.centre)
  }
  limiterApproche(){
    const c=this.camera
    // Seule la réduction du rayon d’orbite déclenche le contrôle.
    // Le glissement à deux doigts peut aussi avoir déplacé la cible.
    if(c.position.distanceTo(this.centre)>=this.origine.distanceTo(this.visee)-1e-8)return
    // Envelopper les quatre coins du plan proche avec 25 mm de marge.
    const dy=Math.tan(degToRad(c.fov/2))
    const marge=c.near*Math.hypot(1,dy,dy*c.aspect)+.025
    const part=approche(this.modele(),this.origine,c.position,marge)
    if(part>=1)return
    c.position.lerp(this.origine,1-part)
    this.centre.lerp(this.visee,1-part)
    c.updateMatrixWorld()
  }
  zoomer(coef){
    this.mouvement=null;this.libre=true
    const c=this.camera
    if(this.entier)c.zoom=clamp(c.zoom*coef,1,100)
    else if(this.salle)c.fov=clamp(c.fov/coef,23,106)
    else{
      this.memoriser()
      const a=c.position.clone().sub(this.centre)
      c.position.copy(this.centre).add(a.setLength(clamp(a.length()/coef,this.orbite.minDistance,this.orbite.maxDistance)))
      if(!this.espace)this.limiterApproche()
    }
    c.updateProjectionMatrix();this.orbite.update();this.demande()
  }
  inverser() {
    this.libre=true
    if(this.entier){this.camera.position.z*=-1;this.centre.z=0;this.orbite.update();return}
    const q=angles(this.camera,this.centre)
    q.z*=-1;q.a=Math.PI-q.a
    const oeil=this.camera.position.clone(),dx=oeil.x-q.x
    // L’orbite ordinaire s'écarte encore du nez si la caméra est déjà
    // au-delà de la motrice, tournée vers elle.
    if(this.espace||(oeil.x<-.5&&dx<-.001)||(oeil.x>this.rame.length+.5&&dx>.001)){
      this.glisser(q,950)
      return
    }
    // À 80 % de la montée, la caméra dépasse 7 m. Jusque-là, le
    // déport latéral garde au moins 2 m de l'axe depuis un flanc dégagé.
    const hauteur=Math.max(0,7-oeil.y)/.8
    const rayon=Math.max(5,Math.abs(oeil.z))
    const recul=this.cote*rayon-oeil.z
    // Garder une composante longitudinale pour ne pas retourner l’image
    // au zénith, y compris au départ d’une vue exactement de profil.
    const avance=(dx<0?-1:1)*Math.max(0,rayon-Math.abs(dx))
    this.glisser(q,1800,{oeil,recul,hauteur,avance})
  }
  fleche(x,y) {
    this.libre=true
    if(this.entier){
      const k=this.rame.length*.066/this.camera.zoom
      const mx=clamp(this.centre.x+x*k*this.cote,0,this.rame.length)-this.centre.x
      this.centre.x+=mx;this.camera.position.x+=mx
      this.centre.y+=y*k*.22;this.camera.position.y+=y*k*.22;this.orbite.update()
      return
    }
    const q=angles(this.camera,this.centre)
    q.a+=x*.13;q.h=clamp(q.h+y*.083,this.salle?-1.35:-.166,1.35)
    this.glisser(q,155)
  }
  viser(groupe,px,py) {
    if(!groupe||this.salle)return
    const rayon=new T.Raycaster()
    rayon.setFromCamera(new T.Vector2(px,py),this.camera)
    const choc=rayon.intersectObject(groupe,true)[0]
    if(!choc)return
    this.libre=true
    const {x,y,z}=choc.point
    const q=angles(this.camera,this.centre)
    const entier=this.entier
    this.definir(false)
    q.x=x;q.y=y;q.z=z
    q.d=entier?12:clamp(q.d*.32,this.fauteuil?.35:1.1,this.fauteuil?2:7)
    if(entier){
      q.fov=fov(.81,this.ratio)
      this.appliquer(q)
    }else this.glisser(q,696)
    if(!this.espace){
      // La visée sort du mode orthographique. Répercuter la caisse
      // touchée dans le plan, dans le libellé et dans le lien de partage.
      const r=this.rame,limite=r.length-r.power
      const caisse=x>=r.power&&x<limite&&r.caisses.find(c=>x<c.x+c.length)
      this.numero=caisse?caisse.n:x<r.power?0:r.cars+1
      this.point=caisse?'voiture':'depart'
      return {point:this.point,numero:this.numero}
    }
  }
}
