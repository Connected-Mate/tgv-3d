import * as T from 'three'

const {sin,cos,abs,PI} = Math
const lisse = T.MathUtils.smoothstep
const pied = -.7215
const bord = (x,z) => 3.13 + .18*sin(1.37*x+z) + .09*cos(2.93*x-.67*z)

// Repère de voie.glb, en mètres. Même fonction pour ancrer les arbres.
export function hauteur(type,x,z){
  const d = abs(z), foret = type === 'foret'
  const fosse = lisse(d,3.05,5.25)
  const berge = lisse(d,5.02,foret?9.6:11.4)
  const pli = .134*cos(.4*x+.45*z)+.127*sin(.31*z-.21*x)+.046*sin(x+.51*z)
  const colline = sin(.141*x+.22*z)+.46*cos(.32*z-.204*x)
  return pied - lisse(d,2.77,3.61)*.05
    + fosse*(-.55 + pli*.61) + berge*(foret ? .94+.38*colline : .38+.24*colline)
    + lisse(d,3.2,4.7)*(.023*sin(3.21*x+1.6*z)+.022*cos(1.6*x-2.95*z))
    - lisse(d,30,87)*3
}

function maillage(groupe,nom,m,position,teinte,faces,uv,normales){
  const geo = new T.BufferGeometry()
  const attribut = (k,liste,n) => geo.setAttribute(k,new T.Float32BufferAttribute(liste,n))
  attribut('position',position,3)
  attribut('color',teinte,3)
  if(uv)attribut('uv',uv,2)
  geo.setIndex(faces)
  if(normales)attribut('normal',normales,3)
  else geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const mesh = new T.Mesh(geo,m)
  mesh.name = nom
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  groupe.add(mesh)
}

// Occlusion locale des pieds des plantes et des éclats de gravier.
// Une carte commune au sol évite des milliers de petits plans transparents.
function ombres(){
  const data = new Uint8Array(1024*512).fill(255)
  const map = new T.DataTexture(data,1024,512,T.RedFormat)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  function tache(x,z,rayon,force){
    const u = (x+24)*16-.5, v = (z+16)*16-.5, r = Math.max(1.2,rayon*16)
    if(u<r || u>=1024-r || v<r || v>=512-r)return
    for(let i=Math.ceil(u-r);i<=u+r;i++)for(let j=Math.ceil(v-r);j<=v+r;j++){
      const d = ((i-u)**2+(j-v)**2)/(r*r)
      if(d<1){
        const index=i+1024*j
        data[index]=Math.max(82,data[index]*(1-force*(1-d)**2))
      }
    }
  }
  return {map,tache}
}

