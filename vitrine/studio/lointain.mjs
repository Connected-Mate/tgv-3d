// Complément de l’aperçu M1 + R01 + R02, dans le même repère métrique.
// Appeler une fois après preparer(groupe,true,fiche), avant de déplacer le groupe.
// Le GLB de forge/apercus.mjs regroupe les triangles par matière, en coordonnées rame.
import * as T from 'three'

// À cette distance, conserver les couleurs par sommet et trois familles PBR.
// Le verre est teinté et opaque pour masquer l’absence de mobilier derrière les baies.
function finitions(groupe){
  const trouver=motif=>groupe.children.find(o=>motif.test(o.material?.name))?.material
  const tole=trouver(/^(Blanc Ceramique|Finition · (C5C9CE|B7BDC3))$/).clone()
  const verre=trouver(/^(Baie Inoui|Vitrage · baie voyageurs)$/).clone()
  verre.transparent=false
  verre.depthWrite=true
  verre.opacity=1
  const mat=new T.MeshStandardMaterial({roughness:.57,metalness:.27})
  const palette={tole,verre,mat}
  for(const [nom,m] of Object.entries(palette)){
    m.name='Lointain · '+nom
    m.side=T.DoubleSide
    m.vertexColors=true
    m.color.setScalar(1)
  }
  return palette
}

// Souder les sommets proches, sans déplacer le profil sur une grille.
// Chaque cellule conserve la position d’un vrai sommet, chaque face sa teinte.
function lot(){
  const pos=[],norm=[],couleur=[],indices=[]
  function serie(geo,m,pas){
    const {position:p,normal:n,color:c}=geo.attributes
    const cellules=new Map(),remap=new Uint32Array(p.count)
    const {r,g,b}=m.color
    const echelle=1/pas
    // Les trois coordonnées restent dans des cases distinctes du nombre entier.
    function sommet(i){
      if(remap[i])return remap[i]-1
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
      const cle=(Math.round(x*echelle)*1024+Math.round(y*echelle))*1024+Math.round(z*echelle)
      let j=cellules.get(cle)
      if(j===undefined){
        j=pos.length/3
        cellules.set(cle,j)
        pos.push(x,y,z)
        norm.push(n.getX(i),n.getY(i),n.getZ(i))
        if(c)couleur.push(r*c.getX(i),g*c.getY(i),b*c.getZ(i))
        else couleur.push(r,g,b)
      }
      remap[i]=j+1
      return j
    }
    return (a,b,c)=>{
      a=sommet(a);b=sommet(b);c=sommet(c)
      if(a!==b&&a!==c&&b!==c)indices.push(a,b,c)
    }
  }
  function panneau(x1,x2,y1,y2,teinte,z=1.491){
    const {r,g,b}=new T.Color(teinte)
    for(const s of [-1,1]){
      const base=pos.length/3
      for(const y of [y1,y2])for(const x of s>0?[x1,x2]:[x2,x1]){
        pos.push(x,y,s*z)
        norm.push(0,0,s)
        couleur.push(r,g,b)
      }
      indices.push(base,base+1,base+2,base+2,base+1,base+3)
    }
  }
  function finir(){
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('normal',new T.Int16BufferAttribute(norm.map(v=>Math.round(v*32767)),3,true))
    geo.setAttribute('color',new T.Uint8BufferAttribute(couleur.map(v=>Math.round(v*255)),3,true))
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    return geo
  }
  return {serie,finir,panneau}
}

