// Vérifier l'intégrité binaire des véhicules sans charger de moteur graphique.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {reperer} from '../vitrine/reperer.mjs'
import {prelever,ouvrirGlb,nomPiece} from '../vitrine/prelever.mjs'

const lire=p=>readFileSync(new URL('../'+p,import.meta.url))
const catalogue=JSON.parse(lire('vitrine/collection.json'))
const empreinte=b=>createHash('sha256').update(b).digest('hex')

// Résoudre chaque référence jusqu'aux octets du tampon. Le résumé obtenu
// est indépendant de l'ordre des ressources, même pour les textures PBR.
function lecture({gl,bin}) {
  const lu=new Map()
  function lire(table,analyser) {
    const cache=new Map()
    lu.set(table,cache)
    return i=>{
      assert.ok(Number.isInteger(i)&&gl[table]?.[i]!==undefined,table+' '+i)
      if(!cache.has(i))cache.set(i,analyser(gl[table][i]))
      return cache.get(i)
    }
  }
  const bloc=lire('bufferViews',({byteOffset=0,byteLength,...v})=>{
    assert.equal(v.buffer,0)
    assert.equal(byteOffset%4,0)
    assert.ok(byteOffset>=0&&byteLength>0&&byteOffset+byteLength<=bin.length)
    return {...v,empreinte:empreinte(bin.subarray(byteOffset,byteOffset+byteLength))}
  })
  const acces=lire('accessors',({bufferView,...a})=>({...a,donnees:bloc(bufferView)}))
  const image=lire('images',({bufferView,...a})=>({...a,donnees:bloc(bufferView)}))
  const filtre=lire('samplers',s=>s)
  const texture=lire('textures',({source,sampler,...t})=>({...t,image:image(source),filtre:sampler===undefined?null:filtre(sampler)}))
  const surface=lire('materials',m=>JSON.stringify(m,(k,v)=>
    /Texture$/.test(k)?{...v,index:texture(v.index)}:v))
  const maillage=lire('meshes',m=>empreinte(JSON.stringify({...m,primitives:m.primitives.map(p=>({
    ...p,indices:p.indices===undefined?null:acces(p.indices),material:p.material===undefined?null:surface(p.material),
    attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,i])=>[k,acces(i)]))
  }))})))
  const pistes=new Map()
  for(const a of gl.animations??[]) {
    const actifs=new Set()
    for(const c of a.channels){
      const {node,path}=c.target,s=a.samplers[c.sampler]
      assert.ok(gl.nodes[node]&&s)
      actifs.add(c.sampler)
      if(!pistes.has(node))pistes.set(node,[])
      pistes.get(node).push({path,nom:a.name,input:acces(s.input),output:acces(s.output),interpolation:s.interpolation})
    }
    assert.equal(actifs.size,a.samplers.length)
  }
  const exhaustif=()=>{
    for(const [cle,t] of lu)assert.equal(t.size,gl[cle]?.length??0,'Ressources inaccessibles · '+cle)
    let fin=0
    for(const v of gl.bufferViews){
      assert.equal(v.byteOffset,Math.ceil(fin/4)*4)
      fin=v.byteOffset+v.byteLength
    }
    assert.equal(fin,bin.length)
  }
  // Comparer chaque chemin de transformations depuis la racine, en incluant
  // les pistes de ses parents. Le pivot ajouté est vérifié séparément.
  function geometres(racine,retenus) {
    const vus=new Set(),formes=[]
    function voir(i,parent){
      assert.ok(!vus.has(i))
      vus.add(i)
      const {mesh,children,...node}=gl.nodes[i]
      const chemin=parent.concat({node,pistes:pistes.get(i)})
      if(mesh!==undefined&&(!retenus||retenus.has(i)))formes.push(empreinte(JSON.stringify([chemin,maillage(mesh)])))
      for(const j of children??[])voir(j,chemin)
    }
    voir(racine,[])
    if(!retenus)assert.equal(vus.size+1,gl.nodes.length)
    return formes.sort()
  }
  return {geometres,exhaustif}
}

for(const spec of Object.values(catalogue))test(spec.name+' · tous les fichiers autonomes et le remontage',()=>{
  const bytes=lire('glb/'+spec.id+'.glb')
  const modele=ouvrirGlb(bytes)
  const etat=JSON.stringify(modele.gl),avant=empreinte(bytes)
  const source=lecture(modele),tronc=modele.gl.scenes[modele.gl.scene].nodes[0]
  for(const mode of ['isolé','série'])for(let i=0;i<spec.cars+2;i++){
    const {origine,maillages}=reperer(modele.gl,spec,i,mode)
    const {code,fichier}=prelever(modele,spec,i,mode)
    assert.equal(code,nomPiece(spec,i))
    assert.ok(fichier.byteLength<bytes.length)
    const sortie=ouvrirGlb(fichier.buffer)
    const gl=sortie.gl
    const pivot=gl.nodes[gl.scenes[gl.scene].nodes[0]]
    assert.equal(pivot.name,code)
    assert.equal(pivot.extras.mode,mode)
    assert.deepEqual(pivot.translation,[origine?-origine:0,0,0])
    assert.equal(pivot.children.length,1)
    assert.equal(gl.animations?.[0]?.channels.length??0,spec.caisses[i-1]?.porte?4:0)
    const lu=lecture(sortie)
    assert.deepEqual(lu.geometres(pivot.children[0]),source.geometres(tronc,maillages),code+' · '+mode)
    lu.exhaustif()
  }
  assert.equal(avant,empreinte(bytes))
  assert.equal(etat,JSON.stringify(modele.gl))
  assert.throws(()=>prelever(modele,spec,-1),RangeError)
  assert.throws(()=>prelever(modele,spec,spec.cars+2),RangeError)
  assert.throws(()=>prelever(modele,spec,0,'inconnu'),RangeError)
  assert.throws(()=>ouvrirGlb(bytes.subarray(0,-1)),/en-tête/)
  const coupe=ouvrirGlb(bytes)
  coupe.gl.bufferViews.forEach(b=>b.byteOffset=bytes.length-1)
  assert.throws(()=>prelever(coupe,spec,1),/plage binaire/)
})