function surface(groupe,type,texture,contacts){
  const col = texture('pre'), nor = texture('pre-n',false)
  const m = new T.MeshStandardMaterial({
    name:'Accotement',map:texture('chemin'),normalMap:texture('chemin-n',false),
    vertexColors:true,roughness:.937
  })
  // Les deux relevés sont mélangés avant éclairage, dans le même repère
  // tangent. Les UV sont en mètres. Garder les ombres et le brouillard Three.
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{
      mousse:{value:col},relief:{value:nor},contacts:{value:contacts}
    })
    shader.fragmentShader = 'uniform sampler2D mousse,relief,contacts;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 p = vMapUv;
        vec2 q = p*.42;
        vec3 herbe = texture2D(mousse,q).rgb;
        vec3 terre = texture2D(map,p*.74).rgb;
        float t = texture2D(mousse,p*.069).g;
        float r = texture2D(map,p*.267).g;
        float zone = smoothstep(2.65,3.64,abs(p.y)+1.27*(r-.215)+2.4*(t-.135)+.96*(herbe.g-.13)+.17*sin(p.x*1.41+p.y));
        // Entre les herbes, des plaques de terre sèche affleurent dans la mousse.
        float nu = smoothstep(.18,.44,r+.8*(.15-t)+.37*(terre.g-.21));
        vec3 pre = herbe * vec3(.61,.95,1.21) * (.45+2.23*t+.91*r);
        float affleurement=.18+.54*nu;
        pre = mix(pre,terre*vec3(.45,.46,.35),affleurement);
        vec3 chemin = terre * vec3(.79,.84,.86) * (.65+1.44*r);
        float contact = texture2D(contacts,(vec2(p.x,-p.y)+vec2(24.,16.))/vec2(64.,32.)).r;
        float pied = 1.-.49*exp(-max(0.,abs(p.y)-2.4)*7.);
        diffuseColor.rgb *= mix(chemin,pre,zone)*pied*contact;
      `)
      .replace('#include <normal_fragment_maps>',`
        vec3 nm = mix(texture2D(normalMap,p*.74).rgb,texture2D(relief,q).rgb,zone*(1.-affleurement))*2.-1.;
        nm.xy *= .76;
        normal = normalize(tbn*nm);
      `)
  }
  m.addEventListener('dispose',()=>{col.dispose();nor.dispose();contacts.dispose()})
  const xs = [-125,-88,-62,-46,-38,-33,-29,-26,-24,-22,-21]
  for(let i=-50;i<=65;i++)xs.push(i*.4)
  for(let i=27;i<48;i+=1.5)xs.push(i)
  xs.push(50,54,60,70,83,100,125,155,190,230,273,330)
  const zs = [0,2.1,2.32,2.49,2.67,2.85,3.04,3.25,3.45,3.66,3.91,4.22,4.5,4.88,5.21,5.63,
    6.05,6.51,7.05,7.62,8.29,9,10,11,12.4,14,16,19,23,28,34,41,52,68,92]
  for(const cote of [-1,1]){
    const pos=[],uv=[],teinte=[],faces=[]
    for(const x of xs)for(let j=0;j<zs.length;j++){
      const d=zs[j],z=d*cote, a=pos.length/3, b=a-zs.length
      pos.push(x,hauteur(type,x,z),z)
      uv.push(x,-z)
      const ombre = type==='foret' ? .64+.15*sin(.7*x+.46*z) : 1
      const f=1+lisse(d,2.8,6.4)*(ombre-1+.15*sin(.83*x+.37*z)+.155*cos(2.23*x-z*1.81))
      teinte.push(f,f,f)
      if(j && b>0){
        if(cote>0)faces.push(b-1,b,a-1,b,a,a-1)
        else faces.push(b-1,a-1,b,b,a-1,a)
      }
    }
    maillage(groupe,'Fossé et berge',m,pos,teinte,faces,uv)
  }
}

function gravier(groupe,type,r,tache){
  const m=new T.MeshStandardMaterial({name:'Éclats de roche',vertexColors:true,flatShading:true,roughness:.94})
  for(const cote of [-1,1]){
    const pos=[],teinte=[],faces=[]
    for(let i=0;i<1000;i++){
      const x=-21+52*r(),z=cote*(2.43+.97*r()**1.87)
      const y=hauteur(type,x,z),a=r()*PI,base=pos.length/3
      const rayon=.009+.039*r()**2, h=rayon*(.45+.53*r())
      const gris=.063+r()**1.35*.217,roux=r()**3*.25
      for(let j=0;j<4;j++){
        const angle=a+j*PI/2+.34*r(),d=rayon*(.88+.48*r())
        const u=cos(angle)*d,v=sin(angle)*d*.82,k=.34+.32*r()
        pos.push(x+u,y-.005,z+v,x+k*u,y+h*(.62+.51*r()),z+k*v)
        for(const c of [.36,1])teinte.push(gris*c*(1.07+roux),gris*c,gris*c*(.89-roux))
        const b=base+2*j,c=base+2*((j+1)%4)
        faces.push(b,b+1,c,b+1,c+1,c)
      }
      faces.push(base+1,base+5,base+3,base+1,base+7,base+5)
      tache(x,z,rayon*1.8,.58)
    }
    maillage(groupe,'Gravier',m,pos,teinte,faces)
  }
}

function vegetation(groupe,type,r,tache,texture){
  const foret=type==='foret'
  const m = new T.MeshStandardMaterial({
    name:'Graminées et sous-bois',map:texture('herbier'),vertexColors:true,
    roughness:.98,side:T.DoubleSide,alphaTest:.37
  })
  // Une feuille mince reçoit également la lumière par transparence.
  // Les normales se répartissent autour de la verticale sur les deux faces.
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.23,.68,.09))),.16);
      `)
      .replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;')
  }
  for(const cote of [-1,1])for(const [x0,x1,n] of [[-56,-19,800],[-19,-7,2850],[-7,6,3650],[6,20,2800],[20,42,1280],[42,91,460]]){
    const pos=[],uv=[],teinte=[],faces=[],normales=[]
    const loin=x1<=-19 || x0>=20
    // Décaler les brins dans la largeur du talus au lieu de croiser deux
    // exemplaires identiques au même pied. La densité suit les creux du talus.
    for(let i=0;i<1.9*n;i++){
      const x=x0+(x1-x0)*r()
      const d=2.63+(i%3===0 ? 13 : 5.64)*r()**1.19,z=cote*d
      const limite=bord(x,z)
      const bordure=lisse(d,limite-.47,limite+.49)
      const nappe=.51+.22*sin(.94*x+.85*z)+.18*cos(2.46*x-1.42*z)+.08*cos(4*z-4.9*x)
      if(r()>.023+.98*bordure || r()>.51+nappe)continue
      // Les graminées sèches, les fleurs et les fougères poussent par îlots.
      const sec=.49+.24*sin(.68*x+1.06*z)+.18*cos(2.15*x-1.94*z)+.12*sin(5.3*x+.6*z)
      const p=r()
      let k
      if(p<.052 && nappe>.63 && sec<.58)k=8+Math.floor(2*r())
      else if(foret && d>4.5 && p<.48-.32*sec)k=10+Math.floor(6*r())
      else if(!foret && p<.33*(sec-.5))k=4+Math.floor(2*r())
      else if(p>1.015-.18*sec && nappe>.42)k=6+Math.floor(2*r())
      else k=Math.floor(4*r())
      const retrait=foret ? .12 : .61
      const hauteurLointaine=(1-retrait*lisse(d,5.3,16.5))*(1-.46*lisse(abs(x),14,44))
      const ampleur=(.33+.64*bordure+.34*lisse(d,5.1,10.3))*hauteurLointaine
      const epi=k>=4 && k<8
      const h=(.15+.245*r())*(.63+.68*nappe)*ampleur*(k>=6 && k<=9 ? 1.19 : 1)
      const w=h*(.98+1.14*r())*(loin?1.54:1)*(epi?.68:1)
      const a=r()*2*PI,u=(k%4)*.25,v=.75-Math.floor(k/4)*.25
      const f=(.66+.51*r())*(foret ? .8 : 1)*(epi ? .56 : 1)
      const chaud=epi ? 1 : .86+.56*sec+.26*(r()-.5)
      const dx=cos(a)*w*.5,dz=sin(a)*w*.5,b=pos.length/3
      const derive=h*(r()-.39)*.58,travers=h*(r()-.5)*.48
      tache(x,z,w*.51,.47)
      for(const s of [-1,1]){
        const xx=x+s*dx*.69,zz=z+s*dz*.69,yy=hauteur(type,xx,zz)-.18*h
        pos.push(xx,yy,zz,x+s*dx+derive,yy+h*(.8+.41*r()),z+s*dz+travers)
        const tu=u+(s===-1?.004:.246)
        uv.push(tu,v+.003,tu,v+.247)
        normales.push(0,1,0,s*.33*cos(a),.945,s*.33*sin(a))
        teinte.push(.29*chaud*f,.29*f,.28*f,1.03*chaud*f,1.01*f,.97*f)
      }
      faces.push(b,b+2,b+1,b+2,b+3,b+1)
    }
    if(foret){
      // Ourlet irrégulier entre le fossé et les premiers arbres.
      const limite=Math.ceil((x1-x0)*(loin?11:34))
      for(let j=0;j<limite;j++){
        const x=x0+(x1-x0)*r(),z=cote*(9.87+9.31*r()+.75*sin(x*.939))
        const h=(.63+1.12*r())*(1+.38*sin(x*.78)-.18*cos(z*2.35))
        const w=h*(1.43+.75*r()),k=10+Math.floor(r()*6)
        const u=(k%4)*.25,v=.75-Math.floor(k/4)*.25
        const a=PI*r(),dx=cos(a)*w*.5,dz=sin(a)*w*.5,b=pos.length/3
        const f=.189+.245*r()
        for(const s of [-1,1]){
          const xx=x+s*dx,zz=z+s*dz,yy=hauteur(type,xx,zz)-.19*h
          pos.push(xx,yy,zz,xx+.17*h,yy+h,zz)
          const tu=u+(s===-1?.004:.246)
          uv.push(tu,v+.003,tu,v+.247)
          normales.push(0,1,0,s*.33*cos(a),.945,s*.33*sin(a))
          teinte.push(.21*f,.23*f,.165*f,.91*f,f,.84*f)
        }
        faces.push(b,b+2,b+1,b+2,b+3,b+1)
      }
    }
    maillage(groupe,'Herbes basses',m,pos,teinte,faces,uv,normales)
  }
}

export function talus(type='campagne'){
  const groupe=new T.Group()
  groupe.name=type==='foret'?'Sous-bois':'Prairie'
  let graine=type==='foret'?885728:189243
  const r=()=>(graine=Math.imul(graine,1664525)+1013904223>>>0)/4294967296
  const {map,tache}=ombres()
  const attentes=[]
  const chargeur=new T.TextureLoader()
  function texture(nom,couleur=true){
    const url=new URL(nom+'.webp',import.meta.url)
    let pret,erreur
    if(typeof document!=='undefined')attentes.push(new Promise((ok,ko)=>{pret=ok;erreur=ko}))
    const t=pret?chargeur.load(url.href,pret,undefined,erreur):new T.Texture()
    if(nom!=='herbier')t.wrapS=t.wrapT=T.RepeatWrapping
    t.anisotropy=nom==='herbier'?2:4
    if(couleur)t.colorSpace=T.SRGBColorSpace
    return t
  }
  surface(groupe,type,texture,map)
  gravier(groupe,type,r,tache)
  vegetation(groupe,type,r,tache,texture)
  groupe.pret=Promise.all(attentes)
  return groupe
}

