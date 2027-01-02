// node --test tests/baies-distantes.test.mjs
// Lire les géométries réelles des deux GLB. Les images des marquages se
// comparent octet par octet, sans moteur de rendu ni rasterisation.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'

const racine=new URL('../',import.meta.url)
const studio=id=>new URL('vitrine/studio/modeles/'+id+'.glb',racine)
const {Box3,Matrix4,Vector3}=await import(new URL('vitrine/three/three.core.min.js',racine))
const {MeshoptDecoder}=await import(new URL('vitrine/three/libs/meshopt_decoder.module.js',racine))
const {rameHistorique}=await import(new URL('vitrine/studio/chronologie.mjs',racine))
const catalogue=JSON.parse(readFileSync(new URL('vitrine/collection.json',racine)))
await MeshoptDecoder.ready

// Décoder seulement les attributs utiles. Une tête de siège est réutilisée
// en plusieurs exemplaires dans les originaux, chacun avec sa propre matrice.
function ouvrir(url){
  const b=readFileSync(url),fin=20+b.readUInt32LE(12)
  const g=JSON.parse(b.subarray(20,fin)),bin=b.subarray(fin+8),cache=new Map()
  function octets(v){return bin.subarray(v.byteOffset??0,(v.byteOffset??0)+v.byteLength)}
  function tableau(i){
    if(cache.has(i))return cache.get(i)
    const a=g.accessors[i],v=g.bufferViews[a.bufferView],e=v.extensions?.EXT_meshopt_compression
    const type={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType]
    const dim={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
    assert.ok(!a.sparse&&(!v.byteStride||v.byteStride===dim*type.BYTES_PER_ELEMENT))
    const data=e?new Uint8Array(e.count*e.byteStride):octets(v)
    if(e)MeshoptDecoder.decodeGltfBuffer(data,e.count,e.byteStride,octets(e),e.mode,e.filter)
    const t=new type(data.buffer,data.byteOffset+(a.byteOffset??0),dim*a.count)
    cache.set(i,t)
    return t
  }
  function image(mat){
    const t=mat.pbrMetallicRoughness.baseColorTexture
    return t&&octets(g.bufferViews[g.images[g.textures[t.index].source].bufferView])
  }
  function parcourir(regle,action){
    function visite(i,parent){
      const o=g.nodes[i],m=new Matrix4()
      assert.ok(!o.rotation&&!o.scale)
      if(o.matrix)m.fromArray(o.matrix)
      else if(o.translation)m.makeTranslation(...o.translation)
      m.premultiply(parent)
      for(const p of g.meshes[o.mesh]?.primitives??[]){
        const mat=g.materials[p.material]
        if(!regle.test(mat.name))continue
        const xyz=tableau(p.attributes.POSITION)
        const indices=p.indices===undefined?Uint32Array.from({length:xyz.length/3},(_,k)=>k):tableau(p.indices)
        action(mat,xyz,indices,m,p.attributes,o.name)
      }
      for(const j of o.children??[])visite(j,m)
    }
    for(const i of g.scenes[g.scene??0].nodes)visite(i,new Matrix4())
  }
  return {parcourir,tableau,image}
}

function voiture(f,x){return f.caisses.find(v=>Math.abs(x-v.center)<v.length/2)}
function baies(obj,f){
  const groupes={},a=new Vector3(),b=new Vector3(),c=new Vector3()
  obj.parcourir(/^(Vitrage · baie voyageurs|Baie Inoui)$/,(mat,xyz,I,m)=>{
    assert.equal(mat.alphaMode,'BLEND')
    const alpha=mat.pbrMetallicRoughness.baseColorFactor[3]
    assert.ok(alpha>.65&&alpha<.73)
    for(let i=0;i<I.length;i+=3){
      a.fromArray(xyz,3*I[i]).applyMatrix4(m)
      b.fromArray(xyz,3*I[i+1]).applyMatrix4(m)
      c.fromArray(xyz,3*I[i+2]).applyMatrix4(m)
      const r=voiture(f,(a.x+b.x+c.x)/3)
      assert.ok(r,'Vitrage voyageurs hors caisse')
      const cote=Math.sign(a.z+b.z+c.z),haut=(a.y+b.y+c.y)/3>2.75
      const cle=[r.n,cote,+haut].join('/')
      const aire=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))*.5
      // Les diagonales détectent une découpe différente des angles arrondis.
      const limites=[]
      for(const proj of [p=>p.x-r.x,p=>p.y,p=>p.z,p=>p.x+p.y,p=>p.x-p.y]){
        const u=proj(a),v=proj(b),w=proj(c)
        limites.push(Math.min(u,v,w),Math.max(u,v,w))
      }
      ;(groupes[cle]??=[]).push({limites,aire})
    }
  })
  for(const [cle,triangles] of Object.entries(groupes)){
    const plages=groupes[cle]=[]
    for(const t of triangles.sort((a,b)=>a.limites[0]-b.limites[0])){
      const p=plages.at(-1)
      if(!p||t.limites[0]>p.limites[1]+.00001){plages.push(t);continue}
      for(let j=0;j<p.limites.length;j++)
        p.limites[j]=(j%2?Math.max:Math.min)(p.limites[j],t.limites[j])
      p.aire+=t.aire
    }
  }
  return groupes
}

