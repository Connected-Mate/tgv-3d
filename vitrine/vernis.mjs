import * as T from 'three'

// Carte de grains à trois échelles. Les échantillons restent dans le
// référentiel de chaque caisse, y compris pendant une translation de caméra.
// Le mipmapping élimine le scintillement des petits dépôts à distance.
let texture
export function surface(){
  if(texture)return texture
  let seed=2983014
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  const n=512,data=new Uint8Array(n*n*4)
  const smooth=u=>u*u*(3-2*u)
  function field(nx,ny){
    const sample=Float32Array.from({length:nx*ny},rnd)
    const at=(x,y)=>sample[(y%ny)*nx+x%nx]
    return (x,y)=>{
      const u=x*nx/n,v=y*ny/n,i=u|0,j=v|0
      const a=smooth(u-i),b=smooth(v-j)
      return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
    }
  }
  const cloud=field(8,7),dust=field(36,21),rain=field(168,4),metal=field(13,157)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x),f=rnd()
    data[i]=255*(.45*cloud(x,y)+.42*dust(x,y)+.13*f)
    data[i+1]=255*rain(x,y)
    data[i+2]=255*metal(x,y)
    data[i+3]=255*f
  }
  texture=new T.DataTexture(data,n,n)
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter
  texture.name='Vernis, ruissellement et projections'
  texture.needsUpdate=true
  return texture
}

