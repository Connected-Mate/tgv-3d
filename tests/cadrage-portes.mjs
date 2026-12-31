// Projeter les ouvrants du modèle dans la caméra de la vitrine, sans WebGL.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'

const vitrine=new URL('../vitrine/',import.meta.url)
registerHooks({
  resolve(id,ctx,suite){
    if(id==='three')return suite(new URL('three/three.module.min.js',vitrine).href,ctx)
    if(id.startsWith('three/addons/'))return suite(new URL(id.replace('three/addons/','three/'),vitrine).href,ctx)
    return suite(id,ctx)
  }
})
const T=await import('three')
const {Cadre}=await import(new URL('cadre.mjs',vitrine))
const lire=nom=>JSON.parse(readFileSync(new URL(nom,import.meta.url),'utf8'))
const rames=lire('../vitrine/collection.json')
const portes=lire('../forge/ouvrants.json')
const formats=[1/3,390/844,9/16,.63,2/3,3/4,1,4/3,1.53,16/9,21/9,32/9]
let vues=0,marge=1

// Une entrée par face pour chaque accès. Pas de porte à quai au bar Duplex.
const attendus=new Set()
for(const r of Object.values(rames))for(const c of r.caisses){
  if(c.n===4&&['duplex','oceane'].includes(r.id))continue
  for(const cote of [-1,1])attendus.add([r.id,c.n,cote].join('/'))
}
for(const p of portes){
  const {voiture,cote,courseX,courseZ}=p
  const rame=rames[p.rame],c=rame.caisses[voiture-1]
  const cle=[p.rame,voiture,cote].join('/')
  assert.ok(attendus.delete(cle),cle)
  assert.ok(Math.abs(c.porte-p.x)<.001,cle+' abscisse')
  assert.ok(cote*courseZ>0,cle+' déboîtement')
  if(rame.id==='m'){
    const pivot=c.x+(voiture===1?3.288:0)
    assert.ok(Math.abs(p.x-pivot-(voiture<3?13.69:4.03))<.001,cle+' pivot')
    assert.ok(voiture<3?courseX>0:courseX<0,cle+' sens')
  }

  // Les deux translations pouvant être décalées, vérifier aussi les
  // positions déboîtées avant coulissement. Le seuil reste fixe.
  const points=[]
  for(const [x] of p.peau)for(const [,y] of p.peau)for(const [,,z] of p.peau){
    for(const dx of [0,courseX])for(const dz of [0,courseZ])points.push([x+dx,y,z+dz])
    points.push([x,p.seuil,z])
  }
  // Enveloppe de l’afficheur fixe d’après les cotes de silhouettes.mjs.
  const panneau={m:[-1.189,.861,2.514,.396],oceane:[1.28,.902,2.431,.446]}[rame.id]
  if(panneau){
    const [offset,w,y,h]=panneau
    for(const dx of [-w/2,w/2])for(const dy of [-h/2,h/2])
      points.push([p.x+Math.sign(courseX)*offset+dx,y+dy,p.z])
  }
  for(const ratio of formats){
    const q=Cadre.prototype.cadrage.call({rame,ratio},'porte',voiture,cote)
    const camera=new T.PerspectiveCamera(q.fov,ratio,.042,940)
    const cible=new T.Vector3(q.x,q.y,q.z)
    camera.position.setFromSphericalCoords(q.d,Math.PI/2-q.h,q.a).add(cible)
    camera.lookAt(cible)
    camera.updateMatrixWorld()
    for(const xyz of points){
      const v=new T.Vector3(...xyz).project(camera)
      const bord=(1-Math.max(Math.abs(v.x),Math.abs(v.y)))/2
      assert.ok(Math.abs(v.z)<1&&bord>=.05,cle+' ratio '+ratio+' marge '+bord)
      marge=Math.min(marge,bord)
    }
    vues++
  }
}
assert.equal(attendus.size,0,[...attendus].join(', '))
assert.ok(vues>0)
console.log({portes:portes.length,vues,marge})
