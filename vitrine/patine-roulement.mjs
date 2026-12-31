import {surface} from './vernis.mjs'

// Les positions locales du GLB, en mètres, suivent chaque pièce instanciée.
// Le châssis Jacobs et ses amortisseurs forment un seul maillage multicolore.
const jacobs=[1,0,0,0], moteur=[0,1,0,0], lacet=[0,0,1,0], frein=[0,0,0,1], membrane=[0,0,0,0]
const porteur1N=[jacobs,.962,.278,.475]
const finitions=new Map([
  // Famille, gain en lumière linéaire, métal, rugosité
  ['Bogie · châssis et coussins',[jacobs,1.16,.295,.427]],
  ['Caoutchouc · membrane de suspension',[membrane,1.19,0,.644]],
  ['Bras Laque',[moteur,1.42,.205,.415]],
  ['Acier Panto',[moteur,1.09,.432,.367]],
  ['Portee Rectifiee',[moteur,.96,.83,.297]],
  ['Caoutchouc',[moteur,1.74,0,.639]],
  ['Noir Mat',[moteur,1.46,0,.553]],
  ['Freins et sablières',[frein,1.12,.42,.465]],
  ['Lacet · consoles',[lacet,1.03,.319,.464]],
  ['Lacet · brides',[lacet,1.08,.23,.438]],
  ['Lacet · fourreau',[lacet,.92,.697,.325]],
  ['Lacet · portées',[lacet,.89,.815,.26]],
  ['Lacet · gaine',[lacet,1.13,.02,.56]]
])