// Largeur de baie et limites verticales de la voiture-bar en mm.
const cotes={
  432:[3346,3578],465:[1904,2576],600:[2854,3134],605:[3136,3844],
  683:[1514,2173],840:[1889,2511],1265:[3071,3649],1496:[3093,3877],
  1531:[2276,2546],1558:[2780,3072],1565:[1877,2549],1605:[1889,2511],
  1780:[1278,1824],1791:[3071,3649]
}
// Relevé R4 en mm depuis la face amont de chaque caisse. Chaque ligne est
// lue dans le sens M1 vers M2, sans inverser la face opposée.
function attendu(id,s){
  if(id==='m')return [[4055,6837,8979,11121],[1535,6837,8979,11121,13263,15405]]
  if(id==='patrick')return [[8094,9856,12010,14164,15844],s>0?[1665,2814,3820,4968,5974]:[]]
  if(id==='duplex'||id==='oceane'){
    const c=id==='oceane'?11827:11676
    return [[],s<0?[1305,3322,5960,c-3069,c-1023,c+1023,c+3069,c+5115]:
      [3322,5960,c+1023,c+3069,c+(id==='oceane'?4945:5115)]]
  }
  if(id==='reseau'){
    const haut=s<0?[4550,6717,8884,11051]:[8884,11051]
    return [[2856,...haut,13218,15385],haut]
  }
  const haut=s>0?[7649,9816,11983,14150]:[7649,9816]
  return [[3315,5482,...haut,15844],haut]
}
function verifierBaies(source,compact,f){
  const ref=baies(source,f),apercu=baies(compact,f)
  assert.deepEqual(Object.keys(apercu).sort(),Object.keys(ref).sort())
  for(const s of [-1,1])for(const [h,axes] of attendu(f.id,s).entries()){
    const k=[4,s,h].join('/'),rang=ref[k]??[]
    assert.deepEqual(rang.map(({limites:[x,y]})=>Math.round((x+y)*500)),axes,'R'+k)
    for(const {limites:[x0,x1,y0,y1]} of rang){
      const mm=v=>Math.round(v*1000)
      assert.deepEqual([mm(y0),mm(y1)],cotes[mm(x1-x0)],'Hauteur R'+k)
    }
  }
  for(const [k,rang] of Object.entries(ref)){
    assert.equal(apercu[k].length,rang.length,'Nombre de baies R'+k)
    for(const [i,t] of rang.entries()){
      const q=apercu[k][i],nom='R'+k+' baie '+(i+1)
      const ecart=t.limites.map((v,j)=>Math.abs(q.limites[j]-v))
      assert.ok(ecart.every((d,j)=>d<(j<2?.006:j<4?.003:j<6?.001:.018)),nom+' contour XYZ et diagonales')
      assert.ok(Math.abs(q.aire/t.aire-1)<.025,nom+' surface projetée')
    }
  }
}