export const paintFilm=`
  // Peinture satinée, poussière de ballast et légères traces d’écoulement.
  vec2 panelUV=vec2(tgvLocal.x*.316+tgvLocal.z*.127,tgvLocal.y*.46+tgvLocal.z*.141);
  vec4 grain=texture2D(filmCarte,panelUV);
  float lowerEdge=1.-smoothstep(.42,1.94,tgvWorld.y);
  // Sur le nez, projeter les dépôts de face pour éviter les longs
  // traits étirés par la courbure. La même carte fournit les deux plans.
  vec3 faceTole=abs(inverseTransformDirection(normal,viewMatrix));
  vec2 nezUV=vec2(tgvLocal.z*.311,tgvLocal.y*.321-tgvLocal.x*.213);
  vec4 grainNez=texture2D(filmCarte,nezUV);
  float frontal=smoothstep(.075,.46,faceTole.x);
  grain=mix(grain,grainNez,frontal);
  float closeGrain=1.-smoothstep(3.,25.,length(vViewPosition));
  float dust=(.033+lowerEdge*.215)*(.307+grain.r*.802);
  float grainDetail=(grain.a-.5)*.047+(grain.b-.5)*.012;
  // Un même dépôt suit le galbe du masque, des joues et des trappes.
  // Chaque extrémité de rame conserve ses propres coordonnées.
  float avantMotrice=boutsRame.x-tgvWorld.x;
  float arriereMotrice=tgvWorld.x-boutsRame.y;
  float sens=avantMotrice<arriereMotrice?1.:-1.;
  float abscisse=max(.0,min(avantMotrice,arriereMotrice));
  float pointe=1.-smoothstep(.72,3.911,abscisse);
  float expose=mix(.153,1.,frontal)*pointe;
  expose=max(expose,pointe*(.81+.19*frontal)*(1.-smoothstep(.68,1.56,abs(tgvWorld.z))));
  float masque=1.-smoothstep(.052,.251,diffuseColor.g);
  float tache=clamp(.068+.096*lowerEdge+.893*expose,0.,1.);
  // Orienter les impacts selon la face porteuse. La quantité de poussière
  // dépend du vent, mais sa projection dépend uniquement du galbe.
  vec2 projection=vec2(tgvWorld.z*sens*.449,
            tgvWorld.y*.449+abscisse*.29+.143*sens);
  vec4 traces=texture2D(filmCarte,projection*.636);
  vec2 granulat=texture2D(projectionsSec,projection).rg;
  vec2 flancGranulat=vec2(tgvLocal.x*.443,tgvLocal.y*.448+.017*tgvLocal.x);
  vec3 normaleTole=inverseTransformDirection(nonPerturbedNormal,viewMatrix);
  float etendue=abs(dot(normaleTole,vec3(-sens,.64588,0.)));
  float vueDeFace=smoothstep(.37,.704,etendue);
  granulat=mix(texture2D(projectionsSec,flancGranulat).rg,granulat,vueDeFace);
  traces=mix(grain,traces,vueDeFace);
  float nuage=clamp(.594*traces.r+.406*grainNez.r,.0,1.);
  float densite=boutsRame.z*tache*(.52+.717*smoothstep(.265,.732,nuage));
  float piqure=(.775*granulat.r+.366*granulat.g)*densite;
  float matite=clamp(.256+.782*traces.r+.187*grain.r,.17,1.);
  float brun=clamp(.16+granulat.g*.84+.251*nuage,.0,1.);
  vec3 teinteFront=mix(vec3(.185,.147,.118),vec3(.43,.376,.306),brun);
  vec3 terre=mix(teinteFront*.34,teinteFront,masque);
  float depotJour=dot(outgoingLight,vec3(.214,.716,.07));
  float gainMat=mix(.321,.835,smoothstep(.024,.135,depotJour));
  float pointMat=clamp(piqure*.764+.316*pow(max(0.,piqure),.743),0.,.846);
  outgoingLight=mix(outgoingLight,terre*gainMat*(.612+.431*matite),pointMat);
  outgoingLight*=vec3(1.+((nuage-.5)*.117+(matite-.76)*.047)*tache);
  // Coulures par petits groupes sur les flancs, sous la ligne des trappes.
  float flancPeint=smoothstep(.68,.95,faceTole.z)*smoothstep(.48,.97,tgvWorld.y);
  float ruissellement=flancPeint*(1.-smoothstep(1.42,2.38,tgvWorld.y));
  float pluie=.043*ruissellement*smoothstep(.693,.959,grain.g)*smoothstep(.42,.645,grain.r);
  outgoingLight*=vec3(1.)-dust*vec3(.69,.93,1.16)+vec3(grainDetail*closeGrain-pluie);
  outgoingLight+=vec3(.008,.006,.003)*lowerEdge*grain.r;
  // Sous incidence rasante, le bord des flancs reprend le ciel clair. Ce
  // reflet large et satiné reste solidaire de la tôle pendant le travelling.
  float bordPeint=1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
  float laminoir=(grain.b-.52)*.0019+(grain.r-.535)*.014;
  vec3 refletTole=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  float refletFil=exp(-abs(refletTole.y+laminoir-.139+refletTole.x*.056)*42.);
  float metallise=(.012+.036*bordPeint)*refletFil*(1.-.33*lowerEdge);
  outgoingLight+=vec3(.852,.907,1.)*metallise;

`
// Champ de projections en millimètres. Les petites taches sont intégrées
// dans les mipmaps avant leur projection. Leur énergie subsiste à distance.
let impacts
export function patine(){
  if(impacts)return impacts
  const n=1024,points=new Uint8Array(2*n*n)
  let seed=427813
  const alea=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
  function mouche(x,y,r,allonge,angle,densite,trace){
    const c=Math.cos(angle),s=Math.sin(angle)
    const a=1/Math.max(.38,r),b=1/Math.max(.35,r*allonge)
    const dm=Math.ceil(1.38*r*Math.max(1,allonge)+.6)
    for(let i=(y|0)-dm;i<=(y|0)+dm;i++){
      const v=i-y
      for(let j=(x|0)-dm;j<=(x|0)+dm;j++){
        const u=j-x
        const eloignement=Math.hypot((u*c-v*s)*a,(v*c+u*s)*b)
        const k=2*((i&1023)*n+(j&1023))
        const f=Math.min(1,Math.max(0,1.42-eloignement))
        const taille=Math.min(1,2.38*r*r)
        const poids=densite*f*f*(3-2*f)*taille
        if(poids>0){
          points[k]=Math.max(points[k],Math.round(255*poids))
          points[k+1]=Math.max(points[k+1],Math.round(255*poids*trace))
        }
      }
    }
  }
  for(let i=0;i<37200;i++){
    const x=alea()*n,y=alea()*n
    const diam=.259+Math.pow(alea(),3)*.827+Math.pow(alea(),22)*1.116
    const densite=.35+alea()*.648,angle=(alea()-.5)*1.94
    mouche(x,y,diam,.68+.728*alea(),angle,densite,.12+.88*alea())
    if(diam>1.23){
      const autour=1+Math.floor(6*alea())
      for(let j=0;j<autour;j++){
        const a=alea()*6.28,d=(1.03+1.57*alea())*diam
        mouche(x+Math.cos(a)*d,y+Math.sin(a)*d,diam*(.131+alea()*.34),.75+alea()*.63,angle,.69*densite,alea())
      }
    }
  }
  impacts=new T.DataTexture(points,n,n,T.RGFormat)
  impacts.wrapT=impacts.wrapS=T.RepeatWrapping
  impacts.magFilter=T.LinearFilter
  impacts.minFilter=T.LinearMipmapLinearFilter
  impacts.generateMipmaps=true
  impacts.anisotropy=4
  impacts.name='Impacts et poussière · dépôt surfacique'
  impacts.needsUpdate=true
  return impacts
}
export function appliquerFilm(shader,lib){
  shader.uniforms.filmCarte={value:surface()}
  shader.uniforms.projectionsSec={value:patine()}
  shader.uniforms.boutsRame=lib.boutsRame??{value:new T.Vector3(0,-200,.81)}
  shader.fragmentShader='uniform sampler2D projectionsSec;uniform vec3 boutsRame;\n'+shader.fragmentShader
}
