// Contrôle des approches sur les surfaces du modèle, avec OrbitControls.
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
const base=new URL('../vitrine/',import.meta.url)
const dossier=new URL('three/',base)
registerHooks({resolve(id,context,next) {
  if(id==='three')return {url:new URL('three.module.min.js',dossier).href,shortCircuit:true}
  if(id.startsWith('three/addons/'))return {url:new URL(id.slice(13),dossier).href,shortCircuit:true}
  return next(id,context)
}})
globalThis.matchMedia=()=>({matches:false})
const {Cadre}=await import(new URL('cadre.mjs',base))
const rames=Object.values(JSON.parse(readFileSync(new URL('collection.json',base))))
const T=await import('three')
class Canvas extends EventTarget{
  style={}
  clientWidth=1440
  clientHeight=630
  getRootNode(){return this}
  getBoundingClientRect(){return {width:this.clientWidth,height:this.clientHeight,left:0,top:0}}
  setPointerCapture(){}
  releasePointerCapture(){}
  action(type,options){this.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),options))}
  molette(deltaY,x=.5,y=.5){this.action('wheel',{deltaY,deltaMode:0,clientX:this.clientWidth*x,clientY:this.clientHeight*y})}
  doigt(type,id,x,y){this.action('pointer'+type,{pointerType:'touch',pointerId:id,clientX:x,pageX:x,clientY:y,pageY:y})}
}
// Construire les géométries dans le repère du GLB, sans rendu ni images.
function ouvrir(id){
  const buf=readFileSync(new URL('../glb/'+id+'.glb',base))
  const l=buf.readUInt32LE(12),doc=JSON.parse(buf.toString('utf8',20,20+l))
  function attr(i){
    const a=doc.accessors[i],b=doc.bufferViews[a.bufferView]
    const n={VEC3:3,SCALAR:1}[a.type],Type={5126:Float32Array,5123:Uint16Array,5125:Uint32Array,5121:Uint8Array}[a.componentType]
    assert.ok(!b.byteStride||b.byteStride===n*Type.BYTES_PER_ELEMENT)
    return new T.BufferAttribute(new Type(buf.buffer,buf.byteOffset+28+l+(b.byteOffset??0)+(a.byteOffset??0),a.count*n),n)
  }
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  const meshes=doc.meshes.map(m=>m.primitives.map(p=>{
    const g=new T.BufferGeometry()
    g.setAttribute('position',attr(p.attributes.POSITION))
    if(p.indices!==undefined)g.setIndex(attr(p.indices))
    g.computeBoundingBox();g.computeBoundingSphere()
    return g
  }))
  function noeud(i){
    const n=doc.nodes[i],o=new T.Group()
    if(n.matrix)o.applyMatrix4(new T.Matrix4().fromArray(n.matrix))
    if(n.rotation)o.quaternion.fromArray(n.rotation)
    if(n.scale)o.scale.fromArray(n.scale)
    if(n.translation)o.position.fromArray(n.translation)
    if(n.mesh!==undefined)for(const g of meshes[n.mesh])o.add(new T.Mesh(g,mat))
    for(const j of n.children||[])o.add(noeud(j))
    return o
  }
  const root=new T.Group()
  for(const i of doc.scenes[doc.scene??0].nodes)root.add(noeud(i))
  root.updateMatrixWorld(true)
  return root
}
const canvas=new Canvas()
let modele
const vue=new Cadre(canvas,()=>{},()=>{},()=>modele)
const approches=[]
function mesure(fn){
  const t=performance.now()
  fn()
  approches.push(performance.now()-t)
}
const modes=['depart','nez','roues','raccord','porte','voiture','toit']
let tests=0
for(const rame of rames){
  modele=ouvrir(rame.id)
  vue.topologie(rame,'',[])
  for(const [w,h] of [[1440,630],[390,621]])for(const sens of [1,-1]){
    canvas.clientWidth=w;canvas.clientHeight=h
    vue.format(w,h)
    for(const point of modes){
      const numero=['porte','voiture'].includes(point)?1:sens>0?0:rame.cars+1
      const init=()=>{vue.aller(point,numero,sens,0);vue.camera.updateMatrixWorld()}
      init()
      const debut=vue.camera.position.clone(),centre=vue.centre.clone()
      const rayon=new T.Raycaster(debut,centre.clone().sub(debut).normalize())
      const choc=rayon.intersectObject(modele,true)[0]
      const max=choc?.distance??Infinity
      const marge=vue.camera.near*Math.hypot(1,Math.tan(vue.camera.fov*Math.PI/360)*Math.hypot(1,w/h))+.025
      let limite
      for(const entree of ['bouton','molette','bond']){
        init()
        if(entree==='bouton')for(let i=0;i<35;i++)mesure(()=>vue.zoomer(1.32))
        if(entree==='molette')for(let i=0;i<42;i++)mesure(()=>canvas.molette(-350))
        if(entree==='bond')mesure(()=>vue.zoomer(1e4))
        const dist=debut.distanceTo(vue.camera.position)
        assert.ok(dist<max-marge+.00002,JSON.stringify({id:rame.id,point,entree,max,dist,marge}))
        if(limite!==undefined)assert.ok(Math.abs(dist-limite)<.003,JSON.stringify({point,entree,dist,limite}))
        limite=dist
        const lien=vue.cadrageLibre(),position=vue.camera.position.clone()
        init()
        assert.ok(vue.reprendre(lien))
        assert.ok(vue.camera.position.distanceTo(position)<.00001)
        vue.zoomer(.8)
        assert.ok(vue.camera.position.distanceTo(debut)<dist)
        tests++
      }
      // Pincement réel des contrôles OrbitControls, y compris le déplacement
      // de la cible entre deux mises à jour successives des doigts.
      init()
      const doigt=(type,i,d)=>canvas.doigt(type,i,w/2+(i===1?-d:d),h/2)
      doigt('down',1,5);doigt('down',2,5)
      for(let d=8;d<182;d+=3){
        doigt('move',1,d)
        doigt('move',2,d)
      }
      doigt('up',2,181);doigt('up',1,181)
      const final=vue.camera.position.clone()
      const trajet=final.clone().sub(debut)
      const collision=new T.Raycaster(debut,trajet.clone().normalize()).intersectObject(modele,true)[0]
      assert.ok(trajet.length()>1)
      if(collision)assert.ok(trajet.length()<collision.distance-marge+.00002,JSON.stringify({id:rame.id,point,trajet:trajet.length(),distance:collision.distance,marge}))
      tests++
    }
  }
  console.log(rame.id, tests)
}
approches.sort((a,b)=>a-b)
console.log(approches.length,'approches, médiane, p95, p99, max (ms)',[.5,.95,.99,1].map(q=>approches[Math.floor(q*(approches.length-1))].toFixed(3)))
// Obstacle mince, porte mobile et zoom à deux doigts.
const panneau=new T.Mesh(new T.BoxGeometry(15,8,.01),new T.MeshStandardMaterial())
modele=new T.Group().add(panneau)
panneau.visible=false
panneau.position.z=1.5
modele.updateMatrixWorld(true)
vue.topologie(rames[0],'',[])
vue.format(390,621)
const essai=()=>{
  vue.placer(0,0,0,0,0,8,50)
  vue.camera.updateMatrixWorld()
}
const proche=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' != '+b)
const marge=vue.camera.near*Math.hypot(1,Math.tan(50*Math.PI/360)*Math.hypot(1,390/621))+.025
essai()
for(let i=0;i<42;i++)canvas.molette(-380,.75,.55)
proche(vue.camera.position.z,1.505+marge)
assert.ok(vue.camera.position.x>.2)
essai()
canvas.doigt('down',1,185,300)
canvas.doigt('down',2,205,300)
for(let d=15;d<=180;d+=5){
  canvas.doigt('move',1,195-d,300)
  canvas.doigt('move',2,195+d,300)
}
canvas.doigt('up',2,375,300);canvas.doigt('up',1,15,300)
proche(vue.camera.position.z,1.505+marge)
const cible=vue.centre.clone()
const avantRotation=vue.camera.position.clone()
canvas.doigt('down',1,200,300)
canvas.doigt('move',1,220,310)
canvas.doigt('up',1,220,310)
assert.ok(vue.camera.position.distanceTo(avantRotation)>.01)
assert.ok(vue.centre.distanceTo(cible)<.00001)
panneau.position.z=3.5
modele.updateMatrixWorld(true)
essai()
vue.zoomer(100)
proche(vue.camera.position.z,3.505+marge)
essai()
vue.aller('ensemble',0,1,0)
vue.zoomer(8)
proche(vue.camera.zoom,8)
vue.topologie(rames[0],'poste',[{eye:[0,1,0],target:[1,1,0],fov:48,portrait:70}])
vue.aller('depart',0,1,0)
const interieur=vue.camera.position.clone(),fov=vue.camera.fov
vue.zoomer(1.25)
proche(vue.camera.fov,fov/1.25)
proche(vue.camera.position.distanceTo(interieur),0)
console.log('Molette hors centre, pincement, rotation, porte mobile, profil et cabine OK')