// L'impression, ses coordonnées UV et sa pose doivent survivre au soudage
// des maillages. Ne pas dépendre de l'ordre des indices après compression.
function marquages(obj,f){
  const groupes=new Map(),v=new Vector3()
  obj.parcourir(/^(Marquage|Identite)/,(mat,xyz,I,m,a)=>{
    const uv=a.TEXCOORD_0===undefined?null:obj.tableau(a.TEXCOORD_0)
    for(const i of I){
      v.fromArray(xyz,i*3).applyMatrix4(m)
      const r=voiture(f,v.x)
      if(!r)continue
      const k=[r.n,Math.sign(v.z),mat.name].join('/')
      if(!groupes.has(k))groupes.set(k,{image:obj.image(mat),points:[]})
      const valeurs=[v.x,v.y,v.z,uv?.[2*i]??-1,uv?.[2*i+1]??-1]
      groupes.get(k).points.push(valeurs.map(x=>Math.round(Math.fround(x)*1e4)).join(','))
    }
  })
  return groupes
}
function verifierMarquages(source,compact,f){
  const ref=marquages(source,f),apercu=marquages(compact,f)
  assert.deepEqual([...apercu.keys()].sort(),[...ref.keys()].sort())
  for(const [k,{image,points}] of ref){
    const t=apercu.get(k)
    assert.ok(image?image.equals(t.image):!t.image,'Image R'+k)
    assert.deepEqual(t.points.sort(),points.sort(),'Pose et UV R'+k)
  }
  for(const {n} of f.caisses)for(const s of [-1,1]){
    const cles=[...ref.keys()].filter(k=>k.startsWith(n+'/'+s+'/'))
    const texte=cles.join(' ')
    const plaque=f.id==='m'?'Identite Remorque':f.id==='patrick'?'Plaque Sud-Est '+n:
      f.id==='argent'?'Plaque Atlantique '+n:n===4?'Bar':' R'+n+' '
    assert.ok(texte.toLowerCase().includes(plaque.toLowerCase()),plaque+' face '+s)
    if(n===4&&f.id!=='m')assert.match(texte,/\bbar\b/i)
    if(catalogue[f.id]&&f.id!=='m')assert.equal(/Marquage inoui/.test(texte),n%2===0,'Signature R'+n)
  }
}

// Une rampe étroite peut disparaître sous la tolérance d'un dossier.
// Comparer chaque triangle des lampes de R1 à la dernière remorque,
// y compris les petites liseuses latérales. Les faces sont doubles.
// Le soudage peut réordonner les indices et les sommets.
function eclairage(obj,f){
  const groupes=f.caisses.map(()=>[]),v=new Vector3()
  let emission
  obj.parcourir(/^Salon · liseuses et rampes$/,(mat,xyz,I,m)=>{
    const force=mat.extensions?.KHR_materials_emissive_strength?.emissiveStrength??1
    const couleur=mat.emissiveFactor?.map(x=>x*force)
    assert.ok(couleur?.some(x=>x>0)&&mat.doubleSided,'Lampe éteinte ou masquée')
    if(emission)assert.deepEqual(couleur,emission)
    emission=couleur
    const coins=[]
    for(let i=0;i<xyz.length;i+=3){
      v.fromArray(xyz,i).applyMatrix4(m)
      coins.push([v.x,v.y,v.z].map(x=>Math.round(Math.fround(x)*1e4)).join(','))
    }
    for(let j=0;j<I.length;j+=3){
      const x=v.fromArray(xyz,3*I[j]).applyMatrix4(m).x
      const r=voiture(f,x)
      assert.ok(r,'Lampe hors caisse')
      groupes[r.n-1].push([coins[I[j]],coins[I[j+1]],coins[I[j+2]]].sort().join('/'))
    }
  })
  return {groupes,emission}
}
function verifierLampes(source,compact,f){
  const ref=eclairage(source,f),apercu=eclairage(compact,f)
  assert.deepEqual(apercu.emission,ref.emission,'Couleur et intensité des liseuses')
  for(const [i,zone] of ref.groupes.entries()){
    const cible=apercu.groupes[i],nom='Liseuses et rampes de R'+(i+1)
    assert.ok(zone.length,nom+' absentes de la référence')
    assert.equal(cible.length,zone.length,nom+' nombre de triangles')
    zone.sort()
    cible.sort()
    assert.ok(zone.every((t,k)=>t===cible[k]),nom+' géométrie à 0,1 mm')
  }
}

