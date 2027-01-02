// Aperçus fixes des deux motrices et de toutes les remorques de chaque rame.
// TGV 3D, © 2026, CC BY 4.0. Crédits détaillés dans LICENCES.md.
// https://github.com/Connected-Mate/tgv-3d · https://creativecommons.org/licenses/by/4.0/
// Adaptations : sélection, fusion et simplification des maillages, grain de
// la peinture moyenné. Les marques et dessins de tiers restent réservés.
// Les portes et les organes mécaniques restent dans leur position de repos.
// Les caisses conservent leurs repères et leurs équipements propres, bar compris.
// Pour le détail des pièces et les portes animées, utiliser les originaux.
//
// Fabrication hors ligne avec Node >= 20 et le Three.js r180 de la vitrine.
// meshoptimizer 0.23.0 d’Arseny Kapoulkine (MIT), décodeur inclus dans la vitrine.
// https://github.com/zeux/meshoptimizer/tree/v0.23
// Depuis la racine, installer la dépendance dans un dossier de travail vide.
// npm install --prefix <travail> --ignore-scripts --no-save --no-package-lock meshoptimizer@0.23.0
// Pour utiliser cette copie isolée, définir MESHOPTIMIZER_DIR=<travail>/node_modules/meshoptimizer
// La variable est facultative si le paquet est déjà résolu par Node.
// Le script refuse tout écrasement. --verifier régénère en mémoire et compare
// les fichiers existants à l’octet près sans toucher au dossier de destination.
// node apercus.mjs <racine de la bibliothèque> <répertoire de destination>
// node apercus.mjs <racine de la bibliothèque> <répertoire de destination> --verifier
// Ajouter --historique pour lire les deux GLB de historique/ seuls.
// Three.js r180 lit ces GLB avec GLTFLoader.setMeshoptDecoder().
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const {MeshoptSimplifier: simplifier, MeshoptEncoder: encodeur} = await import(process.env.MESHOPTIMIZER_DIR
  ? pathToFileURL(resolve(process.env.MESHOPTIMIZER_DIR, 'index.js'))
  : 'meshoptimizer')

const [racine, dossier, ...options] = process.argv.slice(2)
const mode=options.includes('--verifier'), historique=options.includes('--historique')
assert(racine && dossier && options.every(a=>['--verifier','--historique'].includes(a)), 'Indiquer la racine et le répertoire de destination')
const source = chemin => join(resolve(racine), chemin)
const moduleLocal = chemin => import(pathToFileURL(source('vitrine/'+chemin)))
const {ouvrirGlb} = await moduleLocal('prelever.mjs')
const {reperer} = await moduleLocal('reperer.mjs')
const {Matrix4, Matrix3, Vector3} = await moduleLocal('three/three.core.min.js')
const {MeshoptDecoder: decodeur} = await moduleLocal('three/libs/meshopt_decoder.module.js')
const catalogue = JSON.parse(readFileSync(source('vitrine/collection.json')))
let selection=['m','duplex','atlantique','reseau','oceane']
if (historique) {
  const {anciennes,rameHistorique}=await moduleLocal('studio/chronologie.mjs')
  selection=anciennes
  for (const id of selection) catalogue[id]=rameHistorique(id,catalogue)
}
await Promise.all([simplifier.ready, encodeur.ready, decodeur.ready])
const meshopt='EXT_meshopt_compression'
const poidsWeb=b=>gzipSync(b,{level:5}).length

// Les grains de 768 px sont sous le pixel dans la vue d'ensemble.
// Remplacer le film par sa moyenne en gardant la couche de vernis.
// Valeurs RVB sRGB, puis canal vert linéaire de la carte de rugosité.
function finition(m) {
  const film = m.extras?.finiTGV
  if (!film) return
  const [r,g,b,matite] = {
    m: [.9943,.9913,.9885,.6391],
    '2n': [.9894,.9852,.98,.6451],
    '1n': [.9855,.9799,.9728,.6479]
  }[film]
  const p = m.pbrMetallicRoughness, c = m.extensions.KHR_materials_clearcoat
  for (const [j,f] of [r,g,b].entries()) p.baseColorFactor[j] *= ((f+.055)/1.055)**2.4
  p.roughnessFactor *= matite
  c.clearcoatRoughnessFactor *= matite
  delete p.baseColorTexture
  delete p.metallicRoughnessTexture
  delete m.normalTexture
  delete c.clearcoatRoughnessTexture
  delete c.clearcoatNormalTexture
}

