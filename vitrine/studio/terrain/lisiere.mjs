// Le sous-bois au-delà des premiers arbres reste en volume. Réutiliser les
// trois matières et les rameaux du feuillu. Aucun panorama sur les rames.
import * as T from 'three'
import {hauteur} from './accotements.mjs'

const sin=Math.sin,cos=Math.cos
function houppier(source){
  // Dans feuillu.glb, neuf sommets par brindille dessinent quatre carrés.
  // À plus de 45 m, deux triangles suffisent à restituer sa courbure.
  const {position:p,normal:n,uv:t}=source.attributes
  if(p.count%9||source.index.count!==p.count/9*24)return source
  const xyz=[],normales=[],uv=[],faces=[]
  for(let i=0;i<p.count;i+=18){
    const j=i+4,b=xyz.length/3
    for(const k of [i,i+2,i+6,i+8]){
      // Conserver l’aire de feuillage projetée en espaçant les rameaux.
      xyz.push(1.397*p.getX(k)-.397*p.getX(j),1.397*p.getY(k)-.397*p.getY(j),
        1.397*p.getZ(k)-.397*p.getZ(j))
      normales.push(n.getX(k),n.getY(k),n.getZ(k))
      uv.push(t.getX(k),t.getY(k))
    }
    faces.push(b,b+1,b+3,b,b+3,b+2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(normales,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(faces)
  geo.computeBoundingSphere()
  return geo
}

function ramure(source,pas){
  // Conserver un des vrais sommets à chaque bifurcation, avec sa normale
  // et ses UV. Partager les attributs du GLB, seul l’index est distinct.
  const p=source.attributes.position
  const groupe=new Map(),table=new Uint32Array(p.count),faces=[]
  for(let i=0;i<p.count;i++){
    const cle=Math.floor(p.getX(i)/pas)+256*Math.floor(p.getY(i)/pas)+65536*Math.floor(p.getZ(i)/pas)
    if(!groupe.has(cle))groupe.set(cle,i)
    table[i]=groupe.get(cle)
  }
  const index=source.index.array
  for(let i=0;i<index.length;i+=3){
    const a=table[index[i]],b=table[index[i+1]],c=table[index[i+2]]
    if(a!==b&&b!==c&&a!==c)faces.push(a,b,c)
  }
  const geo=new T.BufferGeometry()
  for(const [nom,donnees]of Object.entries(source.attributes))geo.setAttribute(nom,donnees)
  geo.setIndex(faces)
  geo.computeBoundingSphere()
  return geo
}

export function clairiere(){
  const ligne=[]
  let etat=8351297
  const r=()=>(etat=Math.imul(etat,1664525)+1013904223>>>0)/4294967296
  for(const rive of [-1,1]){
    for(let x=rive<0?49.2:59.6;x<243;x+=6.8+7.13*r()){
      const z=rive*(10.2+5.25*r()+1.37*cos(.11*x))
      const s=1.62+1.67*r(),angle=6.28*r()
      ligne.push([x,z,s*(.94+.28*r()),s*(.92+.19*r()),angle,false])
      // De courts bouquets émergent du fossé. Ils interrompent la vue
      // sur les pieds des grands arbres sans empiéter sur le ballast.
      if(r()>.36){
        const h=.63+.9*r()
        ligne.push([x-3.1+2.56*r(),rive*(7.4+3.1*r()),1.39*h,h,6.28*r(),true])
      }
    }
  }
  return ligne
}

export function futaie(source){
  const groupe=new T.Group(),plants=clairiere()
  groupe.name='Lisière au-delà du premier rideau'
  const orientation=new T.Euler(0,0,0,'YXZ'),q=new T.Quaternion(),m=new T.Matrix4()
  source.updateMatrixWorld(true)
  source.traverse(o=>{
    if(!o.isMesh)return
    const feuillage=o.material.name==='Feuillage'
    const geo=feuillage?houppier(o.geometry):ramure(o.geometry,o.material.name==='Tronc'?.085:.125)
    for(const rive of [-1,1]){
      const liste=plants.filter(p=>p[1]*rive>0)
      const inst=new T.InstancedMesh(geo,o.material,liste.length)
      inst.name='Lisière · '+o.material.name
      for(const [j,[x,z,e,h,a,bas]]of liste.entries()){
        const hauteurSol=hauteur('foret',x,z)
        const pied=hauteurSol-(bas?1.38*h:.38+e*.29)
        const sx=e*(1.09+.15*sin(a+x)),sz=e*(.98+.11*cos(z*2))
        orientation.set(.037*sin(x+z),a,.091*cos(x))
        // Recentrer la ramure déportée du feuillu d’origine avant rotation.
        m.compose(new T.Vector3(x,pied,z),q.setFromEuler(orientation),new T.Vector3(sx,h,sz))
        m.multiply(new T.Matrix4().makeTranslation(-.08,0,-.67)).multiply(o.matrixWorld)
        inst.setMatrixAt(j,m)
        const penombre=(bas?.53:.68)*(.85+.17*sin(a+z))
        inst.setColorAt(j,new T.Color(1+.12*cos(x),1+.07*sin(z),.92+.093*sin(x*3)).multiplyScalar(penombre))
      }
      inst.computeBoundingSphere()
      groupe.add(inst)
    }
  })
  return groupe
}
