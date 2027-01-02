import * as T from 'three'

const {sin,cos,hypot,abs,max,min,exp,PI}=Math
const rampe=T.MathUtils.smoothstep
const rives=[-1,1]
const deviation=x=>max(0,x-12)**2/7600
function sol(x,z){
  const l=abs(z-2.25)
  const talus=rampe(l,4.52,10.3)
  const champs=rampe(l,12,126)
  const pli=sin(x*.039+z*.051)+.42*cos(x*.085-z*.068)
  const coteau=8+6*cos(x*.023)*sin(z*.046)+5*sin(x*.016-z*.028)
  const hauteur=champs*(2.14*pli+coteau)+rampe(l,153,354)*(17+4.4*pli)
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
        const base=nuance(beton,.315+.17*rnd())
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

// Les houppiers proviennent du feuillu du studio rendu sous quatre angles.
// Ils reposent sur des plans cintrés fixes. La profondeur est donnée par les
// troncs, les haies, les rangées de prés et leurs ombres sur le relief.
function bocage(rnd,ajouter,carte){
  const foret=lot(),herbier=lot(),arbres=[]
  const ombres=new Uint8Array(1024*512).fill(255)
  function ombre(x,z,r,longueur,force){
    // L’ombre s’allonge vers +X, −Z sous le même soleil que la salle.
    const rayon=max(1.31,r*2),queue=longueur*2
    const u=(x+144)*2-.5,v=(z+128)*2-.5
    for(let j=max(0,Math.floor(v-rayon-queue));j<=min(511,v+rayon);j++){
      for(let i=max(0,Math.floor(u-rayon));i<=min(1023,u+rayon+queue);i++){
        const a=i-u,b=j-v
        const t=max(0,min(queue,.63*a-.777*b))
        const dist=((a-.63*t)**2+(b+.777*t)**2)/(rayon*rayon)
        if(dist>=1)continue
        const k=j*1024+i
        ombres[k]=max(54,ombres[k]*(1-force*(1-rampe(dist,.13,1))))
      }
    }
  }
  const essences=[[1.03,.96,.78],[.79,.93,.95],[1.56,1.11,.69],[.94,1.07,.89],[1.48,1.12,.77]]
  function arbre(x,z,h,w,espece,bas=false){
    if(abs(x-141)<14||abs(z-2.25)<9.99)return
    const d=hypot(x,z),k=Number(bas)*2+Number(rnd()>.5)
    const rotation=Math.atan2(-x,z)+(rnd()-.5)*.49
    const u=cos(rotation)*w,v=sin(rotation)*w
    const teinte=nuance(essences[espece],(.79+rnd()*.59)*(bas?.87:1))
    arbres.push({x,z,h,w,k,u,v,d,teinte})
    ombre(x+h*.24,z-h*.29,.62*w,h*.946,.59)
    ombre(x,z,w*.54,0,.74)
  }
  for(const s of rives){
    // Bordure d'aubépines. Les trouées ne se font pas face d'une rive à l'autre.
    for(let j=-5;j<18;j++){
      const x=j*14+rnd()*7,z=2.25+s*(11.2+3.4*rnd())
      const haut=1.2+2.25*rnd()
      if(s>0&&x>0&&x<12)continue
      const nb=4+Math.floor(6*rnd())
      for(let k=0;k<nb;k++){
        const h=haut*(.52+.62*rnd())
        arbre(x+k*1.253,z+rnd(),h,h*(.95+rnd()*.93),j%3===0?2:0,true)
      }
    }
    // Chênes isolés et petits bosquets sur les pentes de la vallée.
    for(let j=-6;j<=20;j++){
      const x=j*16+rnd()*5,z=2.25+s*(22+rnd()*19)
      if(abs(x)<17||rnd()<.29)continue
      const h=7+rnd()*7,nb=1+Math.floor(5*rnd())
      for(let k=0;k<nb;k++){
        const t=h*(.75+.46*rnd())
        arbre(x+k*3.94,z+s*4.4*rnd(),t,t*(.59+.4*rnd()),k%3)
        arbre(x+k*4.01,z+s*3.77*(rnd()-.9),t*.24,t*.53,1,true)
      }
    }
    // Une ligne discontinue de peupliers, le long d'un fossé.
    for(let j=-1;j<12;j++){
      const x=j*7.07+(s===1?10:-26),z=2.25+s*(52+1.94*j)
      if(rnd()>.23)arbre(x,z,11.8+rnd()*6,3.8+rnd()*2.2,3)
    }
    for(let j=0;j<154;j++){
      const x=rnd()*464-132,z=2.25+s*(59+rnd()*73)
      const h=7+rnd()*10
      arbre(x,z,h,h*(.69+.67*rnd()),Math.floor(rnd()*5))
    }
    for(let j=0;j<123;j++){
      const x=rnd()*312-156,z=2.25+s*(128+rnd()*71)
      arbre(x,z,7+12*rnd(),14+9*rnd(),3)
    }
    for(let j=0;j<31;j++)arbre(297+9.1*j,s*(13+rnd()*19)+2.25,8+9*rnd(),14,j%4)
  }
  // Les haies qui délimitent les parcelles traversent aussi les trouées
  // entre les troncs. Quelques jeunes plants sur la rive du fossé.
  for(const s of rives){
    for(let i=0;i<96;i++){
      const x=-174+3.99*i,z=2.25+s*(112+.127*x+7.13*sin(x*.073)+2.4*rnd())
      const h=3.87+rnd()*3.44
      if(i%27<24)arbre(x,z,h,h*1.67,1,true)
    }
    for(let i=0;i<63;i++){
      const x=-128+4.03*i
      const z=2.25+s*(48+.194*x+4.97*sin(x*.091)+2.9*rnd())
      const h=1.96+rnd()*2.11
      if(i%11>1)arbre(x,z,h,h*1.91,2,true)
    }
    for(let i=0;i<6;i++){
      const x=(s>0?4.5:7.6)+1.21*i,z=2.25+s*(13.78+1.97*rnd())
      const h=.93+.87*rnd()+1.24*sin(i*.57)
      arbre(x,z,h,h*(1.64+.37*rnd()),i%4,true)
    }
  }
  // Ordre stable, du coteau à la voie. Le point de vue reste dans la voiture.
  arbres.sort((a,b)=>b.d-a.d)
  for(const {x,z,h,w,k,u,v,d,teinte} of arbres){
    const bas=k>=2,origine=sol(x,z)
    const eviterBord=min(.031,.006+.000097*d)
    const miroir=rnd()>.5
    const n=d<79?4:2
    for(let i=0;i<=n;i++){
      const t=i/n-.5
      const pli=(.25-t*t)*.651
      const xx=x+u*t+v*pli,zz=z+v*t-u*pli
      const base=bas?sol(xx,zz)-.143*h:origine-.064*h
      const tu=.5*((k%2)+eviterBord+(1-2*eviterBord)*(miroir?1-i/n:i/n))
      for(let j=0;j<2;j++){
        const tv=.5*((bas?0:1)+eviterBord+j*(1-2*eviterBord))
        foret.sommet(xx,base+j*h,zz,nuance(teinte,j?1.13:bas?.38:.47),tu,tv)
      }
      if(i)foret.lier(2)
    }
  }

  // Sur le premier talus, des touffes de graminées et quelques fleurs
  // suivent la pente du fossé. La voie et les traverses restent dégagées.
  for(const s of rives)for(let i=0;i<1950;i++){
    const x=(rnd()-.47)*(i<1400?46:135),v=6.03+4.22*rnd()
    const z=2.25+s*v
    const densite=.52+.18*sin(2.5*x+z)+.18*sin(1.2*z+.79*x)
    if(rnd()>.29+densite)continue
    const sec=.13*sin(x*1.3-z)+.14*cos(3.88*z+x*.72)+.41
    const r=rnd()
    const id=r<.042&&densite>.56?8+Number(r<.02):
      r<sec*.61?4+Math.floor(4*rnd()):Math.floor(4*rnd())
    const h=(.19+.45*rnd())*densite*(.48+.85*rampe(v,6,9))*(id>=6?1.28:1)
    const l=h*(.62+.51*rnd())*(id<4?1.29:1)
    const a=PI*rnd(),u=cos(a)*l,q=sin(a)*l
    const f=(.62+.52*rnd())*(id>=4&&id<=7?.68:1)
    const ton=[f*(.93+.47*sec),f,f*.87]
    const penche=h*(rnd()-.26)*.46
    const tx=(id%4)*.25,ty=(3-Math.floor(id/4))*.25
    for(const k of rives){
      const xx=x+u*k,zz=z+q*k,y=sol(xx,zz)-.157*h
      const tu=tx+(k<0?.004:.246)
      herbier.sommet(xx,y,zz,nuance(ton,.32),tu,ty+.004)
      herbier.sommet(xx+penche,y+h*(.86+.25*rnd()),zz,ton,tu,ty+.246)
    }
    herbier.lier(2)
  }
  carte('ombres',ombres,1024,512)
  ajouter('ARBRE',foret.finir())
  ajouter('HERBE',herbier.finir())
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
