import * as T from 'three'

// Le coupon de 48 m reste autonome dans la bibliothèque. Dans le
// cyclorama il repose sur un plateau. Ajouter seulement là la retombée
// latérale du ballast, quelques pierres déchaussées et leur pénombre.
const longueur=48, pas=1/24, sol=-.721
const grain=(x,cote)=>{
  const t=x*Math.PI/24
  return .023*Math.sin(13*t+cote)+.014*Math.cos(31*t-.8*cote)+.013*Math.sin(86*t+.74*cote)
}
const contour=(x,cote)=>2.414+grain(x,cote)
function hasard(graine){
  return ()=>((graine=Math.imul(graine,1664525)+1013904223>>>0)>>>8)/16777216
}

function retombee(m){
  const alea=hasard(3834017)
  const pos=[],uv=[],faces=[],teinte=[]
  for(const cote of [-1,1]){
    for(let i=0;i<=longueur/pas;i++){
      const x=i*pas,fin=contour(x,cote)
      const amplitude=i>0&&i<longueur/pas?1:0
      const grume=(alea()-.5)*.045*amplitude
      const pied=fin+grume
      // Les trois premières rangées rentrent dans la pente de la voie.
      // Au-delà du bord du coupon, le gravier se confond avec le sol.
      const lignes=[[2.156,-.592],[2.217,-.58+grume*.39],
        [2.26+grume*.35,-.613+grume*.45],[pied-.061,-.69+grume*.39],
        [pied,sol],[pied+.015,sol-.012]]
      for(let j=0;j<lignes.length;j++){
        const [z,y]=lignes[j],a=pos.length/3
        pos.push(x,y,cote*z)
        uv.push(x/1.2,cote*(z*.81-y*.56)/1.2)
        const f=(.86+.25*(alea()-.5)*amplitude)*(1-.23*T.MathUtils.smoothstep(j,2,5))
        teinte.push(f,f,f)
        if(i&&j){
          const b=a-lignes.length
          if(cote>0)faces.push(b-1,b,a-1,b,a,a-1)
          else faces.push(b-1,a-1,b,b,a-1,a)
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(teinte,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(faces);geo.computeVertexNormals()
  const lit=m.clone()
  lit.name='LGV_Retombee'
  lit.vertexColors=true
  const mesh=new T.Mesh(geo,lit)
  mesh.receiveShadow=true
  return mesh
}

function appuis(points){
  // L'ombre resserrée touche le caillou sur toute sa base, y compris
  // quand la caméra est trop loin de la carte d'ombres du train.
  const n=48,pixels=new Uint8Array(n*n*4)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const dx=(2*i+1)/n-1,dz=(2*j+1)/n-1
    const a=dx*dx+dz*dz
    pixels[4*(j*n+i)+3]=255*(.78*Math.exp(-10.2*a)+.17*Math.exp(-4.84*a))
  }
  const map=new T.DataTexture(pixels,n,n)
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const m=new T.MeshBasicMaterial({name:'Pied des éclats',map,transparent:true,depthWrite:false,toneMapped:false})
  const geo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const ombres=new T.InstancedMesh(geo,m,points.length)
  const t=new T.Matrix4()
  points.forEach(([x,z,r],i)=>ombres.setMatrixAt(i,t.makeScale(5.82*r,1,4.87*r).setPosition(x+.09*r,sol-.0007,z-.045*r)))
  ombres.renderOrder=-2
  ombres.computeBoundingSphere()
  return ombres
}

function eclats(){
  const alea=hasard(4647165),pos=[],teinte=[],pieds=[]
  function face(p,q,r,t){
    pos.push(...p,...q,...r)
    for(const v of [p,q,r]){
      const f=t*(.72+.28*T.MathUtils.smoothstep(v[1],sol,sol+.014))
      teinte.push(f*1.07,f,f*.925)
    }
  }
  // Éclats anguleux irréguliers aux arêtes cassées.
  for(const cote of [-1,1])for(let i=0;i<1400;i++){
    const x=(i+.28+.43*alea())*longueur/1400
    const u=alea(),r=.009+alea()**.59*.022
    const z=(contour(x,cote)-.026+(.037+.29*alea())*u**2.97)*cote
    const h=(.39+.65*alea())*r
    const n=5+(i&1),a0=6.28*alea(),gris=.047+.178*alea()**1.4
    const bas=[],bris=[],haut=[]
    pieds.push([x,z,r])
    const oblique=(alea()-.5)*.77
    for(let j=0;j<n;j++){
      const a=a0+6.283185*(j+alea()*.285)/n,xx=Math.cos(a),zz=Math.sin(a)
      const f=r*(.78+.48*alea()),k=.27+.43*alea()
      bas.push([x+xx*f*.962,sol-.001,z+zz*f*.81])
      const largeur=f*(.754+.387*alea())
      bris.push([x+xx*largeur,sol+h*(.218+.273*alea()),z+zz*largeur*.83])
      haut.push([x+(xx*k+oblique*.43)*f,sol+h*(.62+alea()*.43),z+zz*f*k])
    }
    for(let j=0;j<n;j++){
      const k=(j+1)%n
      face(bas[j],bris[j],bas[k],gris*.71)
      face(bris[j],bris[k],bas[k],gris*.76)
      face(bris[j],haut[j],bris[k],gris*.91)
      face(haut[j],haut[k],bris[k],gris*.91)
      if(j>0&&k>0)face(haut[0],haut[k],haut[j],gris)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(teinte,3))
  geo.computeVertexNormals()
  const m=new T.MeshStandardMaterial({name:'LGV_Eclats',vertexColors:true,roughness:.921})
  const mesh=new T.Mesh(geo,m)
  mesh.receiveShadow=true
  return [mesh,appuis(pieds)]
}

function calage(section){
  const alea=hasard(322473),pos=[],teinte=[],faces=[]
  // Deux éclats voisins, parfois un seul, au pied de la joue du béton.
  // Les quatre sommets sont à des hauteurs différentes.
  function pierre(x,y,z,r){
    const base=pos.length/3,angle=alea()*2*Math.PI,h=r*(.44+.47*alea())
    const gris=.058+.153*alea()**1.55,ocre=alea()**3
    for(let i=0;i<4;i++){
      const a=angle+i*Math.PI/2+.38*(alea()-.5),d=r*(.86+.25*alea())
      const u=Math.cos(a)*d,v=Math.sin(a)*d,k=.31+.37*alea()
      pos.push(x+u,y-.005,z+v,x+k*u,y+h*(.64+.44*alea()),z+k*v)
      const rouge=gris*(1.047+.29*ocre),bleu=gris*(.93-.21*ocre)
      teinte.push(.38*rouge,.38*gris,.38*bleu,rouge,gris,bleu)
      const b=base+2*i,c=base+2*((i+1)%4)
      faces.push(b,b+1,c,b+1,c+1,c)
    }
    faces.push(base+1,base+5,base+3,base+1,base+7,base+5)
  }
  // Lit réel du GLB, par bandes de 10 cm du profil de voie_lgv.py.
  // On ne parcourt que les triangles de la bande qui reçoit la pierre.
  const rayon=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),pied=new T.Vector3()
  for(const lit of section.children){
    if(lit.material?.name!=='LGV_Ballast')continue
    const {index,attributes:{position:p}}=lit.geometry,bandes=[]
    const points=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i))
    for(let i=0;i<index.count;i+=3){
      const a=points[index.getX(i)],b=points[index.getX(i+1)],c=points[index.getX(i+2)]
      if(Math.min(a.y,b.y,c.y)<-.3)continue
      const k=Math.floor((a.x+b.x+c.x)*10/3)
      bandes[k]??=[]
      bandes[k].push([a,b,c])
    }
    const origine=new T.Matrix4()
    for(let n=0;n<lit.count;n++){
      lit.getMatrixAt(n,origine)
      for(let i=0;i<4;i++)for(const flanc of [-1,1])for(const cote of [-1,1]){
        for(let j=0;j<4;j++){
          const debut=.035+.3*j+.214*alea(),nombre=alea()<.81?2:1
          for(let k=0;k<nombre;k++){
            const t=debut+k*(.037+.026*alea()),z=cote*t,r=.013+.016*alea()
            const largeur=.112+.015*T.MathUtils.smoothstep(t,.18,.59)-.009*T.MathUtils.smoothstep(t,.94,1.2)
            const x=.6*(i+.5)+flanc*(largeur+.64*r+.012*alea())
            rayon.origin.set(x,0,z)
            for(const [a,b,c] of bandes[Math.floor(x*10)]??[]){
              if(!rayon.intersectTriangle(a,b,c,false,pied))continue
              pied.applyMatrix4(origine)
              pierre(pied.x,pied.y,pied.z,r)
              break
            }
          }
        }
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(teinte,3))
  geo.setIndex(faces);geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({name:'LGV_Calage',vertexColors:true,flatShading:true,roughness:.92}))
  mesh.receiveShadow=true
  return mesh
}

function ombre(){
  const w=1024,h=256,pixels=new Uint8Array(w*h*4)
  for(let i=0;i<w;i++){
    const x=(i+.5)*longueur/w
    for(let j=0;j<h;j++){
      const z=(.5-(j+.5)/h)*10,cote=z<0?-1:1
      const d=Math.max(0,Math.abs(z)-contour(x,cote)+.008)
      const a=.39*Math.exp(-d/.096)+.272*Math.exp(-((d/.476)**2))
             +.123*Math.exp(-((d/1.235)**2))
      pixels[(j*w+i)*4+3]=255*a
    }
  }
  const map=new T.DataTexture(pixels,w,h)
  map.wrapS=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
  map.needsUpdate=true
  const m=new T.MeshBasicMaterial({name:'Ombre du ballast',map,transparent:true,depthWrite:false,toneMapped:false})
  const mesh=new T.Mesh(new T.PlaneGeometry(longueur,10).rotateX(-Math.PI/2),m)
  mesh.position.set(longueur/2,sol-.002,0)
  mesh.renderOrder=-3
  return mesh
}
export function talus(section){
  const lit=section.children.find(c=>c.material?.name==='LGV_Ballast')
  if(!lit)return
  section.add(retombee(lit.material),...eclats(),ombre(),calage(section))
}