const satin=`
  // La seconde projection croise la première sur les faces en retour.
  // Carte mipmappée commune au vernis. Nuages de 115, 36 et 8 mm.
  vec3 pR=pointRoulement;
  vec4 voileR=texture2D(satinRoulement,(pR.xy+pR.z*vec2(.36,.61))*1.09);
  vec4 grainR=texture2D(satinRoulement,(pR.xy-pR.z*vec2(.63,.39))*3.47);
  float reliefR=.53*(voileR.r-.5)+.47*(grainR.r-.5);
  float filmR=.71*reliefR+.15*(voileR.g-.5)+.14*(grainR.a-.5);
  float jacR=familleRoulement.x, motR=familleRoulement.y, lacR=familleRoulement.z;
  float xR=abs(pR.x), hR=pR.y, zR=abs(pR.z);
  float faceR=jacR*smoothstep(1.21,1.223,zR);
  // L'amortisseur inférieur descend de 58 mm/m et change de côté.
  float sR=pR.x*sign(pR.z);
  float hautR=(1.-smoothstep(.529,.538,xR))
             *(1.-smoothstep(.063,.066,length(vec2(hR-.663,zR-1.298))));
  float basR=smoothstep(-.701,-.693,sR)*(1.-smoothstep(-.037,-.029,sR))
            *(1.-smoothstep(.061,.065,length(vec2(hR+.058*sR-.36,zR-1.277))));
  // Aux extrémités des rames à un niveau, les deux tiges rejoignent les
  // boîtes d'essieu en descendant de 64 mm et en rentrant de 55 mm.
  float axeR=(xR-.356)/.984;
  float distR=length(vec2(hR-.509+.064*axeR,zR-1.235+.055*axeR));
  float pistonR=terminalR*smoothstep(.398,.408,xR)*(1.-smoothstep(1.33,1.34,xR))
               *(1.-smoothstep(.068,.072,distR));
  float barreR=pistonR*smoothstep(.474,.482,xR)*(1.-smoothstep(.821,.826,xR));
  float consoleR=faceR*mix(smoothstep(.528,.562,xR)*(1.-smoothstep(.96,.982,xR)),
                           smoothstep(.081,.109,distR)*.54,terminalR);
  float abR=12.1-abs(xR-12.1);
  float futR=lacR*smoothstep(4.38,4.40,abR)*(1.-smoothstep(5.233,5.25,abR))
            *(1.-smoothstep(.074,.079,length(vec2(hR-.476,zR-1.245))));
  float tubeR=mix(jacR*(hautR+basR)+futR,pistonR,terminalR);
  float tigeR=mix(jacR*hautR*(1.-smoothstep(.183,.197,xR)),barreR,terminalR);
  float valeurR=dot(diffuseColor.rgb,vec3(.213,.715,.072));
  float groupeR=jacR+familleRoulement.w;
  float gommeR=max(1.-smoothstep(.03,.16,metalnessFactor),groupeR*(1.-smoothstep(.009,.019,valeurR)));
  float acierR=groupeR*smoothstep(.075,.17,valeurR);
  metalnessFactor=mix(mix(metalnessFactor,.71,acierR),0.,gommeR);
  roughnessFactor=mix(mix(roughnessFactor,.32,acierR),.61,gommeR);
  metalnessFactor=mix(metalnessFactor,.776,tubeR);
  roughnessFactor=mix(roughnessFactor,.283,tubeR);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.64,.703,.773),tubeR*jacR-tigeR);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.79,.824,.883),consoleR);
  diffuseColor.rgb*=mix(vec3(1.),vec3(.814,.887,.977),terminalR);
  metalnessFactor=mix(metalnessFactor,.884,barreR);
  roughnessFactor=mix(roughnessFactor,.234,barreR);

  // Graisse retenue par le joint de boîte et les deux rotules du lacet.
  float dR=length(vec2(xR-demiEmpattement,hR-.452));
  float rR=abs(dR-mix(mix(.067,.061,jacR),.053,terminalR));
  float largeurR=.019+.43*fwidth(dR);
  float jointR=(jacR+motR)*smoothstep(.921+.143*jacR,.939+.143*jacR,zR)
              *(1.-smoothstep(.002,largeurR,rR))*.019/largeurR;
  float oeilR=length(vec2(min(abs(abR-4.354),abs(abR-5.272)),hR-.476));
  float levreR=pistonR*(1.-smoothstep(.006,.026,abs(xR-.833)));
  float huileR=(jointR+levreR+lacR*(1.-smoothstep(.033,.087,oeilR)))*smoothstep(.18,.67,grainR.r);
  float depotR=(1.-smoothstep(.19,1.05,hR))*(.012+.019*voileR.r)*(1.-.7*tubeR);
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.149,.10,.065),depotR);
  diffuseColor.rgb*=1.+.49*filmR;
  roughnessFactor=clamp(mix(roughnessFactor,.237,huileR)+.205*filmR+depotR,.2,.77);
`

const reflet=`
  vec3 nR=inverseTransformDirection(normal,viewMatrix);
  vec3 miroirR=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
  float jourR=1.;
  #ifdef USE_ENVMAP
    jourR=smoothstep(.62,.87,envMapIntensity);
  #endif
  vec3 retourR=mix(vec3(.263,.332,.465),vec3(1.,.992,.974),jourR);
  // Rebond sur la fonte, plus faible dans les creux et sous les longerons.
  float dehorsR=smoothstep(.72,1.16,zR);
  float coteR=smoothstep(.17,.95,abs(nR.z));
  float cielR=smoothstep(-.75,.68,nR.y);
  float coussinR=1.-dot(familleRoulement,vec4(1.));
  float fluxR=(.29+.71*dehorsR)*(.21+.55*coteR+.36*cielR);
  float matR=.0152+.012*cielR+.02*consoleR+.015*coussinR;
  matR=mix(.034+.015*cielR+.032*consoleR+.028*coussinR,matR,jourR);
  matR*=1.-.45*gommeR*(1.-coussinR);
  matR*=1.-.699*coussinR*jourR;
  // Reflet longitudinal. La largeur augmente avec l'empreinte du pixel,
  // à énergie constante, y compris dans les vues orthographiques.
  float penteR=mix(.058,.065*sign(pR.x),terminalR);
  float bandeR=miroirR.y+penteR*miroirR.x-.216;
  float filtreR=.093+.64*fwidth(bandeR);
  float ligneR=.093/filtreR*exp(-pow2(bandeR/filtreR));
  float haloR=exp(-6.*bandeR*bandeR);
  float eclatR=(.009+.024*acierR+.061*tubeR+.043*barreR+.013*huileR)*(.54*haloR+ligneR)*(1.-.87*gommeR);
  outgoingLight*=mix(1.,.78+.11*cielR,tubeR)*(1.-.233*jourR*coussinR);
  outgoingLight+=retourR*fluxR*(matR*(1.-.63*tubeR)+eclatR)*(1.+.397*filmR);
  outgoingLight*=mix(vec3(1.),vec3(.66,.593,.501),huileR);
`

