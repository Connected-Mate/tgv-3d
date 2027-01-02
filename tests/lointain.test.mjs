// node --test tests/lointain.test.mjs
// Décoder les mêmes GLB que le studio. Seules les images ne sont pas rasterisées.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import test from 'node:test'
import * as T from '../vitrine/three/three.module.min.js'
import {MeshoptDecoder} from '../vitrine/three/libs/meshopt_decoder.module.js'
import {anciennes,rameHistorique} from '../vitrine/studio/chronologie.mjs'

const base=new URL('../vitrine/',import.meta.url)
const lien=registerHooks({
  resolve(id,contexte,suite){
    if(id==='three')return {url:new URL('three/three.module.min.js',base).href,shortCircuit:true}
    if(id.startsWith('three/addons/'))return {url:new URL(id.replace('three/addons/','three/'),base).href,shortCircuit:true}
    return suite(id,contexte)
  }
})
const {GLTFLoader}=await import('../vitrine/three/loaders/GLTFLoader.js')
const {calerEssieux}=await import('../vitrine/studio/lointain.mjs')
const {preparer}=await import('../vitrine/matiere.mjs')
const {essieux}=await import('../vitrine/assise.mjs')
lien.deregister()

const catalogue=JSON.parse(readFileSync(new URL('collection.json',base)))
async function charger(id){
  const b=readFileSync(new URL('studio/modeles/'+id+'.glb',base))
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:8,height:8,close(){}})
  try{
    const {scene}=await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')
    const fiche=catalogue[id]??rameHistorique(id,catalogue)
    preparer(scene,true,fiche)
    assert.equal(calerEssieux(scene,fiche),scene)
    const n=scene.children.length
    assert.equal(calerEssieux(scene,fiche),scene)
    assert.equal(scene.children.length,n)
    scene.updateMatrixWorld(true)
    return {scene,fiche}
  }finally{
    delete globalThis.createImageBitmap
    delete globalThis.self
  }
}

