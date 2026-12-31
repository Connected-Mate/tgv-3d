// Éclairage de studio sur la base de deux panoramas HDR sous licence CC0.
// La voûte, les panneaux diffuseurs et le sol sont filtrés ensemble dans la
// même carte PMREM. Toute la rame et toutes les caméras partagent cet éclairage.
import * as T from 'three'
import {paintFilm,appliquerFilm,surface} from './vernis.mjs'

const gauss=(x,l)=>Math.exp(-((x/l)**2))
export function cyclorama(hdr,soir){
  const {data,width:w,height:h}=hdr.image
  const lattes=new Float32Array(w)
  const vitres=new Float32Array(w)
  const vantaux=new Float32Array(w)
  const angles=new Float32Array(w)
  for(let i=0;i<w;i++){
    const a=angles[i]=((i+.5)/w-.5)*Math.PI*2
    const montants=Math.abs(Math.cos(a*16+.4))
    const persienne=.84+.16*T.MathUtils.smoothstep(montants,.15,.57)
    const b=Math.abs(a)
    vitres[i]=.11+.87*gauss(b-1.11,.61)+.56*gauss(b-2.27,.68)
    lattes[i]=gauss(b-1.6,.79)*persienne
    vantaux[i]=gauss(b-.62,.087)+gauss(b-2.57,.14)+.46*gauss(b-1.04,.048)+.49*gauss(b-2.31,.048)
  }
  for(let j=0;j<h;j++){
    const elevation=((j+.5)/h-.5)*Math.PI
    const sol=1-T.MathUtils.smoothstep(elevation,-.32,-.012)
    const diffus=.02+gauss(elevation-.78,.97)*.28+.44*sol
    const haut=gauss(elevation-.34,.088)*2.1+gauss(elevation-.135,.054)*.85
    const colonne=.46*gauss(elevation-.39,.36)+1.55*gauss(elevation-.35,.225)
    const softbox=gauss(elevation-.89,.166)*2.4+gauss(elevation-1.245,.095)*1.12
    const salle=gauss(elevation-.166,.17)
    for(let i=0;i<w;i++){
      const n=(j*w+i)*4
      const f=diffus+vitres[i]*haut+softbox*lattes[i]+colonne*vantaux[i]
      // Les sources photographiques restent lisibles à l'horizon.
      const photo=.36+salle*.29
      const retouche=soir?f*.29:f*.72
      for(let k=0;k<3;k++){
        const gain=soir?(.76+.17*k):(.981+.018*k)
        const soleil=soir?Math.min(data[n+k],5.4):Math.min(data[n+k],22)
        data[n+k]=gain*retouche+soleil*photo*(soir?.85:1.04)
      }
    }
  }
  return hdr
}

const projection=`
  varying vec3 tgvWorld;
  varying vec3 tgvLocal;
  uniform sampler2D filmCarte;
  uniform float tgvRare;
`
const bande=`
  // L’acier nu se ternit sous les projections, la partie supérieure reçoit
  // les caissons de lumière du plateau. Les irrégularités restent en place.
  vec3 nTgv=inverseTransformDirection(normal,viewMatrix);
  vec2 zone=vec2(tgvLocal.x*.1214+tgvLocal.z*.071,tgvLocal.y*.209+tgvLocal.z*.055);
  vec4 couches=texture2D(filmCarte,zone);
  float e=clamp(.304+.84*couches.r,0.,1.);
  float dessous=mix(.535,1.,smoothstep(.2,1.63,tgvWorld.y));
  float bords=smoothstep(.72,.989,abs(nTgv.z))*(1.-smoothstep(3.21,4.04,tgvWorld.y));
  vec3 rTgv=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  float refletLong=rTgv.y-.13+.024*rTgv.x-.075*(e-.74)+.014*(couches.g-.48);
  float gris=1.-smoothstep(.019,.12,abs(diffuseColor.g-diffuseColor.r));
  float refletTranche=exp(-refletLong*refletLong*67.)*(.44+e*.72);
  float lisere=exp(-abs(rTgv.y-.053+rTgv.x*.035)*31.);
  vec3 halo=vec3(.817,.9,1.)*(.024*refletTranche+.014*lisere);
  float etage=mix(.844,1.038,smoothstep(.87,2.911,tgvWorld.y));
  outgoingLight*=dessous*mix(1.,etage,bords);
  outgoingLight+=bords*(.47+.53*gris)*halo*(.32+tgvRare*.71);
  outgoingLight*=1.+(e-.712)*(.092+.063*tgvRare);

  // Dans chaque extrémité du studio, une boîte à lumière au plafond
  // accompagne le galbe du nez. Intersection dans le repère du train,
  // commune aux pièces mécaniques et aux inscriptions peintes.
  float boutFini=min(avantMotrice,arriereMotrice);
  float inversionFini=avantMotrice<arriereMotrice?1.:-1.;
  float yFini=max(.06,rTgv.y);
  float renvoi=(8.17-tgvWorld.y)/yFini;
  vec2 portee=vec2(boutFini,tgvWorld.z)+renvoi*vec2(inversionFini*rTgv.x,rTgv.z);
  float raccord=1.-smoothstep(4.72,10.87,boutFini);
  float forme=smoothstep(.04,.31,rTgv.y)*smoothstep(.056,.274,nTgv.y);
  float prise=smoothstep(-7.23,-4.06,portee.x)*(1.-smoothstep(13.71,19.74,portee.x));
  float traverse=abs(portee.y+.174*portee.x);
  float dBande=traverse-3.982;
  float tendre=max(.215,1.58*roughnessFactor+.117);
  float ecartBande=abs(dBande)-.493;
  float masqueBoite=1.-smoothstep(-tendre,tendre,ecartBande);
  float lisiere=exp(-pow(abs(dBande+.764)/(.196+.415*tendre),2.));
  float nappe=exp(-dBande*dBande/(1.76*1.76));
  float energie=prise*forme*raccord*(.71*masqueBoite+.16*lisiere+.167*nappe);
  float finaleJour=1.;
  #ifdef USE_ENVMAP
    finaleJour=smoothstep(.61,.871,envMapIntensity);
  #endif
  // Reflet large et frais du ciel sur l’acier des anciennes motrices.
  // Une couche spéculaire couvre d’un seul tenant les chiffres et les tôles.
  float fraicheur=tgvRare*finaleJour*dessous;
  float courbeLarge=exp(-19.*(refletLong-.16)*(refletLong-.16));
  float cielHaut=.29+.35*smoothstep(-.05,.31,rTgv.y)+.36*courbeLarge;
  float acier=clamp(bords+.62*forme*raccord,0.,1.);
  outgoingLight*=vec3(1.)+fraicheur*gris*acier*vec3(-.029,.025,.073);
  outgoingLight+=vec3(.008,.015,.029)*fraicheur*cielHaut*acier;
  float f0=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),4.);
  vec3 teinteFini=mix(vec3(.085,.126,.213),vec3(.973,1.,1.02),finaleJour);
  outgoingLight+=teinteFini*energie*mix(.122,.091,tgvRare)*(.94+1.53*f0);
`