// Tolérance géométrique absolue en mètres. Les décors suivent le relief
// de la caisse avec un écart minuscule. Garder leur triangulation.
function tolerance(m, voiture) {
  if (m.pbrMetallicRoughness?.baseColorTexture || /Marquage|Identite|Livrée/.test(m.name)) return 0
  // Sur les vantaux, les changements de teinte sont inscrits aux sommets.
  // Une seule soudure entre deux bandes étalerait la peinture sur toute la porte.
  if (/^Finition · (FFFFFF|E8C456)$|^Filet · carmillon$/.test(m.name)) return 0
  // Les sources des liseuses et les rampes du bar sont de très faible section.
  if (m.name === 'Salon · liseuses et rampes') return 0
  if (/^(Jante|Frette|Disque)/.test(m.name)) return .011
  if (/Freins|Bogie|Lacet|Caoutchouc$|Acier Panto|Bras Laque|Portee Rectifiee|Noir Mat|Salon ·/.test(m.name)) return voiture ? .035 : .015
  if (voiture) return (m.alphaMode || m.extras?.finiTGV) ? .005 : .012
  if (/Joint EPDM/.test(m.name)) return .00012
  if (/Inox|Joints|Carbone|Aluminium|Poignee|Gravures/.test(m.name)) return .003
  if (/Poste|Cabine M •|Conduite|Marchepied|Accès M|Lames|Ouïes/.test(m.name)) return .006
  if (m.extras?.finiTGV || m.alphaMode || /Optique|Lentilles|Projecteur|Pare Brise/.test(m.name)) return .00045
  return .0015
}

