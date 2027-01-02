// node --test tests/paysage.test.mjs
// Le moteur et les modèles sont ceux de la vitrine. Aucun accès réseau requis.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import test from 'node:test'
const racine=new URL('../vitrine/',import.meta.url)
const dehors=new URL('dehors/',racine)
const three=new URL('three/three.module.min.js',racine)
const T=await import(three)
const lien=registerHooks({
  resolve(id,ctx,suite){
    if(id==='three')return {url:three.href,shortCircuit:true}
    if(id.startsWith('three/addons/'))return {url:new URL(id.replace('three/addons/','three/'),racine).href,shortCircuit:true}
    return suite(id,ctx)
  }
})
const {paysage}=await import(new URL('paysage.mjs',dehors))
const {HDRLoader}=await import(new URL('three/loaders/HDRLoader.js',racine))
const {talus,refletDuBallast}=await import(new URL('studio/terrain/accotements.mjs',racine))
const {GLTFLoader}=await import(new URL('three/loaders/GLTFLoader.js',racine))
const {futaie,clairiere}=await import(new URL('studio/terrain/lisiere.mjs',racine))
lien.deregister()

test('Dans les Alpes, le ballast atténue le vert du pré sans modifier la luminance ni le ciel',()=>{
  const image=readFileSync(new URL('studio/panoramas/alpes.hdr',racine))
  const hdr=new HDRLoader().setDataType(T.FloatType).parse(image.buffer.slice(image.byteOffset,image.byteOffset+image.byteLength))
  const {data:d,width,height}=hdr,avant=d.slice()
  const lumiere=(t,i)=>.2126*t[i]+.7152*t[i+1]+.0722*t[i+2]
  const vert=(t,i)=>Math.max(0,t[i+1]-t[i+2])
  let a=0,b=0,derive=0
  refletDuBallast(hdr)
  const haut=4*width*Math.floor(height*.45)
  assert.deepEqual(d.subarray(0,haut),avant.subarray(0,haut))
  for(let i=haut;i<d.length;i+=4){
    const l=lumiere(avant,i)
    derive=Math.max(derive,Math.abs(lumiere(d,i)-l)/Math.max(l,1e-5))
    if(i>=d.length/2){a+=vert(avant,i);b+=vert(d,i)}
    assert.equal(d[i+3],avant[i+3])
  }
  assert.ok(a>0 && b<a*.12,'Un reflet de prairie teinte encore les caisses')
  assert.ok(derive<.0001,'La correction du reflet modifie la luminance')
})

function mesurer(spec,espace){
  const scene=new T.Scene()
  const attentes=[],supports=new Set(),libres=new Set()
  const ancien=T.TextureLoader.prototype.load
  let demandes=0
  T.TextureLoader.prototype.load=(url,pret)=>{
    const image=new T.Texture()
    supports.add(image)
    const fichier=readFileSync(new URL(url))
    assert.equal(fichier.toString('ascii',8,12),'WEBP')
    attentes.push(()=>{image.image={};pret(image)})
    return image
  }
  try{
    const p=paysage(scene,spec,espace,()=>demandes++)
    const ligne=scene.getObjectByName('Pleine ligne')
    const sol=-ligne.position.y
    p.heure(false)
    p.heure(true)
    const uniforms=ligne.children[0].material.uniforms
    assert.equal(uniforms.soir.value,1)
    for(const {geometry,material} of ligne.children){
      supports.add(geometry)
      supports.add(material)
      const g=geometry.attributes.position
      for(const a of Object.values(geometry.attributes))assert.equal(a.count,g.count)
      assert.ok(g.array.every(Number.isFinite))
      if(geometry.index)assert.ok(geometry.index.array.every(i=>i<g.count))
    }
    const fil=ligne.getObjectByName('FIL').geometry.attributes.position
    let hauteur=Infinity
    for(let i=0;i<fil.count;i++){
      if(Math.abs(fil.getX(i))<14&&Math.abs(fil.getZ(i))<1.6)
        hauteur=Math.min(hauteur,fil.getY(i)-sol)
    }
    for(const f of attentes)f()
    for(const u of Object.values(uniforms))if(u.value?.isTexture)supports.add(u.value)
    for(const o of supports)o.addEventListener('dispose',()=>libres.add(o))
    const compte=demandes
    assert.ok(ligne.children.every(o=>o.visible))
    assert.equal(uniforms.pret.value,1)
    assert.equal(uniforms.herbagePret.value,1)
    p.liberer()
    p.liberer()
    for(const f of attentes)f()
    assert.equal(demandes,compte,'Aucun réveil après libération')
    assert.equal(scene.children.length,0)
    assert.equal(libres.size,supports.size)
    return {sol,hauteur}
  }finally{T.TextureLoader.prototype.load=ancien}
}

