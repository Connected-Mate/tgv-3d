import * as T from 'three'
import {pharesDeVoie} from './fanaux.mjs'
import {surface} from './vernis.mjs'

// Coordonnées longitudinales mesurées sur la bande de roulement, en mètres.
// Sous les caisses et les bogies, l’éclairage diffus du ciel se raréfie.
// Le joint du rail et le détail du ballast restent présents dans cette ombre.
export function essieux(rame){
  const m=rame.id==='m',L=rame.length
  const tete=m?[3.9425,7.0675,13.3035,16.4285,20.008,22.408]:
    rame.id==='patrick'?[3.52,6.52,17.52,20.52,23.795,26.795]:
                        [3.6,6.6,17.6,20.6,23.795,26.795]
  const entre=rame.caisses.slice(1).flatMap(({x},n)=>{
    const centre=m?38.828+n*17.72:x
    const demiEmpattement=m?1.2:1.5
    return [centre-demiEmpattement,centre+demiEmpattement]
  })
  return [...tete,...entre,...tete.map(x=>L-x).reverse()]
}
function densites(rame){
  const n=4096, roues=essieux(rame), champ=new Uint8Array(4*n)
  const cloche=(d,r)=>Math.exp(-((d/r)**2))
  for(let i=0;i<n;i++){
    const x=(i+.5)/n*256-8
    let chassis=0,appui=0
    for(let k=0;k<roues.length;k+=2){
      const a=roues[k],b=roues[k+1]
      chassis=Math.max(chassis,cloche(x-(a+b)/2,2.1))
      appui=Math.max(appui,cloche(x-a,.396),cloche(x-b,.396))
    }
    const avant=rame.id==='m'?1.17:1.52
    champ[4*i]=Math.round(255*T.MathUtils.smoothstep(Math.min(x,rame.length-x),-.73,avant+1.53))
    champ[4*i+1]=Math.round(255*chassis)
    champ[4*i+2]=Math.round(255*appui)
    champ[4*i+3]=255
  }
  const t=new T.DataTexture(champ,n,1)
  t.name='Profil d’occlusion de la voie '+rame.number
  t.generateMipmaps=true
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.needsUpdate=true
  return t
}
// Une seule bande polie sur le champignon du rail 60E1. La gorge du
// congé et l’âme oxydée gardent leur normal map et leur couleur d'origine.
const matiere=`
  vec3 railP=cameraPosition-vViewPosition*mat3(viewMatrix);
  #ifdef CHAMPIGNON
    float zRail=abs(railP.z)-.7535;
    vec2 uvRail=vec2(railP.x*.336,(zRail-sign(zRail)*railP.y)*2.21);
    vec3 grainRail=texture2D(railSatin,uvRail).rgb-.5;
    float lissageRail=.55*fwidth(zRail);
    float filtreRail=min(.018,lissageRail);
    float bandeRail=abs(zRail+.002+.00068*grainRail.r);
    float empreinteRail=1.-smoothstep(.007,.026+filtreRail,bandeRail);
    float poliRail=mix(1.-smoothstep(.023,.037+filtreRail,bandeRail),empreinteRail,.61);
    float echelleRail=.028/(.028+lissageRail);
    float traceRail=dot(grainRail,vec3(.17,.5,.33))*echelleRail;
    roughnessFactor=clamp(.467-.237*poliRail-.11*traceRail,.188,.55);
    diffuseColor.rgb*=mix(vec3(.69,.58,.51),vec3(.932,.964,.977),poliRail);
  #endif
  #ifdef AGRAFE
    // Oxyde clair sur les brides. Leurs retours abrités restent plus sombres.
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.143,.107,.081),.673);
    roughnessFactor=.531;
  #endif
  #ifdef AME_OXYDEE
    float semelle=1.-smoothstep(-.17,-.135,railP.y);
    float brunRail=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(brunRail),.46+.114*semelle)
                    *vec3(.885,.957,1.08)+vec3(.0102,.0108,.0113);
  #endif
`
const fragment=`
  vec3 portance=texture2D(railOmbre,vec2((railP.x+8.)/256.,.5)).rgb;
  float ecart=abs(railP.z);
  float hauteur=max(0.,-railP.y);
  float bordCaisse=1.-smoothstep(.48,2.15+.45*hauteur,ecart);
  float sousEssieu=1.-smoothstep(.46,1.74+.39*hauteur,ecart);
  float roue=exp(-pow(abs(ecart-.754)/(.153+.41*hauteur),2.));
  float ciel=(1.-.505*portance.r*bordCaisse)*(1.-.54*portance.g*sousEssieu);
  float contactRoue=1.-.94*roue*portance.b*exp(-2.1*hauteur);
  #ifdef CHAMPIGNON
    vec3 refletRail=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
    float rayonRail=sign(railP.z)*refletRail.z;
    float exterieurRail=smoothstep(-.36,.74,rayonRail);
    float jourRail=1.;
    #ifdef USE_ENVMAP
      jourRail=smoothstep(.625,.85,envMapIntensity);
    #endif
    // Le ciel et les tubes de la boîte à lumière se lisent sur le congé.
    // La ligne s'élargit à distance, en conservant la même énergie.
    float horizonRail=refletRail.y-.246*rayonRail;
    float ligneRail=.241+.37*fwidth(horizonRail);
    float neonRail=.241/ligneRail*exp(-pow2(horizonRail/ligneRail));
    float cielRail=smoothstep(-.13,.53,refletRail.y);
    float libreRail=1.-portance.r*(.65-.49*exterieurRail);
    float lumiereRail=(.075+.172*cielRail+.248*neonRail)*(.57+.43*libreRail);
    vec3 sourceRail=mix(vec3(.228,.269,.385),vec3(.95,.986,1.),jourRail);
    outgoingLight+=sourceRail*lumiereRail*(.48+.52*poliRail)*(1.+.352*traceRail);
    outgoingLight*=1.-.35*smoothstep(.815,.989,portance.b);
  #endif
  #ifdef AME_OXYDEE
    float patineRail=smoothstep(-.171,-.074,railP.y);
    float nuanceRail=.007+.012*patineRail;
    outgoingLight+=mix(vec3(nuanceRail),vec3(.025,.027,.031),semelle);
  #endif
  #ifdef AGRAFE
    outgoingLight+=vec3(.0153,.0152,.0167);
  #endif
  #ifdef CHAMPIGNON
    float abriRail=1.-.52*portance.r;
    ciel=mix(ciel,abriRail,.61);
  #endif
  #ifdef PLEIN_AIR
    // Sous le carénage en porte-à-faux, la traverse ne voit plus qu’une
    // fraction du ciel. Le décroché du premier bogie est déjà dans portance.
    float nez=smoothstep(-1.06,1.64,railP.x)*(1.-smoothstep(2.89,5.74,railP.x));
    float masque=1.-smoothstep(.59,1.68+.46*hauteur,ecart);
    ciel*=1.-.56*masque*nez;
    // Le volume d’ombre de la motrice ne couvre que les premiers mètres.
    // Prolonger la pénombre sous les voitures au-delà de cette limite.
    float sousTrain=portance.r*smoothstep(18.,31.,railP.x);
    ciel*=1.-.76*sousTrain*masque;
  #endif
  outgoingLight*=vec3(ciel,ciel,ciel+(1.-ciel)*.036)*contactRoue;

  // Débord sous les deux axes optiques. L’ouverture angulaire et la
  // hauteur de chaque lampe déterminent où le faisceau rejoint la voie.
  if(pharesRail[2].r>0. && railP.x<0. && railP.x>-20.){
    vec3 nRail=inverseTransformDirection(normal,viewMatrix);
    float fluxRail=0.;
    for(int i=0;i<2;i++){
      vec3 v=pharesRail[i]-railP;
      vec2 pente=v.yz/v.x;
      vec2 angle=(pente-vec2(.135,0.))/vec2(.4,.217);
      float d2=dot(v,v);
      vec3 direction=v*inversesqrt(d2);
      float direct=max(0.,dot(nRail,direction))*exp(-dot(angle,angle))/(3.+d2);
      #ifdef CHAMPIGNON
        float reflet=smoothstep(.42,.96,dot(refletRail,direction));
        direct*=(.24+.76*reflet)*(.21+.79*poliRail)*(1.+.32*traceRail);
      #endif
      fluxRail+=direct;
    }
    fluxRail*=smoothstep(0.,1.4,-railP.x)*(1.-smoothstep(12.,20.,-railP.x));
    #ifdef CHAMPIGNON
      outgoingLight+=pharesRail[2]*(7.2*fluxRail);
    #else
      outgoingLight+=pharesRail[2]*diffuseColor.rgb*(4.1*fluxRail);
    #endif
  }
`
export function assise(voie,rame,pleinAir=false){
  const textures=new Set()
  const u={value:densites(rame)}
  const phares={get value(){return pharesDeVoie(rame)}}
  voie.traverse(obj=>{
    const m=obj.material
    if(!m?.isMeshStandardMaterial||textures.has(m))return
    textures.add(m)
    const ancien=m.onBeforeCompile, cle=m.customProgramCacheKey()
    if(m.map)m.map.anisotropy=8
    if(m.normalMap)m.normalMap.anisotropy=4
    const type=['LGV_Epaule','LGV_Roulement'].includes(m.name)?'CHAMPIGNON':
      m.name==='LGV_Flanc'?'AME_OXYDEE':m.name==='LGV_Ressort'?'AGRAFE':'TRAVERSE'
    if(type==='AME_OXYDEE')m.metalness=.29
    m.customProgramCacheKey=()=>cle+'-voie-ao-'+type+(pleinAir?'-jour':'')
    m.onBeforeCompile=function(code,r){
      ancien.call(this,code,r)
      code.uniforms.railOmbre=u
      code.uniforms.pharesRail=phares
      if(type==='CHAMPIGNON')code.uniforms.railSatin={value:surface()}
      code.fragmentShader=(pleinAir?'#define PLEIN_AIR\n':'')+'#define '+type+'\nuniform sampler2D railOmbre,railSatin;\nuniform vec3 pharesRail[3];\n'+code.fragmentShader
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+matiere)
        .replace('#include <opaque_fragment>',fragment+'\n#include <opaque_fragment>')
    }
    m.needsUpdate=true
  })
  return r=>{
    const memeModele=r.id===rame.id
    rame=r
    if(memeModele)return
    u.value.dispose()
    u.value=densites(r)
  }
}

