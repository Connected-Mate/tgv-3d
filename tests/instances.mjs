// Une pièce de la rame doit être dessinée de la même façon à la dernière
// image animée et à la première image fixe, avec ou sans remise à jour des ombres.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

const dossier=new URL('../vitrine/',import.meta.url)
registerHooks({resolve(id,ctx,suite){
  return suite(id==='three'?new URL('three/three.module.min.js',dossier).href:id,ctx)
}})
const T=await import('three')
const {regrouper}=await import(new URL('instances.mjs',dossier).href)

const scene=new T.Scene(),rame=new T.Group(),source=new T.DirectionalLight()
scene.add(rame,source,source.target)
source.position.set(0,0,9)
source.castShadow=true
Object.assign(source.shadow.camera,{left:-6,right:6,bottom:-2,top:2,near:.1,far:12})
source.shadow.camera.updateProjectionMatrix()
const face=new T.OrthographicCamera(-1,1,1,-1,.1,18)
face.position.z=8
const geo=new T.BoxGeometry(.4,.4,.4)
const mat=new T.MeshStandardMaterial()
function piece(x,parent=rame,ombre=true){
  const objet=new T.Mesh(geo,mat)
  objet.castShadow=ombre
  objet.position.x=x
  parent.add(objet)
  return objet
}
const fixes=[0,-3,3,20].map(x=>piece(x))
const seul=piece(.6,rame,false)
const vantail=new T.Group()
vantail.name='Porte_R01_G'
rame.add(vantail)
const vis=piece(.2,vantail)
scene.updateMatrixWorld(true)
const selection=regrouper(rame)
const lots=rame.children.filter(o=>o.isInstancedMesh)
assert.equal(lots.length,2)
assert.ok(lots.every(lot=>lot.castShadow&&!lot.frustumCulled))
let dernier=null
const calcul={shadowMap:{enabled:true,autoUpdate:false,needsUpdate:false}}
function image(x,ombre,attendus){
  face.position.x=x
  face.updateMatrixWorld(true)
  calcul.shadowMap.needsUpdate=ombre
  selection(calcul,scene,face)
  const visibles=lots.filter(o=>o.visible)
  assert.equal(visibles.length,Number(attendus.length>0))
  const [lot]=visibles
  if(!lot){dernier=null;return}
  assert.notEqual(lot,dernier)
  dernier=lot
  assert.equal(lot.count,attendus.length)
  const valeurs=Array.from({length:lot.count},(_,i)=>{
    const m=new T.Matrix4()
    lot.getMatrixAt(i,m)
    return m.elements[12]
  })
  assert.deepEqual(valeurs,attendus)
  assert.ok(fixes.every(o=>!o.visible))
  assert.equal(seul.visible,x===0)
  assert.equal(vis.visible,true)
}
image(0,true,[0,-3,3])
image(0,false,[0])
image(3,false,[3])
image(-3,false,[-3])
image(20,true,[0,-3,3,20])
image(20,false,[20])
image(10,false,[])
image(0,false,[0])
image(0,true,[0,-3,3])
// Le double-clic doit identifier la pièce d'origine une seule fois.
const ray=new T.Raycaster(new T.Vector3(-3,0,8),new T.Vector3(0,0,-1))
assert.deepEqual([...new Set(ray.intersectObject(rame,true).map(f=>f.object))],[fixes[1]])
geo.dispose()
mat.dispose()
console.log('Regroupement stable dans les deux champs, vantail et sélection conservés.')
