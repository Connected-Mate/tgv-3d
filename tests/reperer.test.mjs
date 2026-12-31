// Par défaut, vérifier la collection du dépôt qui contient ce test.
// Un premier argument permet de contrôler une autre extraction.
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {openSync,readSync,closeSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {reperer} from '../vitrine/reperer.mjs'

const racine=resolve(process.argv[2]??fileURLToPath(new URL('../',import.meta.url)))
const catalogue=JSON.parse(readFileSync(resolve(racine,'vitrine/collection.json'),'utf8'))
function lire(id) {
  const fichier=openSync(resolve(racine,'glb',id+'.glb'),'r')
  try {
    const entete=Buffer.alloc(20)
    assert.equal(readSync(fichier,entete),20)
    assert.equal(entete.toString('ascii',16,20),'JSON')
    const texte=Buffer.alloc(entete.readUInt32LE(12))
    assert.equal(readSync(fichier,texte),texte.length)
    return JSON.parse(texte.toString('utf8'))
  } finally { closeSync(fichier) }
}

// Mesurer les limites de chaque primitive dans le repère du rail. La première
// ligne de la matrice monde suffit pour la projection sur X.
function mesurer(gl) {
  const bornes=new Map()
  function parcourir(i,ligne) {
    const n=gl.nodes[i], [x,y,z]=n.translation??[0,0,0]
    const m=n.matrix??[1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]
    const axe=ligne.map((_,k)=>ligne.reduce((s,v,t)=>s+v*m[4*k+t],0))
    if(n.mesh!==undefined) {
      let min=Infinity,max=-Infinity
      for(const p of gl.meshes[n.mesh].primitives) {
        const a=gl.accessors[p.attributes.POSITION]
        let debut=axe[3],fin=axe[3]
        for(let k=0;k<3;k++) {
          const u=a.min[k]*axe[k],v=a.max[k]*axe[k]
          debut+=Math.min(u,v)
          fin+=Math.max(u,v)
        }
        min=Math.min(min,debut)
        max=Math.max(max,fin)
      }
      bornes.set(i,{min,max,x:axe[3]})
    }
    for(const j of n.children??[])parcourir(j,axe)
  }
  for(const i of gl.scenes[gl.scene??0].nodes)parcourir(i,[1,0,0,0])
  return bornes
}

let total=0
for(const spec of Object.values(catalogue)) {
  const gl=lire(spec.id), bornes=mesurer(gl), repartis=new Set()
  const m=spec.id==='m', fin=spec.cars+1
  const animes=gl.animations.flatMap(a=>a.channels.map(c=>c.target.node))
  let precedent
  for(let k=0;k<=fin;k++) {
    const ref=spec.id+' '+k, caisse=spec.caisses[k-1]
    const debut=caisse?.x??(k===0?0:spec.length-spec.power)
    const bout=debut+(caisse?.length??spec.power)
    const seul=reperer(gl,spec,k), serie=reperer(gl,spec,k,'série')
    assert.equal(seul.origine,debut,ref)
    assert.equal(serie.origine,debut,ref)
    const essieux=[]
    let min=Infinity,max=-Infinity
    for(const i of seul.maillages) {
      const b=bornes.get(i)
      assert.ok(b,ref+' nœud sans géométrie '+i)
      min=Math.min(min,b.min)
      max=Math.max(max,b.max)
      if(/^Essieu\d+ Jante$/.test(gl.nodes[i].name))essieux.push(b.x)
    }
    // Les pièces de jonction et les roues débordent de la longueur nominale.
    assert.ok(min>=debut-2&&min<=debut+.2&&max>=bout-.2&&max<=bout+2,ref+' limites '+[min,max])
    essieux.sort((a,b)=>a-b)
    assert.equal(essieux.length,4,ref)
    const centres=caisse?[
      debut+(k===1?(m?3.288:3.145):(m?-.1:0)),
      bout-(k===spec.cars?(m?3.288:3.145):(m ? .1 : 0))
    ]:m?[5.505,14.866]:[5.1,19.1]
    if(k===fin)centres.reverse().forEach((v,j)=>{centres[j]=spec.length-v})
    for(const [j,c] of centres.entries()) {
      const a=essieux[2*j], b=essieux[2*j+1]
      assert.ok(Math.abs((a+b)/2-c)<.00001,ref+' centre du bogie')
      assert.ok(Math.abs(b-a-(m?(caisse?2.4:3.125):3))<.00001,ref+' empattement')
    }
    const mobiles=animes.filter(i=>seul.maillages.has(i))
    assert.equal(mobiles.length,caisse?.porte==null?0:4,ref)
    for(const i of mobiles) {
      assert.equal(Number(/_R(\d{2})_/.exec(gl.nodes[i].name)[1]),k,ref)
      assert.ok(Math.abs(bornes.get(i).x-caisse.porte)<.001,ref+' porte')
      assert.ok(serie.maillages.has(i),ref)
    }
    for(const i of serie.maillages) {
      assert.ok(seul.maillages.has(i)&&!repartis.has(i),ref+' doublon '+i)
      repartis.add(i)
    }
    const emprunts=[...seul.maillages].filter(i=>!serie.maillages.has(i))
    assert.equal(emprunts.length,k>1&&k<fin?(m?3:7):0,ref)
    for(const i of emprunts)assert.ok(precedent.has(i),ref+' propriétaire du bogie')
    precedent=serie.maillages
    total++
  }
  assert.deepEqual(repartis,new Set(bornes.keys()))
  assert.equal(repartis.size,gl.nodes.filter(n=>n.mesh!==undefined).length)
  assert.throws(()=>reperer(gl,spec,fin+1),RangeError)
  assert.throws(()=>reperer(gl,spec,-1),RangeError)
  assert.throws(()=>reperer(gl,spec,.5),RangeError)
  assert.throws(()=>reperer(gl,spec,0,'inconnu'),RangeError)
  const selections=Array.from({length:fin+1},(_,i)=>reperer(gl,spec,i))
  for(const n of gl.nodes)n.children?.reverse()
  selections.forEach((s,i)=>assert.deepEqual(reperer(gl,spec,i),s))
  console.log(spec.id,fin+1,'véhicules,',repartis.size,'nœuds de géométrie')
}
assert.equal(total,53)