function appliquer(m,finition,horizon){
  const [famille,gain,metal,rugosite]=finition
  m.color.multiplyScalar(gain)
  m.roughness=rugosite
  m.metalness=metal
  if(m.clearcoat)m.clearcoat*=.72
  // Même programme pour toutes les instances, aucun calcul en repère caméra
  // pour les dépôts. Les pièces de la motrice ont deux origines distinctes.
  const cle=m.customProgramCacheKey()+'-eclairement-roulement-v3'
  m.customProgramCacheKey=()=>cle
  m.onBeforeCompile=shader=>{
    shader.uniforms.satinRoulement={value:surface()}
    shader.uniforms.familleRoulement={value:famille}
    shader.uniforms.terminalR={value:Number(finition===porteur1N)}
    shader.uniforms.demiEmpattement={value:horizon?1.5625:1.5}
    const declarations='uniform vec4 familleRoulement; uniform float demiEmpattement; uniform float terminalR; varying vec3 pointRoulement;\n'
    shader.vertexShader=declarations+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // Les deux bogies moteurs du M partagent une matière. Leurs
      // centres sont à 5,505 et 14,866 m dans le repère de la motrice.
      float centreR=position.x< -10.?14.866:5.505;
      pointRoulement=position+vec3(centreR*familleRoulement.y,.452*familleRoulement.w,0.);
    `)
    shader.fragmentShader=declarations+'uniform sampler2D satinRoulement;\n'+shader.fragmentShader
      .replace('#include <lights_physical_fragment>',satin+'\n#include <lights_physical_fragment>')
      .replace('#include <opaque_fragment>',reflet+'\n#include <opaque_fragment>')
  }
  m.needsUpdate=true
}

// Appeler avant vernir() et exclure les matériaux renvoyés du vernis de caisse.
export function patinerRoulement(modele,{id}){
  const traites=new Set()
  const horizon=id==='m'
  let cadre,terminal
  modele.traverse(o=>{
    if(!o.isMesh||!o.material?.isMeshStandardMaterial)return
    let m=o.material
    let finition=finitions.get(m.name)
    if(!finition)return
    const famille=finition[0]
    // Les pantographes emploient eux aussi « Bras Laque » et « Acier Panto ».
    if(famille===moteur&&!['Bogie0550 ','Bogie1487 '].some(prefix=>o.userData.name===prefix+m.name))return
    if(m.customProgramCacheKey().includes('-eclairement-roulement-')){
      traites.add(m)
      return
    }
    if(famille===jacobs){
      // Les porteurs d’extrémité partagent la matière de base avec les
      // bogies articulés, mais la géométrie des tiges est différente.
      if(o.parent.children.some(c=>c.userData.name==='Membranes de suspension')){
        cadre??=m.clone()
        m=o.material=cadre
      }else if((id==='atlantique'||id==='reseau')&&o.userData.name==='Châssis porteur'){
        terminal??=m.clone()
        m=o.material=terminal
        finition=porteur1N
      }else return
    }
    if(traites.has(m))return
    appliquer(m,finition,horizon)
    traites.add(m)
  })
  return traites
}