function lire({gl,bin}, i) {
  const a = gl.accessors[i], v = gl.bufferViews[a.bufferView]
  const type = {5126:Float32Array,5123:Uint16Array,5125:Uint32Array}[a.componentType]
  const taille = {SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
  assert(type && taille && !a.normalized && !a.sparse && (!v.byteStride || v.byteStride===taille*type.BYTES_PER_ELEMENT))
  return new type(bin.buffer,bin.byteOffset+(v.byteOffset??0)+(a.byteOffset??0),a.count*taille)
}

function transformer(modele, p, monde, materiau, voiture, nom) {
  const a = p.attributes, points = lire(modele,a.POSITION), normales = lire(modele,a.NORMAL)
  let couleur = a.COLOR_0===undefined ? null : lire(modele,a.COLOR_0)
  const uv = JSON.stringify(materiau).includes('Texture"') ? lire(modele,a.TEXCOORD_0) : null
  if(couleur?.length===points.length) couleur=Float32Array.from({length:points.length/3*4},(_,j)=>j%4===3?1:couleur[Math.floor(j/4)*3+j%4])
  assert(!couleur || couleur.length===points.length/3*4)
  assert((p.mode??4)===4 && normales.length===points.length)
  const err = /^(Levier|Biellette|Compas|Balancier|Archet) /.test(nom) ? .001 : tolerance(materiau, voiture)
  const pos=[], norm=[], aux=[], autres=uv??couleur, dim=uv?2:couleur?4:0
  const sommets = new Map(), index = new Uint32Array(points.length/3)
  const v = new Vector3(), n = new Vector3(), matrice = new Matrix3().getNormalMatrix(monde)
  for (let i=0;i<index.length;i++) {
    v.fromArray(points,3*i).applyMatrix4(monde)
    n.fromArray(normales,3*i).applyNormalMatrix(matrice)
    const k=err>=.015?2000:100000
    let cle=Math.round(v.x*k)+','+Math.round(v.y*k)+','+Math.round(v.z*k)
    if (err<.006 || uv) {
      cle+=','+Math.round(n.x*500)+','+Math.round(n.y*500)+','+Math.round(n.z*500)
      for (let j=0;j<dim;j++) cle+=','+autres[i*dim+j]
    }
    let id=sommets.get(cle)
    if (id===undefined) {
      id=sommets.size
      sommets.set(cle,id)
      pos.push(v.x,v.y,v.z)
      norm.push(n.x,n.y,n.z)
      for (let j=0;j<dim;j++) aux.push(autres[i*dim+j])
    }
    index[i]=id
  }
  let faces=p.indices===undefined?index:Uint32Array.from(lire(modele,p.indices),i=>index[i])
  if (monde.determinant()<0) for(let j=0;j<faces.length;j+=3) {
    const t=faces[j]
    faces[j]=faces[j+1]
    faces[j+1]=t
  }
  if (err && faces.length>48) {
    const cible=3*Math.floor(faces.length/3*(err>=.015 ? .035 : err>=.006 ? .10 : .25))
    const options=err>=.006?['ErrorAbsolute','Prune']:['ErrorAbsolute']
    const xyz=new Float32Array(pos)
    if (/^(Jante|Frette|Disque)/.test(materiau.name)) {
      // Ne pas effacer la table ni le boudin au passage de la voie.
      const fixes=Uint8Array.from({length:pos.length/3},(_,j)=>pos[j*3+1]<.004 ? 1 : 0)
      faces=simplifier.simplifyWithAttributes(faces,xyz,3,new Float32Array(norm),3,[.001,.001,.001],fixes,cible,err,['ErrorAbsolute'])[0]
    } else if (!voiture && (materiau.extras?.finiTGV || /Joints|Gravures/.test(materiau.name))) {
      // La pointe épouse exactement les trappes, joints et filets du capot.
      const fixes=Uint8Array.from({length:pos.length/3},(_,j)=>pos[j*3]<7.6 ? 1 : 0)
      faces=simplifier.simplifyWithAttributes(faces,xyz,3,new Float32Array(norm),3,[.0001,.0001,.0001],fixes,cible,err,options)[0]
    } else faces=simplifier.simplify(faces,xyz,3,cible,err,options)[0]
  }
  // Une soudure peut confondre deux indices d’un même triangle.
  let fin=0
  for(let i=0;i<faces.length;i+=3) {
    const a=faces[i], b=faces[i+1], c=faces[i+2]
    if(a===b || b===c || a===c)continue
    faces[fin++]=a
    faces[fin++]=b
    faces[fin++]=c
  }
  return {faces:faces.subarray(0,fin),pos,norm,aux,dim}
}

function rassembler(lot, piece) {
  const {faces,pos,norm,aux,dim}=piece, traduction=new Map()
  for (const i of faces) {
    let j=traduction.get(i)
    if (j===undefined) {
      j=lot.pos.length/3
      traduction.set(i,j)
      for(let d=0;d<3;d++) {
        lot.pos.push(pos[i*3+d])
        lot.norm.push(norm[i*3+d])
      }
      for(let d=0;d<dim;d++) lot.aux.push(aux[i*dim+d])
    }
    lot.faces.push(j)
  }
}

// Les 3 coordonnées flottantes de chaque sommet restent intactes. Les
// normales utilisent 16 bits par axe et chaque face conserve son orientation.
function compacter(gl,bin) {
  const comptes=new Map(gl.accessors.map(a=>[a.bufferView,a.count]))
  const normales=new Map(gl.meshes.flatMap(m=>m.primitives.map(p=>gl.accessors[p.attributes.NORMAL])).map(a=>[a.bufferView,a]))
  const quantif='KHR_mesh_quantization'
  gl.extensionsUsed.push(quantif)
  const blocs=[]
  let taille=0,reserve=0
  for(const [i,v] of gl.bufferViews.entries()) {
    const depart=v.byteOffset
    let b=bin.subarray(depart,depart+v.byteLength)
    v.byteOffset=taille
    const count=comptes.get(i)
    if(count && b.length>=256) {
      const normale=normales.get(i)
      let filtre
      if(normale){
        const n=new Float32Array(b.buffer,b.byteOffset,b.byteLength/4)
        const tuples=Float32Array.from({length:count*4},(_,j)=>j%4===3?0:n[(j>>>2)*3+j%4])
        b=encodeur.encodeFilterOct(tuples,count,8,16)
        filtre='OCTAHEDRAL'
      }
      const byteStride=b.length/count, mode=v.target===34963?'TRIANGLES':'ATTRIBUTES'
      const code=encodeur.encodeGltfBuffer(b,count,byteStride,mode)
      if(normale||code.length+64<b.length) {
        const copie=Buffer.alloc(b.length)
        decodeur.decodeGltfBuffer(copie,count,byteStride,code,mode,filtre)
        if(normale){
          const n=new Float32Array(bin.buffer,bin.byteOffset+depart,v.byteLength/4)
          const relu=new Int16Array(copie.buffer,copie.byteOffset,count*4)
          for(let j=0;j<count;j++){
            const ecart=Math.hypot(n[3*j]-relu[4*j]/32767,n[3*j+1]-relu[4*j+1]/32767,n[3*j+2]-relu[4*j+2]/32767)
            if(ecart>.00011||!Number.isFinite(ecart))throw Error('Normale '+i+' '+j+' '+ecart)
          }
          v.byteLength=b.length
          v.byteStride=8
          Object.assign(normale,{componentType:5122,normalized:true})
        }else if(mode==='TRIANGLES'){
          // L’encodeur peut choisir n’importe quel premier sommet de la face.
          const type=byteStride===2?Uint16Array:Uint32Array
          const a=new type(b.buffer,b.byteOffset,count),r=new type(copie.buffer,copie.byteOffset,count)
          for(let j=0;j<count;j+=3){
            const k=a[j]===r[j]?0:a[j+1]===r[j]?1:2
            assert(a[j+k]===r[j]&&a[j+(k+1)%3]===r[j+1]&&a[j+(k+2)%3]===r[j+2])
          }
        }else assert(copie.equals(b),'Décodage différent pour la vue '+i)
        const description={buffer:0,byteOffset:taille,byteLength:code.length,byteStride,count,mode}
        if(filtre)description.filter=filtre
        v.extensions={[meshopt]:description}
        v.buffer=1
        v.byteOffset=reserve
        reserve+=(b.length+3)&~3
        b=code
      }
    }
    const ajout=(-b.length)&3
    blocs.push(b,Buffer.alloc(ajout))
    taille+=b.length+ajout
  }
  gl.buffers=[{byteLength:taille}]
  if(reserve) {
    // Le second tampon décrit l’espace décompressé, sans copie dans le fichier.
    gl.buffers.push({byteLength:reserve,extensions:{[meshopt]:{fallback:true}}})
    gl.extensionsUsed.push(meshopt)
    gl.extensionsRequired=[meshopt,quantif]
  }
  return Buffer.concat(blocs,taille)
}

function construire(spec) {
  const modele=ouvrirGlb(readFileSync(source((historique?'historique/':'glb/')+spec.id+'.glb')))
  const {gl,bin}=modele, pieces=new Map(), lots=new Map()
  for (let i=0;i<=spec.cars+1;i++) for(const j of reperer(gl,spec,i,'série').maillages) pieces.set(j,i)
  for (const m of gl.materials) finition(m)
  let avant=0,appels=0
  function parcourir(i,parent) {
    const n=gl.nodes[i], monde=new Matrix4()
    assert(!n.rotation && !n.scale)
    if(n.matrix) monde.fromArray(n.matrix)
    else if(n.translation) monde.makeTranslation(...n.translation)
    monde.premultiply(parent)
    if (pieces.has(i)) for (const p of gl.meshes[n.mesh].primitives) {
      avant+=gl.accessors[p.indices??p.attributes.POSITION].count/3
      appels++
      const m=gl.materials[p.material]
      const piece=transformer(modele,p,monde,m,pieces.get(i),n.name)
      if (!piece.faces.length) continue
      const cle=p.material+'-'+piece.dim
      if (!lots.has(cle)) lots.set(cle,{m,faces:[],pos:[],norm:[],aux:[],dim:piece.dim})
      rassembler(lots.get(cle),piece)
    }
    for (const j of n.children??[]) parcourir(j,monde)
  }
  for(const i of gl.scenes[gl.scene??0].nodes) parcourir(i,new Matrix4())
  const sortie={asset:{...gl.asset},scene:0,scenes:[{name:spec.name+' '+spec.number,nodes:[]}],
    nodes:[],meshes:[],materials:[],images:[],textures:[],samplers:[],accessors:[],bufferViews:[]}
  const blocs=[]
  let taille=0
  function ajouter(b,target) {
    const i=sortie.bufferViews.push({buffer:0,byteOffset:taille,byteLength:b.byteLength,target})-1
    blocs.push(Buffer.from(b.buffer,b.byteOffset,b.byteLength))
    const ajout=(-b.byteLength)&3
    if(ajout) blocs.push(Buffer.alloc(ajout))
    taille+=b.byteLength+ajout
    return i
  }
  function lier(table,fn) {
    const ids=new Map()
    return i=>{
      if(!ids.has(i)) ids.set(i,sortie[table].push(fn(gl[table][i]))-1)
      return ids.get(i)
    }
  }
  const image=lier('images',im=>{
    const v=gl.bufferViews[im.bufferView], debut=v.byteOffset??0
    return {...im,bufferView:ajouter(bin.subarray(debut,debut+v.byteLength))}
  })
  const filtre=lier('samplers',s=>s)
  const texture=lier('textures',t=>({...t,source:image(t.source),sampler:t.sampler===undefined?undefined:filtre(t.sampler)}))
  const extensions=new Set()
  function copier(v,cle='') {
    if(!v || typeof v!=='object' || Array.isArray(v))return v
    if (v.extensions) for(const ext of Object.keys(v.extensions)) extensions.add(ext)
    if(cle.endsWith('Texture'))return {...v,index:texture(v.index)}
    return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,copier(x,k)]))
  }
  function acces(data,dimension,proprietes={}) {
    const bufferView=ajouter(data,dimension===1?34963:34962)
    const componentType=data instanceof Float32Array?5126:data instanceof Uint32Array?5125:data instanceof Uint16Array?5123:5121
    return sortie.accessors.push({bufferView,componentType,count:data.length/dimension,
      type:dimension===1?'SCALAR':'VEC'+dimension,...proprietes})-1
  }
  let triangles=0,sommets=0
  for (const {m,pos,norm,aux,faces,dim} of lots.values()) {
    const points=new Float32Array(pos)
    const min=[Infinity,Infinity,Infinity], max=min.map(v=>-v)
    for (let j=0;j<points.length;j++) {
      const k=j%3
      min[k]=Math.min(min[k],points[j])
      max[k]=Math.max(max[k],points[j])
    }
    const attributes={POSITION:acces(points,3,{min,max}),NORMAL:acces(new Float32Array(norm),3)}
    if(dim===4) attributes.COLOR_0=acces(Uint8Array.from(aux,x=>Math.round(Math.max(0,Math.min(x,1))*255)),4,{normalized:true})
    if(dim===2) attributes.TEXCOORD_0=acces(new Float32Array(aux),2)
    const indices=acces(pos.length/3<65535?new Uint16Array(faces):new Uint32Array(faces),1)
    const material=sortie.materials.push(copier(m))-1
    const mesh=sortie.meshes.push({primitives:[{attributes,indices,material}]})-1
    sortie.scenes[0].nodes.push(sortie.nodes.push({mesh,name:m.name})-1)
    triangles+=faces.length/3
    sommets+=pos.length/3

  }
  if(!sortie.samplers.length) delete sortie.samplers
  sortie.extensionsUsed=[...extensions].sort()
  const brut=Buffer.concat(blocs,taille)
  controler({gl:sortie,bin:brut},spec)
  const compact=compacter(sortie,brut)
  taille=compact.length
  const json=Buffer.from(JSON.stringify(sortie))
  const fin=Buffer.alloc((-json.length)&3,32)
  const longueur=json.length+fin.length
  const entete=Buffer.alloc(20), binaire=Buffer.alloc(8)
  entete.write('glTF')
  entete.writeUInt32LE(2,4)
  entete.writeUInt32LE(longueur+taille+28,8)
  entete.writeUInt32LE(longueur,12)
  entete.write('JSON',16)
  binaire.writeUInt32LE(taille)
  binaire.write('BIN',4)
  const glb=Buffer.concat([entete,json,fin,binaire,compact])
  console.log(spec.id,glb.length,'octets,',avant,'→',triangles,'triangles,',sommets,'sommets,',appels,'→',lots.size,'primitives')
  return glb
}

