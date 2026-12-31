import {surface} from './vernis.mjs'

// Les motrices ont trois pièces. Les remorques regroupent arbre, voile,
// jante et table sur le même maillage, avec les creux peints aux sommets.
const pieces=new Map([
  // gain linéaire, métal, rugosité
  ['Jante',[1.89,.57,.504]],
  ['Disque',[.95,.704,.371]],
  ['Frette',[.91,.775,.359]],
  ['Jante · roue monobloc de remorque',[1.16,.565,.493]]
])

const usinage=`
  // Dans les cinq GLB, l'axe local est Z et les cotes sont en mètres.
  float rayonB=length(pointBandage.xy), largeurB=abs(pointBandage.z);
  float roueB=smoothstep(.136,.172,rayonB);
  float janteB=smoothstep(.376,.402,rayonB);
  float tableB=smoothstep(.443,.451,rayonB)*smoothstep(.709,.721,largeurB)
               *(1.-smoothstep(.808,.821,largeurB));
  float chantB=smoothstep(.43,.447,rayonB)*smoothstep(.797,.813,largeurB);
  vec4 grainB=texture2D(carteBandage,1.53*pointBandage.xy+pointBandage.z*vec2(.73,-.84));
  float depotB=.77*(grainB.r-.5)+.23*(grainB.a-.5);

  // La carte commune contient deux grains allongés perpendiculaires.
  // Une seule lecture pour les cercles du tour et les lignes du rail.
  vec4 tourB=texture2D(carteBandage,vec2(2.38*largeurB,2.13*rayonB));
  float cerclesB=(tourB.b-.5)*(1.-smoothstep(.0008,.0034,fwidth(rayonB)));
  float tracesB=(tourB.g-.5)*(1.-smoothstep(.0007,.003,fwidth(largeurB)));
  float striesB=mix(cerclesB,tracesB,tableB)*roueB;
  float porteeB=largeurB+.011*depotB;
  float railB=tableB*smoothstep(.724,.747,porteeB)*(1.-smoothstep(.762,.798,porteeB));
  float poliB=max(chantB,.64*tableB+.36*railB);

  // Oxyde discret sur le voile et à la racine de la jante. La luminance
  // conserve l'occlusion des sommets et les sillons des roues monoblocs.
  // Les trois sillons fins du tour ont été gravés dans le maillage des
  // roues monoblocs. Atténuer uniquement leur albédo, le relief demeure.
  float voileB=smoothstep(.178,.208,rayonB)*(1.-smoothstep(.341,.363,rayonB))
               *smoothstep(.746,.765,largeurB)*(1.-smoothstep(.778,.799,largeurB));
  vec3 teinteB=mix(diffuseColor.rgb,vec3(.117,.098,.083),.46*voileB);
  float valeurB=dot(teinteB,vec3(.213,.715,.072));
  vec3 brutB=mix(teinteB,valeurB*vec3(.953,.99,1.032),.81+.16*depotB);
  brutB*=1.+.527*depotB+.105*striesB;
  vec3 acierB=vec3(.396,.423,.451)*(.84+.46*valeurB+.29*depotB+.107*striesB);
  diffuseColor.rgb=mix(diffuseColor.rgb,mix(brutB,acierB,poliB),roueB);
  metalnessFactor=mix(metalnessFactor,.894,poliB);
  roughnessFactor=mix(roughnessFactor,.246,poliB)+roueB*(.137*depotB-.082*striesB);
`

const reflet=`
  // Retour du plateau sur le flanc et reflet satiné sur le chanfrein.
  // Le filet s'élargit en s'atténuant lorsqu'il passe sous le pixel.
  vec3 miroirB=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
  float ecartB=miroirB.y+.058*miroirB.x-.216;
  float filtreB=.099+.63*fwidth(ecartB);
  float filetB=.099/filtreB*exp(-pow2(ecartB/filtreB));
  float jourB=1.;
  #ifdef USE_ENVMAP
    jourB=smoothstep(.62,.87,envMapIntensity);
  #endif
  vec3 retourB=mix(vec3(.24,.325,.472),vec3(.988,.993,1.),jourB);
  float reliefB=smoothstep(.021,.132,valeurB)*roueB*smoothstep(.69,.77,largeurB);
  float matB=reliefB*(.014+.009*janteB)*(1.-.7*poliB);
  float satinB=(.012*reliefB+.086*poliB+.043*railB)*filetB;
  outgoingLight+=retourB*(matB+satinB)*(1.+.53*depotB+.104*striesB);
`

export function polirRoue(m){
  if(!m?.isMeshStandardMaterial)return false
  const piece=pieces.get(m.name)
  if(!piece)return false
  const cle=m.customProgramCacheKey(), marque='-eclairement-bandage-v1'
  if(cle.includes(marque))return true
  const [gain,metal,rugosite]=piece
  m.color.multiplyScalar(gain)
  m.metalness=metal
  m.roughness=rugosite
  const precedent=m.onBeforeCompile
  m.customProgramCacheKey=()=>cle+marque
  m.onBeforeCompile=function(shader,gl){
    precedent.call(this,shader,gl)
    shader.uniforms.carteBandage={value:surface()}
    const point='varying vec3 pointBandage;\n'
    shader.vertexShader=point+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\npointBandage=position;')
    shader.fragmentShader=point+'uniform sampler2D carteBandage;\n'+shader.fragmentShader
      .replace('#include <lights_physical_fragment>',usinage+'\n#include <lights_physical_fragment>')
      .replace('#include <opaque_fragment>',reflet+'\n#include <opaque_fragment>')
  }
  m.needsUpdate=true
  return true
}