// Le GLB de studio est soudé en coordonnées rame. Vérifier la table à
// l'aplomb du rail et le boudin, côté intérieur, jusque sous la motrice M2.
for(const id of [...Object.keys(catalogue),...anciennes]){
  test(id+' · roulement des remorques et de la queue au niveau du rail',async()=>{
    const {scene,fiche}=await charger(id)
    const axes=essieux(fiche)
    const moteurs=id==='patrick'?6:4
    const roues=scene.children.filter(o=>/^Jante|^Frette$|^Disque$/.test(o.material?.name))
    const cadres=scene.children.filter(o=>o.material?.name.startsWith('Bogie ·'))
    const versLeHaut=new T.Vector3(0,1,0)
    for(let i=0;i<axes.length;i++){
      const x=axes[i]
      for(const s of [-1,1])for(const [z,y] of [[.754,0],[.686,-.026]]){
        const rayon=new T.Raycaster(new T.Vector3(x,-.1,s*z),versLeHaut,0,.2)
        const [vu]=rayon.intersectObjects(roues,false)
        assert.ok(vu&&Math.abs(vu.point.y-y)<.0002,
          id+' x='+x+' z='+s*z+' attendu '+y+' reçu '+vu?.point.y)
      }
      // La boîte du bogie doit envelopper la fusée qui finit à |z|=1,035 m.
      if(i>=moteurs&&i<axes.length-moteurs)for(const s of [-1,1]){
        const rayon=new T.Raycaster(new T.Vector3(x,.452,s*1.6),new T.Vector3(0,0,-s),0,.565)
        const [boite]=rayon.intersectObjects(cadres,false)
        assert.ok(boite,id+' boîte absente à x='+x+' côté '+s)
      }
    }
    // Un rayon pris depuis l'origine du train polirait toute la roue.
    for(const o of roues){
      const {position,axeEssieu}=o.geometry.attributes
      assert.equal(axeEssieu?.count,position.count,o.material.name)
      const code={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:''}
      o.material.onBeforeCompile(code)
      assert.match(code.vertexShader,/pointBandage=position-vec3\(axeEssieu,/)
      for(let i=0;i<position.count;i++){
        const r=Math.hypot(position.getX(i)-axeEssieu.getX(i),position.getY(i)-.452)
        assert.ok(r<.48,o.material.name)
      }
    }
  })
}

// Les vitres et les encres sont soudées en coordonnées rame. Les dimensions
// de chaque vitre et les textures sont comparées dans baies-distantes.test.mjs.
for(const id of ['duplex','oceane']){
  test(id+' · décalques INOUI intégrés aux remorques paires',async()=>{
    const {scene}=await charger(id)
    for(const teinte of ['#ed4646','#ededf0']){
      const encres=scene.children.filter(o=>o.material?.name==='Marquage inoui '+teinte)
      assert.equal(encres.length,1)
      const [{material:m,geometry:g}]=encres
      assert.ok(m.map&&m.polygonOffset&&!m.depthWrite)
      const x=g.attributes.position
      for(const centre of [61.252,98.669,120.238,157.638]){
        const b=new T.Box3()
        for(let i=0;i<x.count;i++){
          if(Math.abs(x.getX(i)-centre)<2)b.expandByPoint(new T.Vector3().fromBufferAttribute(x,i))
        }
        assert.ok(!b.isEmpty()&&Math.abs(b.getCenter(new T.Vector3()).x-centre)<.001,centre)
      }
    }
  })
}

// Contrôle du premier parement rencontré sur chacun des deux flancs.
// Inclure la tôle derrière les décalques au cas où elle dépasserait.
function flanc(scene,x,y,s,teinte){
  const rayon=new T.Raycaster(new T.Vector3(x,y,s*2),new T.Vector3(0,0,-s),0,.62)
  const [vu]=rayon.intersectObjects(scene.children,false)
  assert.equal(vu?.object.material.color.getHexString(),teinte,'x='+x+' y='+y+' côté '+s)
}
// Détecter un étalement des bandes de la livrée à travers un vantail.
// Le matériau est blanc. Les tons sont interpolés entre les sommets de la face.
function pigment(vantaux,x,y,s,attendu){
  const rayon=new T.Raycaster(new T.Vector3(x,y,s*2),new T.Vector3(0,0,-s),0,.62)
  const [vu]=rayon.intersectObjects(vantaux,false)
  const repere='x='+x+' y='+y+' côté '+s
  assert.ok(vu,repere)
  const {position,color}=vu.object.geometry.attributes
  const indices=['a','b','c'].map(k=>vu.face[k])
  const abc=indices.map(i=>new T.Vector3().fromBufferAttribute(position,i))
  const poids=new T.Triangle(...abc).getBarycoord(vu.point,new T.Vector3()).toArray()
  const teinte=new T.Color(0)
  for(const [j,i] of indices.entries()){
    teinte.add(new T.Color().fromBufferAttribute(color,i).multiplyScalar(poids[j]))
  }
  assert.equal(teinte.multiply(vu.object.material.color).getHexString(),attendu,repere)
}

for(const id of anciennes){
  test(id+' · vitrage des portes, lisérés et repères de classe sur les deux flancs',async()=>{
    const {scene,fiche}=await charger(id)
    const pse=id==='patrick'
    const vantaux=scene.children.filter(o=>o.material?.name==='Finition · FFFFFF'&&o.material.vertexColors)
    assert.ok(vantaux.length)
    for(const c of fiche.caisses)for(const s of [-1,1]){
      const sens=c.n<4?1:-1
      const acces=pse?'444753':c.n<4?'b73442':c.n===4?'d5a931':'148b8a'
      const ton=pse?'454956':c.n<4?'b73542':c.n===4?'d5a932':'168b8a'
      const x=c.porte+sens*.32
      pigment(vantaux,x,1.01,s,pse?'f66a1c':'b9c0c6')
      pigment(vantaux,x,1.49,s,pse?'f5f2e9':'b9c0c6')
      pigment(vantaux,x,1.76,s,ton)
      pigment(vantaux,x,2.68,s,ton)
      pigment(vantaux,x,2.71,s,'f5f2e9')
      flanc(scene,c.porte-sens*.074,2.24,s,'142935')
      flanc(scene,c.porte+sens*2.7,1.26,s,pse?'f1ede3':'b6bcc1')
      flanc(scene,c.porte+sens*2.7,2.74,s,'f1ede3')
      flanc(scene,c.porte-s*.75,1.73,s,acces)
      flanc(scene,c.porte+s*.75,1.73,s,pse?'444753':'213d7c')
    }
  })
}