function extraire(groupe,fiche){
  const [,{x:debut},{x:fin}]=fiche.caisses
  const lots={voiture:{},liaison:{},queue:{},doublure:{}}
  for(const {geometry:geo,material:m} of groupe.children){
    if(!geo?.index||!m?.color||m.map)continue
    const nom=m.name
    if(/^(Palier|Porte · (?!joint)|Couronne|Salon|Profilé inox|Optique|Conduite|Poste|Cabine|Joint EPDM|Lentilles|Projecteur|Isolant|Dioptre|Support |Axes |Disque|Freins|Gravures|Poignee|Lames|Revers|Pavillon • lames|Portee|Noir Mat|Caoutchouc$)/.test(nom))continue
    const roues=/^(Jante ·|Bogie ·)/.test(nom)
    const soufflet=/^(Métal · 603825|Finition · (1D1D23|30333A)|Caoutchouc ·)/.test(nom)
    const doublure=nom==='Doublure EPDM'
    const detail=/^(Joints|Inox$|Aluminium|Bras Laque|Acier Panto)/.test(nom)
    const capteur=/^(Bras Laque|Acier Panto|Alu Captage|Cuivre Patine|Noir Mat|Portee)/.test(nom)
    // Les bogies et les soufflets des séries antérieures au M chevauchent la coupe.
    const marge=roues?2.2:soufflet ? .5 : 0
    const type=m.transparent?'verre':m.clearcoat&&!roues?'tole':'mat'
    const p=geo.attributes.position,idx=geo.index.array
    const dessiner={}
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2]
      const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
      let piece
      if(doublure)piece=x>debut-.1?'doublure':'queue'
      else if(x<debut-marge)piece='queue'
      else if(roues||soufflet){
        if(x<fin-marge)continue // le bogie R02/R03 est déjà dans le GLB
        piece='liaison'
      }else piece='voiture'
      const moteur=x<fiche.power-.5
      // Sur M1 le pantographe est levé. N’en garder que le socle côté M2.
      if(moteur&&capteur&&p.getY(a)>2)continue
      const cle=moteur?'motrice':piece
      if(!dessiner[cle]){
        const jeu=lots[piece][type]??=lot()
        const pas=moteur ? (detail ? .2 : .13) : roues ? .12 : piece==='queue' ? .042 : .022
        dessiner[cle]=jeu.serie(geo,m,pas)
      }
      dessiner[cle](a,b,c)
    }
  }
  // Doubler les flancs derrière les baies et les trappes pour éviter les
  // fuites de ciel entre panneaux simplifiés. Le soubassement reste ouvert.
  lots.voiture.mat.panneau(debut+.16,fin-.16,1.14,3.2,0x1c2128,1.1)
  lots.queue.mat.panneau(4.5,fiche.power-.16,1.12,3.2,0x1c2128,1.1)
  lots.queue.mat.panneau(fiche.power+.16,debut-.16,1.14,3.2,0x1c2128,1.1)
  return lots
}

function ajouter(groupe,nom,lots,palette,poses){
  for(const [type,jeu] of Object.entries(lots)){
    const geo=jeu.finir(),m=palette[type]
    // Trois voitures au maximum par sphère de visibilité.
    for(let i=0;i<poses.length;i+=3){
      const tranche=poses.slice(i,i+3)
      const o=tranche.length===1?new T.Mesh(geo,m):new T.InstancedMesh(geo,m,tranche.length)
      if(o.isInstancedMesh){
        tranche.forEach((mat,j)=>o.setMatrixAt(j,mat))
        o.computeBoundingSphere()
      }else{
        o.matrixAutoUpdate=false
        o.matrix.copy(tranche[0])
      }
      o.name=nom+' · '+type+' '+(i+1)
      o.frustumCulled=true
      groupe.add(o)
    }
  }
}

export function prolonger(groupe,fiche){
  const present=groupe.getObjectByName('R03 à M2')
  if(present)return present
  const fin=new T.Group()
  fin.name='R03 à M2'
  const palette=finitions(groupe)
  const {voiture,liaison,queue,doublure}=extraire(groupe,fiche)
  const ref=fiche.caisses[1],inter=fiche.caisses.slice(2,-1)
  const sens=c=>c.porte>c.center
  const avancer=x=>new T.Matrix4().makeTranslation(x,0,0)
  const retourner=x=>new T.Matrix4().makeRotationY(Math.PI).setPosition(x,0,0)
  ajouter(fin,'Remorques',voiture,palette,inter.map(c=>
    c.porte===undefined||sens(c)===sens(ref)?avancer(c.x-ref.x):retourner(c.center+ref.center)))
  // Le bar des Duplex et Océane n’a ni porte ni baies basses. Reprendre
  // les cotes des panneaux 292A30 et du bandeau C60E3B des GLB complets.
  const bar=inter.find(c=>c.porte===undefined)
  if(bar){
    const tole=lot(),porte=ref.porte-ref.center
    tole.panneau(-7.51,7.41,1.145,2.777,0x292a30)
    tole.panneau(-4.814,4.813,2.777,2.895,0xc60e3b)
    tole.panneau(4.813,porte+.72,2.777,2.895,0xc60e3b)
    tole.panneau(porte-.72,porte+.72,.5,1.145,0x515663)
    ajouter(fin,'Bar',{tole},palette,[avancer(bar.center)])
  }
  ajouter(fin,'Articulations',liaison,palette,inter.map(c=>avancer(c.x-ref.x)))
  ajouter(fin,'Doublures',doublure,palette,fiche.caisses.slice(2).map(c=>avancer(c.x-ref.x)))
  ajouter(fin,'Remorque terminale et motrice',queue,palette,[retourner(fiche.length)])
  groupe.add(fin)
  return fin
}
