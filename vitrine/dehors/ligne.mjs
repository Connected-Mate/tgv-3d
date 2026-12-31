import * as T from 'three'

const {sin,cos,hypot,abs,max,min,exp,PI}=Math
const rampe=T.MathUtils.smoothstep
const rives=[-1,1]
const deviation=x=>max(0,x-12)**2/7600
function sol(x,z){
  const l=abs(z-2.25)
  const talus=rampe(l,4.52,10.3)
  const champs=rampe(l,8,105)
  const pli=sin(x*.039+z*.051)+.42*cos(x*.085-z*.068)
  const coteau=12+9*cos(x*.023)*sin(z*.054)+6*sin(x*.016-z*.031)
  const hauteur=champs*(3.3*pli+coteau)+rampe(l,195,345)*(12+6*pli)
  const route=1-rampe(hypot(max(0,abs(x-141)-3.4),max(0,29-l)),0,15)
  return -.27-talus*(1.68-.45*pli)+hauteur+route*10.88
}
function lot(){
  const pos=[],ton=[],uv=[],indices=[],fil=[]
  function sommet(x,y,z,c,u=0,v=0){
    pos.push(x,y,z+deviation(x))
    ton.push(c[0],c[1],c[2])
    uv.push(u,v)
  }
  function lier(n){
    const j=pos.length/3-1
    indices.push(j-n-1,j-n,j,j,j-1,j-n-1)
  }
  function quad(a,b,c,d,teinte){
    sommet(...a,teinte);sommet(...b,teinte)
    sommet(...c,teinte);sommet(...d,teinte)
    lier(2)
  }
  function cable(a,b,r,c){
    const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]+deviation(b[0])-deviation(a[0])
    for(const p of [a,b])for(const s of rives){
      sommet(...p,c)
      fil.push(x,y,z,s*r)
    }
    lier(2)
  }
  function finir(){
    const geo=new T.BufferGeometry()
    geo.setIndex(indices)
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('ton',new T.Float32BufferAttribute(ton,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    if(fil.length)geo.setAttribute('direction',new T.Float32BufferAttribute(fil,4))
    return geo
  }
  return {sommet,lier,quad,cable,finir}
}
const nuance=(c,k)=>[c[0]*k,c[1]*k,c[2]*k]
const gris=k=>[k,k*.98,k*.96]
const beton=[.524,.495,.438],acier=[.241,.245,.238],fonte=[.056,.054,.052]

function ouvrage(poste,rnd,ajouter){
  const pieces=lot(),fils=lot()
  const {quad}=pieces,{cable}=fils
  function bloc(x,y,z,l,h,p,c){
    const a=x-l/2,b=x+l/2,d=y-h/2,e=y+h/2,u=z-p/2,v=z+p/2
    quad([a,e,u],[b,e,u],[a,e,v],[b,e,v],nuance(c,1.34))
    quad([a,d,u],[b,d,u],[a,d,v],[b,d,v],nuance(c,.31))
    for(const s of rives){
      const f=s<0?a:b,g=s<0?u:v
      quad([f,d,u],[f,d,v],[f,e,u],[f,e,v],nuance(c,s<0?1:.53))
      quad([a,d,g],[b,d,g],[a,e,g],[b,e,g],nuance(c,s<0?.42:.86))
    }
  }
  // Deux voies à entraxe de 4,50 m, traverses en béton et rails profilés.
  for(const z of [0,4.5]){
    if(poste||z!==0){
      const depart=poste?-21:-54
      for(let j=depart*8;j<=760;j+=5){
        const x=j/8
        const base=nuance(beton,.51+.26*rnd())
        bloc(x,-.223,z,.275,.11,2.52,base)
        if(abs(x)<38)for(const s of rives){
          bloc(x,-.16,z+s*.751,.212,.04,.329,fonte)
          for(const k of rives)bloc(x,-.126,z+s*.751+k*.113,.15,.046,.054,acier)
        }
      }
      for(const s of rives){
        const v=z+s*.752
        const file=(u,h,w,k,c)=>{
          let a=depart
          for(let x=a+4;x<544;x+=x<122?4:9){
            quad([a,h,v+u],[a,k,v+w],[x,h,v+u],[x,k,v+w],c)
            a=x
          }
        }
        file(-.076,-.131,.076,-.131,[.188,.141,.113])
        file(0,-.146,0,-.037,[.098,.058,.044])
        file(-.035,0,.035,0,[.722,.718,.692])
        for(const k of rives)file(k*.035,0,k*.035,-.047,gris(k>0?.312:.203))
      }
    }
    const s=z===0?-1:1
    const pylone=z+s*3.31
    // Les zigzags successifs de la ligne de contact sont reliés au porteur
    // par des pendules verticaux. Les rayons sont exprimés en mètres.
    for(let i=poste?-1:-2;i<10;i++){
      const x=19+i*48
      const t=i%2?.2:-.2
      const bras=z+t
      bloc(x,-.026,pylone,.79,.71,.79,beton)
      bloc(x,3.98,pylone,.229,7.65,.203,acier)
      for(const k of rives)bloc(x+.123*k,3.98,pylone,.029,7.65,.3,gris(.325))
      bloc(x,7.837,pylone,.295,.052,.28,gris(.201))
      for(const y of [5.47,6.94]){
        bloc(x,y,pylone,.26,.145,.276,fonte)
        bloc(x,y,pylone-s*.34,.122,.129,.45,[.074,.095,.092])
        for(let k=0;k<6;k++)bloc(x,y,pylone-s*(.183+.061*k),.182,.192,.019,gris(.182))
      }
      cable([x,6.94,pylone-s*.54],[x,6.45,z-s*.34],.047,acier)
      cable([x,5.47,pylone-s*.54],[x,6.45,bras],.043,acier)
      cable([x,5.79,pylone-s*1.41],[x,5.47,pylone-s*1.41],.022,acier)
      cable([x,5.47,pylone-s*1.41],[x,5.47,z-s*.37],.034,acier)
      cable([x,5.47,bras+s*.69],[x,5.08,bras],.023,acier)
      bloc(x,6.47,bras,.144,.146,.1,fonte)
      bloc(x,5.09,bras,.107,.081,.07,fonte)
      const pc=f=>[x+48*f,5.08,z+t*(1-2*f)]
      const pp=f=>[x+48*f,6.47-3.52*f*(1-f),z+t*(1-2*f)]
      const retour=f=>[x+48*f,7.38-3.27*f*(1-f),pylone+s*.46]
      cable([x,7.38,pylone],retour(0),.032,acier)
      cable(pc(0),pc(1),.012,fonte)
      for(let k=0;k<8;k++){
        if(k)cable(pc(k/8),pp(k/8),.006,fonte)
        cable(pp(k/8),pp((k+1)/8),.012,fonte)
        cable(retour(k/8),retour((k+1)/8),.014,fonte)
      }
    }
  }
  // Franchissement d'une petite route entre deux portées.
  bloc(141,8.845,2.25,7.46,.784,56,beton)
  for(const s of rives){
    const x=141+s*3.62
    bloc(x,9.163,2.25,.331,.517,56,gris(.535))
    bloc(x-s*.72,8.419,2.25,.898,.77,56,gris(.216))
    for(let i=-11;i<=11;i++){
      const z=2.25+i*2.52
      cable([x,9.41,z],[x,10.47,z],.042,acier)
    }
    for(const y of [9.81,10.11,10.47])cable([x,y,-25.5],[x,y,30],.037,acier)
    const z=2.25+9.74*s
    bloc(141,7.691,z,6.97,.78,1.52,beton)
    for(const a of rives)bloc(141+2.17*a,2.78,z,1.1,9.11,1.02,beton)
    bloc(141,3.22,2.25+25.8*s,7.29,11.31,1.42,beton)
  }
  // Repère de section et bornes de service, côté gauche de la voie.
  const x=35.1,z=-3.37
  bloc(x,1.62,z,.112,3.83,.112,acier)
  bloc(x,3.39,z,.053,.756,1.1,gris(.842))
  bloc(x-.034,3.39,z,.032,.679,1.026,[.021,.067,.21])
  const jaune=[.977,.686,.093]
  const u=x-.056
  quad([u,3.66,z-.438],[u,3.39,z+.451],[u,3.12,z-.438],[u,3.39,z+.451],jaune)
  for(const s of rives){
    for(let i=-37;i<129;i+=42){
      const v=2.25+s*5.87
      bloc(i,.045,v,.51,1.34,.33,gris(.498))
      bloc(i,.719,v,.56,.05,.38,gris(.29))
    }
    for(let i=-68;i<145;i+=3.5){
      const v=2.25+s*9.717
      const a=sol(i,v),b=sol(i+3.5,v)
      cable([i,a-.16,v],[i,a+1.79,v],.026,acier)
      for(const h of [.48,1.17,1.68])cable([i,a+h,v],[i+3.5,b+h,v],.007,acier)
    }
  }
  ajouter('OUVRAGE',pieces.finir())
  ajouter('FIL',fils.finir())
}

// Texture d'un bouquet de feuilles, en lumière linéaire prémultipliée.
// Chaque ramure porte plusieurs bouquets pliés orientés indépendamment.
function feuillage(rnd,carte){
  const n=256,rgba=new Uint8Array(4*n*n)
  for(let i=0;i<97;i++){
    const a=2*PI*rnd(),r=88*Math.sqrt(rnd())
    const x=128+r*cos(a),y=128+r*sin(a)
    const valeur=(.56+rnd()*.6)*(.35+.56*y/n)
    for(let j=0;j<93;j++){
      const b=2*PI*rnd(),l=31*Math.sqrt(rnd())
      const cx=x+l*cos(b),cy=y+l*sin(b)
      const u=1.2+3.1*rnd(),v=1+2.18*rnd()
      const lum=255*min(1,valeur*(.39+rnd()*.88)*(.83+.42*sin(b)))
      for(let q=Math.floor(cy-v);q<=cy+v;q++)for(let p=Math.floor(cx-u);p<=cx+u;p++){
        if(((p-cx)/u)**2+((q-cy)/v)**2>1)continue
        const k=4*(p+q*n)
        rgba[k]=lum
        rgba[k+3]=255
      }
    }
  }
  carte('feuilles',rgba,n,n)
}
function bocage(rnd,ajouter,carte){
  feuillage(rnd,carte)
  const feuilles=lot(),bois=lot()
  const ombres=new Uint8Array(512*256).fill(255)
  function ombre(x,z,r){
    x+=144;z+=128
    for(let j=max(1,Math.floor(z-r));j<=min(254,z+r);j++){
      for(let i=max(1,Math.floor(x-r));i<=min(510,x+r);i++){
        const d=((i-x)**2+(j-z)**2)/(r*r)
        const k=j*512+i
        ombres[k]*=1-.73*(1-rampe(d,.04,1))
      }
    }
  }
  const essences=[[.148,.201,.057],[.084,.147,.05],[.107,.145,.041],[.198,.221,.063],[.111,.176,.063]]
  function arbre(x,z,h,w,espece,buisson=false){
    if(abs(x-141)<14&&abs(z-2.25)>12)return
    const base=sol(x,z)-.23
    const bas=buisson?.19:.39
    const tronc=nuance([.097,.071,.052],.64+rnd()*.72)
    const distance=hypot(x,z)
    const nb=buisson?6:distance<56?24:distance<103?14:7
    const couleur=nuance(essences[espece],.7+.61*rnd())
    const rayon=h*.017
    ombre(x+h*.32,z-h*.27,w*.82)
    ombre(x,z,w*.498)
    if(!buisson){
      for(const [a,b] of [[rayon,0],[0,rayon]]){
        bois.quad([x-a,base-.5,z-b],[x+a,base-.5,z+b],
          [x-a*.42,base+h*.68,z-b*.42],[x+a*.42,base+h*.68,z+b*.42],tronc)
      }
    }
    const phase=rnd()*PI
    for(let j=0;j<nb;j++){
      const t=(j+rnd())/nb
      const angle=phase+2.39996*j
      const r=(.18+.169*rnd())*w*Math.sqrt(1-(2*t-1)**2)
      const dx=cos(angle)*r,dz=sin(angle)*r
      const f=bas+(.883-bas)*t
      const cx=x+dx,cy=base+f*h,cz=z+dz
      const taille=(.79+rnd()*.47)*(nb<10?1.32:1)
      const demi=w*taille*.293
      const haut=h*taille*(buisson?.44:.235)
      const soleil=.43+.67*t+.23*(sin(angle)-cos(angle))
      const ton=nuance(couleur,soleil*(.74+.55*rnd()))
      if(!buisson&&distance<95&&j%2===0){
        const y=base+h*(f*.58),b=rayon*.39
        bois.quad([x,y-b,z],[x,y+b,z],[cx,cy-b*.17,cz],[cx,cy+b*.17,cz],tronc)
      }
      const a=angle+PI*.5+.71*(rnd()-.5)
      const u=cos(a)*demi,v=sin(a)*demi
      for(const k of [-1,0,1]){
        const pli=k===0?.34:0
        for(const s of rives)feuilles.sommet(cx+k*u+v*pli,cy+s*haut,cz+k*v-u*pli,ton,.5+.5*k,.5+.5*s)
        if(k!==-1)feuilles.lier(2)
      }
    }
  }
  for(const s of rives){
    // Première haie basse, trouées sur les prairies puis vergers.
    for(let j=-4;j<13;j++){
      const x=j*18+rnd()*9,z=2.25+s*(10.7+4*rnd())
      const h=1.4+rnd()*2.9
      for(let k=0;k<8;k++){
        const t=h*(.68+.54*rnd())
        arbre(x+k*1.52,z+rnd(),t,t*1.53,j%2?2:4,true)
      }
    }
    for(let i=-6;i<21;i++){
      const x=i*14+4*rnd(),z=2.25+s*(16+rnd()*14)
      const h=7+rnd()*6
      if(abs(x)<17)continue
      if(i%4===0){
        for(let j=0;j<5;j++)arbre(x+j*3.9,z+j*s,13+rnd()*4,5.6,4)
      }else if(i%3!==0){
        for(let j=0;j<3;j++)arbre(x+4.4*j,z+3.1*j*s,h*(.78+.38*rnd()),h*(.76+.31*rnd()),j)
      }
    }
    for(let j=0;j<127;j++){
      const x=rnd()*464-132,z=2.25+s*(43+rnd()*68)
      const h=7+rnd()*10
      arbre(x,z,h,h*1.11,Math.floor(rnd()*5))
    }
    for(let j=0;j<29;j++)arbre(297+9.1*j,s*(13+rnd()*19)+2.25,8+9*rnd(),14,j%4)
  }
  carte('ombres',ombres,512,256)
  ajouter('BOIS',bois.finir())
  ajouter('ARBRE',feuilles.finir())
}
function terrain(rnd,ajouter,carte){
  const taille=256,pixels=new Uint8Array(taille*taille*4)
  for(let j=0;j<pixels.length;j+=4){
    pixels[j]=rnd()*256
    pixels[j+1]=rnd()*112
  }
  // Granulats à bords cassés et facettes claires sur les épaulements.
  for(let i=0;i<5200;i++){
    const x=rnd()*taille,y=rnd()*taille
    const r=1+rnd()*2.7,a=rnd()*PI,t=71+rnd()*96
    const u=cos(a)/r,v=sin(a)/r
    for(let q=Math.floor(y-r);q<=y+r;q++)for(let p=Math.floor(x-r);p<=x+r;p++){
      const f=(p-x)*u+(q-y)*v,g=(p-x)*v-(q-y)*u
      if(abs(f)+abs(g)*.61>1||abs(g)>.64)continue
      const k=4*((p&255)+(q&255)*256)
      pixels[k+1]=min(255,t*(1+.36*f-.37*g)+rnd()*24)
    }
  }
  carte('grain',pixels,taille,taille)
  const terre=lot()
  const cotes=[2.25]
  for(const s of rives){
    for(const d of [1.73,3.83,4.52,5.43,6.51,7.88,9.34,10.3,12.41,14.52,17.34,20.36,23.41,26,29,33,38]){
      cotes.push(2.25+s*d)
    }
    for(let d=43;d<=396;d+=d>183?14:5)cotes.push(2.25+s*d)
  }
  cotes.sort((a,b)=>a-b)
  for(let x=-395;x<628;x+=x< -125||x>186?8:2){
    for(let i=0;i<cotes.length;i++){
      const z=cotes[i],y=sol(x,z)
      const pente=(sol(x+.5,z)-sol(x-.5,z))-(sol(x,z+.5)-sol(x,z-.5))
      const intensite=min(1.34,max(.52,1+pente*.47))
      terre.sommet(x,y,z,[intensite,intensite,intensite],x,z)
      if(i&&x!==-395)terre.lier(cotes.length)
    }
  }
  ajouter('SOL',terre.finir())
}

export function construire(poste,ajouter,carte){
  let seed=7329
  const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  terrain(rnd,ajouter,carte)
  bocage(rnd,ajouter,carte)
  ouvrage(poste,rnd,ajouter)
}
