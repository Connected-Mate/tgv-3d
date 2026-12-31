import {Box3,Triangle,Vector3} from 'three'

// Tester le trajet de l'objectif, y compris lorsque la molette pointe
// hors du centre. Les maillages originaux restent présents lorsque le
// rendu les masque au profit d'instances, et suivent les portes mobiles.
const objets=new WeakMap(),groupes=new WeakMap()
function pieces(rame){
  if(objets.has(rame))return objets.get(rame)
  const liste=[]
  rame.traverse(o=>{
    if(!o.isMesh||o.isInstancedMesh||!o.geometry.attributes.position)return
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
    liste.push({o,monde:o.matrixWorld.clone(),boite:o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld)})
  })
  objets.set(rame,liste)
  return liste
}

const point=new Vector3()
function lire(g,i,v){
  return v.fromBufferAttribute(g.attributes.position,g.index?g.index.getX(i):i)
}

// La plupart des triangles voisins dans le fichier sont sur le même organe.
// Construire les boîtes à la première approche de la pièce et les partager
// entre les copies de la géométrie, sans modifier ni dupliquer les indices.
function blocs(g){
  if(groupes.has(g))return groupes.get(g)
  const n=g.index?.count??g.attributes.position.count,liste=[]
  const pas=32*3
  for(let i=0;i<n;i+=pas){
    const fin=Math.min(i+pas,n),boite=new Box3()
    for(let k=i;k<fin;k++)boite.expandByPoint(lire(g,k,point))
    liste.push({i,fin,boite})
  }
  groupes.set(g,liste)
  return liste
}

const face=new Triangle(),ecart=new Vector3(),centre=new Vector3()
// Avancer une sphère jusqu'au plan d'appui du point le plus proche.
// Un triangle étant convexe, ce pas ne peut dépasser le premier contact.
// Au droit d'une arête, recalculer le point d'appui après chaque pas.
function contact(depart,axe,fin,rayon){
  let t=0
  for(let k=0;k<6;k++){
    centre.copy(depart).addScaledVector(axe,t)
    face.closestPointToPoint(centre,ecart).sub(centre)
    const avance=axe.dot(ecart)
    if(!(avance>1e-10))return fin
    const d=ecart.length()
    if(d<=rayon+.00001)return t
    t+=(d-rayon)*d/avance
    if(t>=fin)return fin
  }
  return t
}

const axe=new Vector3(),trajet=new Box3(),boite=new Box3()
export function approche(rame,depart,arrivee,rayon){
  const distance=axe.subVectors(arrivee,depart).length()
  if(!rame||distance<1e-8)return 1
  axe.divideScalar(distance)
  trajet.makeEmpty().expandByPoint(depart).expandByPoint(arrivee).expandByScalar(rayon)
  // De près en loin. Un grand saut au travers du train s'arrête dès
  // le premier panneau et ne charge pas les détails des autres caisses.
  const proches=[]
  for(const piece of pieces(rame)){
    const {o,monde,boite}=piece
    if(!monde.equals(o.matrixWorld)){
      monde.copy(o.matrixWorld)
      boite.copy(o.geometry.boundingBox).applyMatrix4(monde)
    }
    if(!boite.intersectsBox(trajet))continue
    piece.distance=boite.distanceToPoint(depart)
    proches.push(piece)
  }
  proches.sort((a,b)=>a.distance-b.distance)
  let fin=distance
  for(const piece of proches){
    if(piece.distance>fin+rayon)break
    const g=piece.o.geometry,m=piece.monde
    for(const bloc of blocs(g)){
      if(!boite.copy(bloc.boite).applyMatrix4(m).intersectsBox(trajet))continue
      for(let j=bloc.i;j<bloc.fin;j+=3){
        lire(g,j,face.a).applyMatrix4(m)
        lire(g,j+1,face.b).applyMatrix4(m)
        lire(g,j+2,face.c).applyMatrix4(m)
        boite.makeEmpty().expandByPoint(face.a).expandByPoint(face.b).expandByPoint(face.c)
        if(!boite.intersectsBox(trajet))continue
        const t=contact(depart,axe,fin,rayon)
        if(!t)return 0
        if(t<fin){
          fin=t
          point.copy(depart).addScaledVector(axe,fin)
          trajet.makeEmpty().expandByPoint(depart).expandByPoint(point).expandByScalar(rayon)
        }
      }
    }
  }
  return fin/distance
}