// Les jupes absorbent les projections des roues. La pellicule sous la
// lèvre est plus mate que le reste de la tôle. Le grain se déplace avec
// le train et le filtrage des mipmaps le fait disparaître avec la distance.
const sable=`
  vec2 zoneJupe=vec2(tgvWorld.x*.192+tgvWorld.z*.069,tgvWorld.y*.881+.019*tgvWorld.x);
  vec4 patineJupe=texture2D(filmCarte,zoneJupe);
  float hauteurJupe=1.-smoothstep(.54,1.12,tgvWorld.y);
  float depotJupe=smoothstep(.32,.68,.67*patineJupe.r+.33*couches.r);
  float matJupe=hauteurJupe*(.32+.68*depotJupe);
  float poudre=.49*(patineJupe.r-.5)+.28*(patineJupe.g-.5)+.23*(grain.r-.5);
  float planJupe=smoothstep(.61,.849,abs(nTgv.z))*(1.-smoothstep(1.036,1.074,tgvWorld.y));
  vec3 palier=outgoingLight*(vec3(1.02,.985,.955)+.262*poudre-.147*matJupe);
  palier+=vec3(.0076,.0051,.0024)*matJupe*(.39+.61*finaleJour);
  outgoingLight=mix(outgoingLight,palier,planJupe);
`

export function vernir(m,spec){
  const nom=m.name.toLowerCase()
  if(!m.isMeshStandardMaterial||m.transparent&&!/identite|marquage/.test(nom))return
  const tole=/blanc ceramique|gris perle|masque|frenchberry|bas de caisse|flanc|identite|marquage|pavillon|pare brise|car.nage|^finition · (?:edebe7|292a30|343943|c5c9ce|515663|a6abb2|d0d5da|e4e6e5|929ca6|3c4656|d41450|293443|edece.|e3e3e.|464d57|1b1e25|202c35|b7bdc3|808995|d7d8da|ffffff|be0a43)/.test(nom)
  const jupe=spec.decks===1&&/^finition · (?:777576|858280|93908d)/.test(nom)
  if(!tole&&!jupe&&!m.clearcoat)return
  if(/optique|diode|accessoire|bouton|palier|sièges|bogie|lanterne/.test(nom))return
  const vieux=spec.decks===1
  const lib={boutsRame:{value:new T.Vector3(0,-spec.length,vieux?.618:.382)}}
  const cache=m.customProgramCacheKey(),hook=m.onBeforeCompile
  m.customProgramCacheKey=()=>cache+(jupe?'-tgv-jupe-v4':'-tgv-laque-v3')
  m.onBeforeCompile=function(shader,gl){
    hook.call(this,shader,gl)
    appliquerFilm(shader,lib)
    shader.uniforms.filmCarte={value:surface()}
    shader.uniforms.tgvRare={value:vieux?1:0}
    shader.vertexShader='varying vec3 tgvWorld;\nvarying vec3 tgvLocal;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
        tgvLocal=transformed;
        tgvWorld=(modelMatrix*vec4(transformed,1.)).xyz;
        tgvWorld.x=-tgvWorld.x;
        #include <project_vertex>
      `)
    shader.fragmentShader=projection+shader.fragmentShader
      .replace('#include <opaque_fragment>',paintFilm+bande+(jupe?sable:'')+'\n#include <opaque_fragment>')
  }
}