test('la caténaire passe au-dessus de la mezzanine du Bistro M',()=>{
  const m={id:'m',decks:2}
  const bistro=mesurer(m,'bar')
  assert.equal(bistro.sol,mesurer(m,'salon-bas-1').sol)
  assert.ok(Number.isFinite(bistro.hauteur)&&bistro.hauteur>4.5)
  assert.equal(mesurer(m,'salon-2').sol,2.43)
})
test('la ligne reste alignée pour les salles, les voitures-bar et les cabines',()=>{
  const duplex={id:'duplex',decks:2},atlantique={id:'atlantique',decks:1}
  assert.equal(mesurer(duplex,'bar').sol,2.43)
  assert.equal(mesurer(atlantique,'salon-2').sol,1.23)
  assert.equal(mesurer(duplex,'poste').sol,1.55)
})

test('les fougères du studio gardent les deux frondes ajourées sur chaque berge',()=>{
  for(const type of ['foret','campagne']){
    const rives=new Set()
    for(const plante of talus(type).children){
      if(plante.name!=='Herbes basses')continue
      const {uv,position}=plante.geometry.attributes
      const cases=new Set()
      // L'herbier est lu de haut en bas, les coordonnées UV de bas en haut.
      for(let i=0;i<uv.count;i++){
        const k=Math.floor(uv.getX(i)*4)+4*Math.floor((1-uv.getY(i))*4)
        cases.add(k)
        if(k>=14)rives.add(Math.sign(position.getZ(i))*k)
      }
      for(const k of cases)assert.ok(k<10 || k===14 || k===15,`Feuillage opaque dans la case ${k}`)
    }
    assert.deepEqual(rives,new Set(type==='foret'?[-15,-14,14,15]:[]))
  }
})

test('le bois accompagne la rame jusqu’à la motrice de queue, sans empiéter sur la voie',async t=>{
  const b=readFileSync(new URL('studio/terrain/feuillu.glb',racine))
  const loader=new GLTFLoader()
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:8,height:8,close(){}})
  let source
  try{
    source=(await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
  }finally{
    delete globalThis.createImageBitmap
    delete globalThis.self
  }
  source.updateMatrixWorld(true)
  const bois=futaie(source),plants=clairiere()
  assert.deepEqual(plants,clairiere())
  assert.equal(bois.children.length,6)
  const origine=new Set()
  source.traverse(o=>{if(o.isMesh)origine.add(o.material)})
  const m=new T.Matrix4(),v=new T.Vector3(),limites=new T.Box3()
  let triangles=0,proche=Infinity
  for(const inst of bois.children){
    assert.ok(origine.has(inst.material))
    const {index,attributes:{position}}=inst.geometry
    assert.ok(inst.isInstancedMesh)
    triangles+=index.count*inst.count/3
    const sommets=new Set(index.array)
    for(let i=0;i<inst.count;i++){
      inst.getMatrixAt(i,m)
      for(const j of sommets){
        v.fromBufferAttribute(position,j).applyMatrix4(m)
        limites.expandByPoint(v)
        proche=Math.min(proche,Math.abs(v.z))
      }
    }
  }
  t.diagnostic(`${plants.length} arbres · ${triangles} triangles · végétation à ${proche.toFixed(3)} m au moins de l’axe`)
  assert.ok(limites.min.x>34 && limites.max.x>217)
  assert.ok(limites.min.z< -9 && limites.max.z>9)
  assert.ok(proche>3.7)
  assert.ok(triangles<360000)
})
