// Extrait une caisse de la collection en conservant les octets de ses
// maillages, de ses images et des courbes des ouvrants. Aucune conversion 3D.
import {reperer} from './reperer.mjs'

const GLB=0x46546c67, JSON_UTF8=0x4e4f534a, BIN=0x004e4942
const aligner=n=>4*Math.ceil(n/4)
const verifier=(ok,detail)=>{
  if(!ok)throw new Error('Maquette GLB non conforme · '+detail)
}

export function ouvrirGlb(bytes) {
  const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
  const vue=new DataView(b.buffer,b.byteOffset,b.byteLength)
  const lire=i=>vue.getUint32(i,true)
  verifier(b.length>=28&&lire(0)===GLB&&lire(4)===2&&lire(8)===b.length,'en-tête')
  const fin=20+lire(12)
  verifier(fin%4===0&&fin+8<=b.length&&lire(16)===JSON_UTF8,'description')
  verifier(lire(fin+4)===BIN&&lire(fin)%4===0&&fin+8+lire(fin)===b.length,'données')
  const gl=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(20,fin)))
  const n=gl.buffers?.[0]?.byteLength
  verifier(gl.asset?.version==='2.0'&&gl.buffers?.length===1&&!('uri' in gl.buffers[0])&&
    Number.isSafeInteger(n)&&n>0&&aligner(n)===lire(fin),'mémoire intégrée')
  verifier(!gl.skins&&!gl.extensionsRequired&&gl.images?.every(im=>!('uri' in im))!==false,'ressources externes')
  return {gl,bin:b.subarray(fin+8,fin+8+n)}
}

export function nomPiece(spec,index) {
  if(!Number.isInteger(index)||index<0||index>spec.cars+1)throw new RangeError('Véhicule inconnu')
  return index===0?'M1':index===spec.cars+1?'M2':'R'+String(index).padStart(2,'0')
}

function emballer(gl,bin,segments) {
  const json=new TextEncoder().encode(JSON.stringify(gl))
  const fin=20+aligner(json.length), debut=fin+8, taille=aligner(gl.buffers[0].byteLength)
  const fichier=new Uint8Array(debut+taille)
  const vue=new DataView(fichier.buffer)
  const ecrire=(pos,n)=>vue.setUint32(pos,n,true)
  ecrire(0,GLB)
  ecrire(4,2)
  ecrire(8,fichier.length)
  ecrire(12,fin-20)
  ecrire(16,JSON_UTF8)
  fichier.set(json,20)
  fichier.fill(32,20+json.length,fin)
  ecrire(fin,taille)
  ecrire(fin+4,BIN)
  for(const [a,n,b] of segments)fichier.set(bin.subarray(a,a+n),debut+b)
  return fichier
}

// La racine supplémentaire décale toute la hiérarchie. Les pivots, même
// retournés, et les pistes d'animation demeurent dans leur repère initial.
export function prelever({gl,bin},spec,index,mode='isolé') {
  const code=nomPiece(spec,index)
  const {maillages,origine}=reperer(gl,spec,index,mode)
  const titre=spec.name+' '+spec.number+' · '+(code[0]==='M'?'Motrice ':'Voiture ')+code
  const sortie={asset:{...gl.asset},scene:0,scenes:[{name:titre,nodes:[0]}]}
  const segments=[]
  let taille=0
  // Chaque ressource est copiée une seule fois à sa première référence,
  // en particulier les textures communes aux différents matériaux.
  function lier(cle,adapter) {
    const indices=new Map()
    return i=>{
      if(indices.has(i))return indices.get(i)
      verifier(Number.isInteger(i)&&gl[cle]?.[i]!==undefined,cle)
      const table=sortie[cle]??=[]
      const nouveau=table.push(adapter(gl[cle][i]))-1
      indices.set(i,nouveau)
      return nouveau
    }
  }
  const vue=lier('bufferViews',v=>{
    const a=v.byteOffset??0,n=v.byteLength,b=aligner(taille)
    verifier(v.buffer===0&&Number.isSafeInteger(a)&&Number.isSafeInteger(n)&&
      a>=0&&n>0&&a+n<=bin.length&&!v.extensions,'plage binaire')
    segments.push([a,n,b])
    taille=b+n
    return {...v,byteOffset:b}
  })
  const acces=lier('accessors',a=>{
    verifier(!a.sparse,'accesseur')
    return {...a,bufferView:vue(a.bufferView)}
  })
  const image=lier('images',a=>({...a,bufferView:vue(a.bufferView)}))
  const filtre=lier('samplers',s=>s)
  const texture=lier('textures',t=>({...t,source:image(t.source),
    ...(t.sampler!==undefined&&{sampler:filtre(t.sampler)})}))
  function matiere(a,cle='') {
    if(!a||typeof a!=='object'||Array.isArray(a))return a
    if(cle.endsWith('Texture'))return {...a,index:texture(a.index)}
    return Object.fromEntries(Object.entries(a).map(([k,v])=>[k,matiere(v,k)]))
  }
  const surface=lier('materials',matiere)
  const attributs=a=>Object.fromEntries(Object.entries(a).map(([nom,i])=>[nom,acces(i)]))
  const maillage=lier('meshes',m=>({...m,primitives:m.primitives.map(p=>({
    ...p,attributes:attributs(p.attributes),
    ...(p.indices!==undefined&&{indices:acces(p.indices)}),
    ...(p.material!==undefined&&{material:surface(p.material)}),
    ...(p.targets&&{targets:p.targets.map(attributs)})
  }))}))
  const pivot={name:code,translation:[-origine,0,0],extras:{
    rame:spec.id,numero:spec.number,element:code,origineX:origine,mode
  }}
  const gardes=new Map()
  sortie.nodes=[pivot]
  function copier(i) {
    const original=gl.nodes[i]
    const enfants=(original.children??[]).map(copier).filter(n=>n!==undefined)
    if(!maillages.has(i)&&!enfants.length)return
    const n={...original}
    if(maillages.has(i))n.mesh=maillage(original.mesh)
    else delete n.mesh
    if(enfants.length)n.children=enfants
    else delete n.children
    const j=sortie.nodes.push(n)-1
    gardes.set(i,j)
    return j
  }
  pivot.children=gl.scenes[gl.scene??0].nodes.map(copier)
  verifier(pivot.children.every(Number.isInteger)&&taille>0,'véhicule vide')
  for(const clip of gl.animations??[]) {
    const channels=[],samplers=[],pistes=new Map()
    for(const c of clip.channels) {
      if(!gardes.has(c.target.node))continue
      if(!pistes.has(c.sampler)) {
        const s=clip.samplers[c.sampler]
        pistes.set(c.sampler,samplers.push({...s,input:acces(s.input),output:acces(s.output)})-1)
      }
      channels.push({...c,sampler:pistes.get(c.sampler),target:{...c.target,node:gardes.get(c.target.node)}})
    }
    if(channels.length)(sortie.animations??=[]).push({...clip,channels,samplers})
  }
  const extensions=new Set()
  function inventorier(v) {
    if(!v||typeof v!=='object')return
    if(v.extensions)for(const cle of Object.keys(v.extensions))extensions.add(cle)
    for(const p of Object.values(v))inventorier(p)
  }
  inventorier(sortie)
  if(extensions.size)sortie.extensionsUsed=[...extensions].sort()
  sortie.buffers=[{byteLength:taille}]
  return {fichier:emballer(sortie,bin,segments),origine,code}
}
