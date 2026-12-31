// Exécuter après export de la rame M. Accepte un autre chemin GLB en argument.
// node tests/peinture.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const fichier=readFileSync(process.argv[2]??new URL('../glb/m.glb',import.meta.url))
const taille=fichier.readUInt32LE(12)
const doc=JSON.parse(fichier.toString('utf8',20,20+taille))
function lire(i){
  const a=doc.accessors[i],vue=doc.bufferViews[a.bufferView]
  const debut=28+taille+(vue.byteOffset??0)+(a.byteOffset??0)
  const type={5126:'FloatLE',5125:'UInt32LE',5123:'UInt16LE',5121:'UInt8'}[a.componentType]
  const octets={5126:4,5125:4,5123:2,5121:1}[a.componentType]
  const pas=vue.byteStride??octets*(a.type==='VEC3'?3:1)
  return (j,k=0)=>fichier['read'+type](debut+j*pas+k*octets)
}
function faces(nom){
  const mesh=doc.meshes.findIndex(m=>m.name===nom||!m.name&&doc.materials[m.primitives[0].material]?.name===nom)
  assert.ok(mesh>=0,nom)
  assert.equal(doc.nodes.filter(n=>n.mesh===mesh).length,2,'Une instance par motrice')
  const prim=doc.meshes[mesh].primitives[0],id=prim.attributes.POSITION
  const p=lire(id),indice=prim.indices===undefined?i=>i:lire(prim.indices)
  const n=doc.accessors[prim.indices??id].count
  const point=i=>[p(i,0),p(i,1),p(i,2)]
  const triangles=[]
  for(let i=0;i<n;i+=3){
    const t=[point(indice(i)),point(indice(i+1)),point(indice(i+2))]
    if(t.every(p=>p[0]<-17.8961)||t.every(p=>p[0]>-13.609))continue
    if(t.every(p=>p[1]<.9169)||t.every(p=>p[1]>3.2851))continue
    triangles.push(t)
  }
  return triangles
}
const gris=faces('Flanc • vague gris perle'),blanc=faces('Motrice Blanc Ceramique')
let raccords=0
for(const signe of [1,-1]){
  const aretes=new Map(),aires=[0,0]
  for(const [couleur,lot] of [blanc,gris].entries())for(const t of lot){
    const [a,b,c]=t
    if(a[2]*signe<=0)continue
    const aire=signe*((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2
    assert.ok(aire>0,'Triangle dégénéré ou inversé')
    aires[couleur]+=aire
    for(let i=0;i<3;i++){
      const u=t[i].join(','),v=t[(i+1)%3].join(',')
      const cle=[u,v].sort().join('/')
      const liste=aretes.get(cle)??[]
      liste.push({couleur,sens:u<v})
      aretes.set(cle,liste)
    }
  }
  let bord=0
  for(const voisins of aretes.values()){
    const [a,b]=voisins
    assert.ok(voisins.length<=2,'Faces superposées')
    if(!b){assert.equal(a.couleur,0,'Arête grise sans voisin exact');bord++;continue}
    assert.notEqual(a.sens,b.sens,'Arête répétée dans le même sens')
    if(a.couleur!==b.couleur)raccords++
  }
  // Valeurs mesurées sur le patron à 20 segments et le panneau d'origine.
  assert.equal(bord,20,'Contour extérieur modifié')
  assert.ok(Math.abs(aires[1]-6.98666)<5e-6,'Aire grise incorrecte')
  assert.ok(Math.abs(aires[0]+aires[1]-11.71709927)<5e-6,'Aire totale incorrecte')
}
assert.equal(raccords,114)
console.log('Deux motrices, deux flancs par motrice, 114 raccords exacts par motrice.')