// Les carrés voyageurs des R4 à un niveau font partie de la référence.
// N'ajouter aucune rangée fictive dans les locaux de service.
const places={
  duplex:[61,60,60,0,76,80,80,92],oceane:[60,64,72,0,88,88,88,94],
  m:[60,60,50,0,80,80,80,80,80],reseau:[36,39,39,10,52,52,52,68],
  atlantique:[44,36,36,10,52,52,52,52,52,68],patrick:[35,38,38,35,60,60,60,60],
  argent:[44,36,36,0,60,60,60,56,56,77]
}
function cle(v){
  const mm=x=>Math.round(Math.fround(x)*1000)
  return mm(v.x)*1e8+mm(v.y)*1e4+mm(v.z)
}
function mobilier(obj,f,points=null){
  const sommets=points??new Set(),accessibles=[],rangees={}
  const v=new Vector3(),sieges=f.caisses.map(()=>0),r4=f.caisses[3],bar=new Set()
  obj.parcourir(/^Salon · sous les baies$/,(mat,xyz,I,m,a,nom)=>{
    assert.ok(a.COLOR_0!==undefined,'Mobilier sans couleurs')
    if(nom.startsWith('Têtières')){
      const r=voiture(f,v.setFromMatrixPosition(m).x),boite=new Box3()
      const x=Math.round((v.x-r.x)*1000)
      if(r.n===4)rangees[x]=(rangees[x]??0)+1
      if(f.id==='m'&&r.n===3&&v.y<2)accessibles.push(x)
      for(let j=0;j<xyz.length;j+=3){
        v.fromArray(xyz,j).applyMatrix4(m)
        if(points.has(cle(v)))boite.expandByPoint(v)
      }
      const d=boite.getSize(v)
      assert.ok(d.y>.60&&d.z>.39,'Dossier absent ou incomplet en R'+r.n)
      sieges[r.n-1]++
      return
    }
    for(const i of I){
      v.fromArray(xyz,3*i).applyMatrix4(m)
      if(!points)sommets.add(cle(v))
      const x=v.x-r4.x
      if(x<0||x>r4.length)continue
      if(Math.abs(v.z)<.87)bar.add([Math.floor(x),+(v.y>2.75),Math.sign(v.z)].join('/'))
    }
  })
  return {sieges,bar,sommets,accessibles,rangees}
}

for(const id in places)test(id+' · baies, marquages, sièges, bar et éclairage des remorques',()=>{
  const f=catalogue[id]??rameHistorique(id,catalogue)
  const source=ouvrir(new URL((catalogue[id]?'glb/':'historique/')+id+'.glb',racine))
  const compact=ouvrir(studio(id))
  verifierBaies(source,compact,f)
  verifierMarquages(source,compact,f)
  const apercu=mobilier(compact,f),ref=mobilier(source,f,apercu.sommets)
  assert.deepEqual(ref.sieges,places[id])
  if(id==='m')assert.deepEqual(ref.accessibles.sort((a,b)=>a-b),[10262,10262,10262,11720,11720,11720])
  const rangees={
    atlantique:{2634:1,3996:1,4801:4,6163:4},
    reseau:{12537:4,13899:4,14704:1,16066:1},
    patrick:{7542:3,8392:4,9242:4,10092:4,10942:4,12496:4,13346:4,14196:4,15046:4}
  }
  assert.deepEqual(ref.rangees,rangees[id]??{},'Carrés et rangées voyageurs en R4')
  assert.ok(ref.bar.size>40&&[...ref.bar].filter(k=>apercu.bar.has(k)).length>=.9*ref.bar.size,'Agencement R4')
  verifierLampes(source,compact,f)
})
