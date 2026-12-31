// Simulation de la projection des ombres dans la précision du GPU, sans navigateur.
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

const vitrine=new URL('../vitrine/',import.meta.url)
const fichier=new URL('matiere.mjs',vitrine)
registerHooks({
  resolve(id,ctx,suite){
    if(id==='three')return suite(new URL('three/three.module.min.js',vitrine).href,ctx)
    if(id.startsWith('three/addons/'))return suite(new URL(id.replace('three/addons/','three/'),vitrine).href,ctx)
    return suite(id,ctx)
  },
})
const T=await import('three')
const {Lumiere}=await import(fichier.href)
const ecart=x=>Math.abs(x-Math.round(x))
// Projection en simple précision pour approcher le calcul du shader.
function projeter(p,m) {
  const f=Math.fround
  const e=Float32Array.from(m.elements)
  return [0,1].map(i=>f(f(f(e[i]*p.x)+f(e[i+8]*f(p.z)))+e[i+12]))
}
let cas=0,maxApres=0
for(const soir of [false,true])for(const taille of [1024,2048]){
  const scene=new T.Scene(),r={capabilities:{maxTextureSize:taille},shadowMap:{}}
  const l=new Lumiere(scene,r,()=>{})
  l.soir=soir
  // Champs en mètres du gros plan des roues à la rame entière.
  for(const champ of [6.72,14.756,20.32,24.2,38,86,201.896,258]){
    let precedent
    for(let x=-4;x<=240;x+=4){
      l.orienter(x,champ)
      l.scene.updateMatrixWorld(true)
      const {shadow}=l.cle
      shadow.updateMatrices(l.cle)
      const b={m:shadow.matrix.clone(),centre:new T.Vector3(x,1.8,0).applyMatrix4(shadow.matrix)}
      assert.ok(Math.max(Math.abs(b.centre.x-.5),Math.abs(b.centre.y-.5))*taille<=.500001)
      if(precedent){
        // Même point du rail, avant et après le franchissement du seuil.
        const p=new T.Vector3(x-2,0,.754)
        const [u,v]=projeter(p,b.m),[s,t]=projeter(p,precedent.m)
        maxApres=Math.max(maxApres,ecart((u-s)*taille),ecart((v-t)*taille))
        cas++
      }
      precedent=b
    }
  }
}
assert.ok(cas===1952&&maxApres<.01)
console.log({cas,maxApres})