function controler(modele,spec) {
  const {gl}=modele
  let nez=Infinity, fin=-Infinity
  for(const {primitives} of gl.meshes)for(const p of primitives) {
    const a=gl.accessors[p.attributes.POSITION], indices=lire(modele,p.indices)
    assert(indices.length && indices.length%3===0 && indices.every(i=>i<a.count))
    assert(lire(modele,p.attributes.POSITION).every(Number.isFinite))
    for (const i of Object.values(p.attributes)) assert.equal(gl.accessors[i].count,a.count)
    const n=lire(modele,p.attributes.NORMAL)
    for(let i=0;i<n.length;i+=3) assert(Math.abs(Math.hypot(n[i],n[i+1],n[i+2])-1)<.0005)
    nez=Math.min(nez,a.min[0])
    fin=Math.max(fin,a.max[0])
  }
  // Le repère x=0 est celui de la rame, y compris les petites saillies.
  assert(Math.abs(nez)<.1 && Math.abs(fin-spec.length)<.2)
  assert(gl.materials.some(m=>/Identite front|Marquage sncf/.test(m.name) && m.pbrMetallicRoughness.baseColorTexture))
  assert(gl.materials.some(m=>/Vitrage|Verre Cabine/.test(m.name) && m.alphaMode==='BLEND'))
}

let taille=0, gzip=0
if (!mode) mkdirSync(dossier,{recursive:true})
for (const id of selection) {
  const cible=join(dossier,id+'.glb'), glb=construire(catalogue[id])
  taille+=glb.length
  gzip+=poidsWeb(glb)
  if(mode) assert(glb.equals(readFileSync(cible)),id+' à régénérer')
  else writeFileSync(cible,glb,{flag:'wx'})
}
console.log('Total',taille,'octets, avec gzip niveau 5',gzip,'octets')
