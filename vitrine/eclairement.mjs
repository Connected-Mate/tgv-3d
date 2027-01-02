import {DoubleSide} from 'three'
import {positionDossier,etoffe} from './garniture.mjs'
import {surface} from './vernis.mjs'
import {distinguerHublots,eclairageAcces} from './sas.mjs'
// Les GLB extérieurs ont leurs propres sièges, habillages et luminaires.
// Les positions sont en mètres, la cabine active se trouve du côté x = 0.
const vitres=new Set([
  'Pare Brise Feuillete',
  'Verre Cabine M','Vitrage · 141414','Vitrage · 27323E'
])

function usage(m,spec) {
  const nom=m.name
  if(nom==='Porte · contreparement')return 'parement'
  if(m.userData?.hublot)return 'hublot'
  if(m.transparent){
    if(/^(Vitrage · A7BBC8|Vitrage lanterne 1N|Glace [oO]ptique( arrière)?)$/.test(nom))return 'projecteur'
    if(nom==='Baie Inoui'||nom==='Vitrage · baie voyageurs')return 'baie'
    return vitres.has(nom)?'verre':null
  }
  if(spec.decks===1&&nom==='Finition · 1D1D23')return 'soufflet'
  if(spec.decks===1&&nom==='Finition · 20232B')return 'cuvelage'
  if((spec.id==='duplex'||spec.id==='oceane')&&
     /^(Finition · (EDEBE7|292A30|FFFFFF|515663|A6ABB2|C5C9CE)|Métal · CBCDD3)$/.test(nom))return 'doublure'
  if(nom==='Salon · sous les baies'||nom==='Store Remorque')return 'salon'
  if(nom==='Salon · liseuses et rampes')return 'rampe'
  if(/^Palier · (stratifié|sol antidérapant|inox brossé|mains courantes|plinthes laquées)$/.test(nom))return 'palier'
  if(/^(Poste · habillage |Cabine M • |Conduite · (coque anthracite|liseré métal|dos de casquette))/.test(nom))return 'poste'
}

// Le verre conserve le reflet HDR de la carrosserie. Les diffuseurs proches
// du studio se projettent dans la direction du reflet, à l'échelle de la rame.
const feuilletage=`
  vec3 pBaie=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 rBaie=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
  vec3 nBaie=inverseTransformDirection(normal,viewMatrix);
  float faceBaie=clamp(abs(dot(normal,geometryViewDir)),0.,1.);
  float voyageur=smoothstep(.57,.687,diffuseColor.a);
  float derriere=smoothstep(.63,1.15,abs(pBaie.z))*
    smoothstep(.34,.90,abs(nBaie.z))*(1.-step(0.,pBaie.z*(cameraPosition.z-pBaie.z)));

  // Absorption dans le feuilletage puis perte de transmission à incidence
  // rasante. Le panneau opposé retient le blanc du fond de studio.
  float rasante=1.-faceBaie;
  float fresnelBaie=rasante*rasante*rasante*rasante*rasante;
  float trajet=inversesqrt(1.-.434*(1.-faceBaie*faceBaie));
  float transmissionBaie=mix(.405,.296,voyageur)+nuitVerre*mix(.221,.181,voyageur);
  float apercu=1.-pow(transmissionBaie,trajet)*(1.-fresnelBaie);
  diffuseColor.a=mix(apercu,.964,derriere);

  // Projection sur le plafond à 9,4 m et les murs latéraux à ±12 m.
  // Distances angulaires sans division par une direction rasante.
  float fleche=.0042*sin(pBaie.x*2.83+pBaie.y*.94)+.0016*sin(pBaie.y*6.37-pBaie.x);
  float plafond=abs((9.4-pBaie.y)*rBaie.z+pBaie.z*rBaie.y)-5.25*rBaie.y;
  float paroi=(12.-abs(pBaie.z))*rBaie.y+(pBaie.y-4.57)*abs(rBaie.z);
  float haut=smoothstep(.46,.69,rBaie.y);
  float ecart=mix(paroi*.094,plafond*.154,haut)+fleche;
  float visible=mix((1.-smoothstep(.42,.59,rBaie.y))*smoothstep(.06,.32,abs(rBaie.z)),
                    smoothstep(.57,.72,rBaie.y),haut);

  // Deux interfaces légèrement décalées. Le liseré s'élargit et perd
  // en intensité sous le pixel, y compris dans la vue de profil.
  float largeur=.009+.62*fwidth(ecart);
  vec2 bord=vec2(ecart+.071,ecart+.058)/largeur;
  float filet=dot(exp(-bord*bord),vec2(.009,.0026))/largeur;
  float panneau=1.-smoothstep(.046,.142,abs(ecart));
  float diffusion=exp(-19.*ecart*ecart);
  float source=visible*(.49*panneau+.35*diffusion+.26*filet);

  // Three calcule déjà le terme de Fresnel du verre et du vernis.
  // Une compression douce évite les éclats de lumière ponctuels sur la vitre.
  vec3 miroir=max(vec3(0.),outgoingLight-totalDiffuse);
  miroir/=1.+1.7*max3(miroir);
`
const verre=feuilletage+`
  float ciel=smoothstep(-.044,.29,rBaie.y);
  vec3 film=vec3(.008,.013,.018)+ciel*vec3(.016,.029,.052);
  vec3 studio=vec3(.108,.139,.176)*source*(.73+.39*rasante+.43*fresnelBaie);
  vec3 teinte=mix(vec3(1.),vec3(.19,.235,.31),nuitVerre);
  outgoingLight=miroir+totalDiffuse*vec3(.50,.54,.59)+(film+studio)*teinte;
  outgoingLight=mix(outgoingLight,outgoingLight*.187+vec3(.007,.013,.024),derriere);
`

// Le paysage se réfléchit à l'infini. La tôle basse et les grands panneaux
// se reflètent à douze mètres, sur le même mur que dans les hublots du sas.
function baie(spec){
  return feuilletage+`
  vec3 rayon=normalize(rBaie+vec3(0.,fleche,0.));
  float filtre=.004+.63*fwidth(rayon.y);
  float ciel=smoothstep(.009-filtre,.031+filtre,rayon.y);
  vec3 paysage=mix(vec3(.155),vec3(.39,.46,.58),ciel);
  #ifdef ENVMAP_TYPE_CUBE_UV
    paysage=textureCubeUV(envMap,envMapRotation*rayon,.055).rgb*envMapIntensity;
  #endif
  paysage/=1.+.62*max3(paysage);

  // Le pas des montants reste continu d'une voiture à l'autre. Atténuer
  // les bords quand la perspective les réduit à moins d'un pixel.
  float faceMur=abs(rayon.z);
  vec2 mur=pBaie.xy+(12.-abs(pBaie.z))*rayon.xy/max(.15,faceMur);
  vec2 flou=.67*fwidth(mur);
  float portee=smoothstep(.16,.47,faceMur)*(1.-smoothstep(.42,1.52,flou.x));
  float joint=abs(mod(mur.x+1.53,3.06)-1.53);
  float montant=1.-smoothstep(.013,.085+flou.x,joint);
  float nappe=.5+.5*cos(mur.x*.51333);
  float base=mur.y-1.785;
  float tole=1.-smoothstep(-.12-flou.y,.05+flou.y,base);
  float tranche=.031+flou.y;
  float arete=exp(-pow(abs(base+.054)/tranche,2.))*.031/tranche;
  float panneauMur=smoothstep(-.03-flou.y,.57+flou.y,base)*
    (1.-smoothstep(2.42,3.71,base))*(.23+.77*nappe)*(1.-.81*montant);
  float acierMur=tole*exp(-1.47*base*base)*(.33+.67*nappe);

  // Le ciel prend une teinte plus froide au-dessus de la ligne des arbres.
  // Le spéculaire de Three inclut déjà le vernis et sa propre réflexion HDR.
  vec3 reflet=paysage*mix(vec3(.033,.041,.046),vec3(.138,.205,.317),ciel);
  reflet+=vec3(.016,.039,.084)*ciel*(1.-smoothstep(.11,.78,rayon.y));
  reflet+=vec3(.094,.132,.179)*source;
  reflet+=portee*(vec3(.058,.075,.097)*panneauMur+
    vec3(.034,.036,.038)*acierMur+vec3(.074,.089,.104)*arete);
  float renvoi=.83+.41*rasante+2.67*fresnelBaie;
  vec3 ambiance=mix(vec3(1.),vec3(.14,.19,.28),nuitVerre);
  // Ton du vitrage athermique de la voiture. La lumière intérieure
  // conserve sa température de couleur une fois la nuit tombée.
  vec3 filtreJour=${spec.decks===1?'vec3(1.043,.958,.732)':'vec3(.967,.961,.913)'};
  reflet*=mix(filtreJour,vec3(1.),nuitVerre);
  ${spec.decks===1?`
    // Retour du quai et du soubassement sur le verre feuilleté.
    // Les faces presque parallèles à la visée reprennent davantage de ciel.
    float jourQuai=(1.-nuitVerre)*(.74+.91*rasante);
    float plinthe=smoothstep(-.02-flou.y,.075+flou.y,mur.y);
    float retourMur=portee*plinthe*(1.-smoothstep(1.65,2.1,mur.y));
    float buse=mix(.26,.82,nappe)*(.98-.57*montant);
    float inox=exp(-pow(abs(mur.y-.48)/(.033+flou.y),2.))*.033/(.033+flou.y);
    float beton=smoothstep(.647-flou.y,1.31+flou.y,mur.y);
    float horizon=mix(1.-ciel,.45+.26*beton,portee*plinthe*(1.-smoothstep(1.55,2.46,mur.y)));
    vec3 carreau=mix(vec3(.014,.019,.02),vec3(.011,.016,.018),plinthe);
    vec3 basQuai=carreau+vec3(.054,.078,.073)*paysage;
    reflet+=jourQuai*basQuai*horizon*(.66+.34*exp(-5.4*rayon.y*rayon.y));
    reflet+=jourQuai*retourMur*vec3(.823,.97,1.)*
      (.009+.052*buse*(.45+.55*beton)+.043*inox);
  `:''}
  outgoingLight=.21*totalDiffuse+.24*miroir+reflet*ambiance*renvoi;
  // La seconde baie retient le blanc du cyclorama derrière les sièges.
  outgoingLight=mix(outgoingLight,vec3(.006,.011,.017)+.115*outgoingLight,derriere);
  diffuseColor.a=mix(apercu+(1.-apercu)*.145*(1.-nuitVerre),.987,derriere);

  // Le soir, les panneaux du studio glissent sur la première glace.
  // La seconde renvoie la lumière du salon derrière les dossiers.
  if(nuitVerre*serviceRame>0.){
    vec3 froid=vec3(.017,.029,.043)*portee*(panneauMur+.42*acierMur);
    float etage=${spec.decks===1?'0.':'step(2.58,pBaie.y)'};
    float appui=${spec.decks===1?'1.797':spec.id==='m'?'mix(1.278,3.071,etage)':'mix(1.433,3.121,etage)'};
    float diffuseur=${spec.decks===1?'2.507':spec.id==='m'?'mix(2.195,4.029,etage)':'mix(2.296,4.051,etage)'};
    float retrait=abs(pBaie.z)-${spec.decks===1?'1.191':'mix(.919,.742,etage)'};
    // Projection dans le plan transversal de la voiture. La tablette
    // claire et le diffuseur n'ont ni la même profondeur ni le même flou.
    float pente=rayon.y/max(.24,faceMur);
    float bas=pBaie.y+.19*pente-appui+.044;
    float hautSalon=pBaie.y+retrait*pente-diffuseur;
    float douceur=.023+.68*fwidth(hautSalon);
    float trait=exp(-pow(abs(hautSalon)/douceur,2.))*.023/douceur;
    float rebond=.044*exp(-48.*bas*bas)+.038*exp(-9.*hautSalon*hautSalon);
    vec3 chaud=vec3(1.,.647,.36)*(rebond+.096*trait)*smoothstep(.24,.62,faceMur);
    outgoingLight+=mix(froid,chaud,derriere);
  }
`
}

// Une partie de la lumière du foyer se diffuse dans la face externe.
// L'écart est mesuré en mètres jusqu'au rayon de visée. Le point brillant
// se déplace par rapport au bord de la glace lorsqu'on tourne la rame.
function projecteur(spec){
  const simple=spec.decks===1
  const pse=spec.id==='patrick'
  const avant=pse?'vec3(1.104,1.775,.765)':simple?'vec3(1.104,1.763,.846)':'vec3(1.075,1.948,.787)'
  const arriere=pse?'vec3(.974,1.775,.485)':simple?'vec3(.974,1.766,.550)':'vec3(1.046,1.97,.608)'
  return `
  vec3 pCabochon=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 regard=inverseTransformDirection(geometryViewDir,viewMatrix);
  vec3 refletGlace=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);
  float angleGlace=1.-clamp(dot(geometryViewDir,normal),0.,1.);
  float tension=sin(5.*pCabochon.z+2.55*pCabochon.x)*.023;
  float t=refletGlace.y+.139*refletGlace.x-.21*refletGlace.z+tension;
  float caisson=exp(-32.*(t-.879)*(t-.879));
  float raie=exp(-514.*(t-.772)*(t-.772));
  float haut=exp(-282.*(t-.937)*(t-.937));
  float eteint=1.-.73*nuitVerre;
  vec3 interieur=totalDiffuse*.029+max(outgoingLight-totalDiffuse,vec3(0.))*.622;
  vec3 speculaire=vec3(.841,.948,1.)*eteint*(.27*caisson+.17*raie+.067*haut);
  // Le deuxième reflet suit la normale du cabochon, la paroi du fond
  // reste visible derrière la glace lorsque le point de vue change.
  float flouGlace=t-.476+.122*refletGlace.z-.084*refletGlace.x;
  float bandeVoute=exp(-21.*flouGlace*flouGlace);
  float bordVoute=exp(-352.*(flouGlace-.126)*(flouGlace-.126));
  float doubleVoute=exp(-865.*(flouGlace-.158)*(flouGlace-.158));
  speculaire+=vec3(.797,.897,1.)*eteint*(.184*bandeVoute+.147*bordVoute+.057*doubleVoute);
  outgoingLight=interieur+speculaire+vec3(.009,.014,.021);
  diffuseColor.a=max(.231,diffuseColor.a)+.201*pow(angleGlace,3.)+.09*caisson+.048*bandeVoute;
  ${spec.id==='m'?'':`
  float longueurRame=${spec.length.toFixed(5)};
  bool rouge=pCabochon.x>longueurRame*.5;
  vec3 foyer=rouge?${arriere}:${avant};
  if(rouge)foyer.x=longueurRame-foyer.x;
  foyer.z*=sign(pCabochon.z);
  vec3 ecart=cross(foyer-pCabochon,regard);
  float rCarre=dot(ecart,ecart);
  float sensRampe=rouge?-1.:1.;
  float plafondGlace=(8.17-pCabochon.y)/max(.044,refletGlace.y);
  float proximite=rouge?longueurRame-pCabochon.x:pCabochon.x;
  vec2 porteeGlace=vec2(proximite,pCabochon.z)+plafondGlace*vec2(sensRampe*refletGlace.x,refletGlace.z);
  float traversee=porteeGlace.x+.247*porteeGlace.y;
  float valeur=traversee-${simple?'2.21':'1.273'};
  float rampe=(1.-smoothstep(5.2,9.3,abs(porteeGlace.y)))*smoothstep(.15,.55,refletGlace.y);
  float cibleVitre=rampe*(.149*exp(-2.87*valeur*valeur)+.43*exp(-39.*valeur*valeur)
                          +.193*exp(-113.*(valeur-.364)*(valeur-.364)));
  outgoingLight+=vec3(.817,.903,1.)*cibleVitre*eteint;
  diffuseColor.a+=.115*cibleVitre;
  float alignement=regard.x*(rouge?1.:-1.);
  float intensite=step(.02,serviceRame)*smoothstep(.05,.71,alignement);
  float voile=.272*exp(-62.*rCarre)+1.58*exp(-188.*rCarre);
  voile+=(rouge?1.85:${simple?'4.4':'3.32'})*exp(-962.*rCarre);
  vec3 nuance=rouge?vec3(1.,.008,.014):vec3(1.,.862,.642);
  outgoingLight+=voile*intensite*nuance*mix(.784,1.15,nuitVerre);
  `}
  `
}

const repere=`
  // vViewPosition inclut les transformations des pièces et des instances.
  vec3 lieu=cameraPosition-vViewPosition*mat3(viewMatrix);
  vec3 axe=inverseTransformDirection(normal,viewMatrix);
  float hauteur=lieu.y;
  float flanc=abs(lieu.z);
`

// Une partie de la lumière diffuse du bandeau de toit revient sur la crête
// de chaque onde. Les talons et le fond des plis restent en pénombre.
// On isole le soufflet, le même caoutchouc sert aussi au train de roulement.
function plis(spec) {
  if(spec.decks!==1)return ''
  const [,r2]=spec.caisses
  const fin=spec.caisses.at(-1).x
  return repere+`
  float centrePli=lieu.x-${r2.x.toFixed(5)};
  float appuiPli=mod(centrePli+${(r2.length*.5).toFixed(5)},${r2.length.toFixed(5)})-${(r2.length*.5).toFixed(5)};
  if(abs(appuiPli)<.1261 && centrePli>-.127 && lieu.x<${(fin+.127).toFixed(5)} &&
     hauteur>1.139 && (flanc>1.238 || hauteur>3.104)){
    float nervure=abs(mod(appuiPli+.018,.036)-.018);
    float degage=1.-smoothstep(.0008,.0174,nervure);
    float lampe=clamp(dot(axe,normalize(vec3(-.72,.44,.74*sign(lieu.z)))),0.,1.);
    float chant=smoothstep(.86,2.65,hauteur);
    float biais=pow(1.-clamp(dot(geometryViewDir,normal),0.,1.),4.);
    float variation=.979+.027*sin(hauteur*2.7+lieu.x*27.)+.017*sin(hauteur*20.+lieu.x*8.);
    float cielPli=smoothstep(2.83,3.407,hauteur);
    float relief=(.0032+degage*(.014+.026*lampe+.01*biais+.015*cielPli))*(.85+.15*chant)*variation;
    outgoingLight+=relief*mix(vec3(.934,.973,1.),vec3(.423,.493,.616),nuitVerre);
  }`
}

// À la jonction motrice-remorque, la gomme recouvre aussi la bande
// de renfort. Le repère absolu exclut les talons des soufflets Jacobs.
function gommeTerminale(shader,spec){
  shader.fragmentShader=shader.fragmentShader.replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    vec3 pointJoint=cameraPosition-vViewPosition*mat3(viewMatrix);
    pointJoint.x=min(pointJoint.x,${spec.length.toFixed(5)}-pointJoint.x)-${spec.power.toFixed(5)};
    float bordJoint=abs(pointJoint.x);
    float filtreJoint=.5*fwidth(pointJoint.x);
    bool terminal=bordJoint<.176 && pointJoint.y>.3929 &&
      (abs(pointJoint.z)>1.12 || pointJoint.y>3.57);
    if(terminal){
      diffuseColor.rgb=vec3(.01764,.01681,.01850);
      roughnessFactor=.716;
      metalnessFactor=.026;
    }`).replace('#include <opaque_fragment>',`
    if(terminal){
      // La lèvre culmine à 113 mm de l’axe, le creux est à 92 mm.
      vec3 nJoint=inverseTransformDirection(normal,viewMatrix);
      float cielJoint=clamp(.65+.38*nJoint.y,.2,1.);
      float biaisJoint=1.-clamp(dot(normal,geometryViewDir),0.,1.);
      float fJoint=min(.015,filtreJoint);
      float levre=1.-smoothstep(.002,.016+fJoint,abs(bordJoint-.113));
      float creux=1.-smoothstep(.001,.012+fJoint,abs(bordJoint-.092));
      float reliefJoint=(.021*levre-.009*creux)*(.012/(.012+filtreJoint));
      float retourJoint=(.019+reliefJoint+.013*biaisJoint*biaisJoint)*cielJoint;
      outgoingLight+=retourJoint*mix(vec3(1.,.992,.98),vec3(.18,.24,.33),nuitVerre);
    }
    #include <opaque_fragment>`)
}

function salon(spec) {
  const simple=spec.decks===1,m=spec.id==='m'
  const plafond=simple?'3.11':m?'(haut ? 4.03 : 2.195)':'(haut ? 4.05 : 2.296)'
  return repere+`
    bool haut=${simple?'false':'hauteur>2.385'};
    float ecart=max(.0,${plafond}-hauteur);
    // Deux lignes sous les porte-bagages, au pas des vrais diffuseurs.
    vec2 vers=vec2((haut?.742:.919)*sign(lieu.z)-lieu.z,ecart);
    float d2=dot(vers,vers);
    float direct=max(0.,dot(axe.zy,vers))*inversesqrt(d2+.035);
    float ruban=(.28+.93*direct)/(1.+2.65*d2);
    float retour=.46+.42*(1.-smoothstep(.06,1.35,ecart))+.21*axe.y;
    float ombre=1.-.33*smoothstep(.04,1.12,-lieu.z*sign(cameraPosition.z));
    float energie=max(.18,retour+ruban)*ombre;
    vec3 teinte=mix(vec3(1.,.693,.405),vec3(1.,.762,.523),float(haut));
    vec3 tissu=diffuseColor.rgb+vec3(.021,.017,.012);
    outgoingLight=outgoingLight*.38+tissu*teinte*energie*serviceRame*${m?'1.29':'1.57'};
    ${etoffe}
  `
}

function poste(spec) {
  const [x,y]=spec.decks===1?[4.965,3.75]:spec.id==='m'?[5.375,3.5]:[4.495,3.65]
  return repere+`
    // Plafonnier de lecture et rebond sur la cloison derrière le siège.
    // À l'autre extrémité le diffuseur reste en veille (0,18 contre 1,46).
    float avant=1.-step(10.,lieu.x);
    vec3 source=vec3(mix(${(spec.length-x).toFixed(3)},${x},avant),${y},clamp(lieu.z,-.47,.47));
    vec3 vers=source-lieu;
    float d2=dot(vers,vers);
    float direct=max(0.,dot(axe,vers))*inversesqrt(.04+d2);
    float halo=(.33+1.23*direct)/(1.+1.15*d2);
    float retour=.31+.23*smoothstep(2.42,3.56,hauteur)+.11*axe.y;
    float flux=(halo+retour)*mix(.123,1.,avant);
    vec3 garniture=diffuseColor.rgb+vec3(.012,.009,.006);
    outgoingLight=outgoingLight*.65+garniture*vec3(2.23,1.21,.515)*flux*serviceRame;
  `
}

// Centre du pare-brise du M à 1,325 m en avant du plafonnier.
const baiePosteM=`
      vec3 entree=vec3(source.x+mix(1.325,-1.325,avant),3.22,0.)-lieu;
      float jour=max(0.,dot(axe,entree))*inversesqrt(.22+dot(entree,entree));`
const jourM={
  // Les deux reflets du panneau sont déjà dans studio. Conserver le reflet HDR.
  feuillete:`
    if(nuitVerre<.5){
      float passage=pow(.592,trajet)*(1.-fresnelBaie);
      diffuseColor.a=1.-passage;
      vec3 retour=studio*vec3(1.23,1.14,1.04);
      outgoingLight=miroir+.16*totalDiffuse+film*vec3(1.,.73,.54)+retour;
    }`,
  parois:`
    if(nuitVerre<.5){
      // Lumière du ciel sur la cloison et les joues, amortie sous les appuis.
      ${baiePosteM}
      float ouverture=.14+.36*smoothstep(2.19,3.28,hauteur)+.4*jour+.38*halo;
      outgoingLight=outgoingLight*vec3(.98,.91,.74)+
        diffuseColor.rgb*vec3(1.26,.94,.52)*ouverture;
    }`,
  sellerie:`
    if(nuitVerre<.5){
      // La baie éclaire la face du dossier. Les arrondis supérieurs
      // reprennent la lumière de la voûte, sauf sous l’appuie-tête.
      ${baiePosteM}
      float ombre=(1.-smoothstep(.102,.194,flanc))*
        smoothstep(2.695,2.802,hauteur)*(1.-smoothstep(2.81,2.855,hauteur));
      float dessus=max(0.,axe.y);
      float eclat=dessus*dessus*(.48+.52*jour);
      float rembourrage=.14+.66*jour+.19*abs(axe.z);
      outgoingLight=(outgoingLight+diffuseColor.rgb*vec3(1.02,.99,.69)*rembourrage+
        vec3(.164,.153,.127)*eclat)*(1.-.56*ombre);
    }`
}

function finitionM(nom){
  if(nom==='Pare Brise Feuillete')return 'feuillete'
  if(nom==='Cabine M • parois')return 'parois'
  if(nom==='Cabine M • textile'||nom==='Cabine M • siège')return 'sellerie'
}

const palier=repere+`
  float plafond=smoothstep(.59,2.7,hauteur);
  float retour=.21+.44*plafond+.16*axe.y-.113*smoothstep(.6,1.35,flanc);
  outgoingLight+=diffuseColor.rgb*vec3(.83,.57,.34)*max(.08,retour)*serviceRame;
`

// Retour mat des coques et des allèges des rames à deux niveaux.
// Même repère pour les deux cabines, y compris les éléments instanciés.
// Le déflecteur fermé du nez conserve sa face avant seule.
function doublure(spec) {
  return `
  if(!gl_FrontFacing){
    vec3 interieur=cameraPosition-vViewPosition*mat3(viewMatrix);
    float enBout=min(interieur.x,${spec.length.toFixed(5)}-interieur.x);
    if(enBout<1.96)discard;
    if(enBout<${spec.power.toFixed(5)}){
      float pupitre=1.-smoothstep(.085,1.93,abs(enBout-4.18));
      outgoingLight=mix(vec3(.014,.019,.025),vec3(.039,.036,.034),serviceRame)*(.78+.36*pupitre);
    }else{
      float dessus=step(2.42,interieur.y);
      float hauteur=interieur.y-mix(.60,2.50,dessus);
      float retour=.67+smoothstep(.04,.77,hauteur)*.39;
      outgoingLight=mix(vec3(.023,.026,.031),vec3(.168,.131,.112),serviceRame)*retour;
    }
  }`
}

export function eclairement(racine,spec) {
  const reunir=distinguerHublots(racine)
  const {hublot,parement}=eclairageAcces(spec)
  const parties={verre,baie:baie(spec),soufflet:plis(spec),hublot:verre+hublot,parement,projecteur:projecteur(spec),cuvelage:'outgoingLight*=.743;',doublure:doublure(spec),salon:salon(spec),poste:poste(spec),palier,
    rampe:'outgoingLight+=totalEmissiveRadiance*serviceRame*1.65;'}
  const service={value:0},nuit={value:0},originaux=new Map()
  racine.traverse(o=>{
    const m=o.material
    if(!o.isMesh||!m?.isMeshStandardMaterial||originaux.has(m))return
    const role=usage(m,spec)
    if(!role)return
    const {onBeforeCompile,customProgramCacheKey}=m
    originaux.set(m,{onBeforeCompile,customProgramCacheKey,side:m.side})
    if(role==='baie'||role==='verre'||role==='hublot'||role==='doublure')m.side=DoubleSide
    const finition=spec.id==='m'&&finitionM(m.name)
    const ajout=finition?jourM[finition]:''
    const cle=m.customProgramCacheKey()+'-eclairement-'+role+'-'+spec.id+(finition?'-'+finition:'')
    m.customProgramCacheKey=()=>cle
    m.onBeforeCompile=function(shader,gl){
      onBeforeCompile.call(this,shader,gl)
      if(role==='soufflet')gommeTerminale(shader,spec)
      if(role==='salon')positionDossier(shader,surface())
      if(role==='hublot'||role==='parement'){
        const point='varying vec3 pointAcces;\n'
        shader.vertexShader=point+shader.vertexShader.replace(
          '#include <begin_vertex>','#include <begin_vertex>\npointAcces=position;')
        shader.fragmentShader=point+shader.fragmentShader
      }
      if(role==='hublot'){
        shader.uniforms.cadreGlace={value:m.userData.hublot}
        shader.uniforms.gravureGlace={value:surface()}
        shader.fragmentShader='uniform vec4 cadreGlace;\nuniform sampler2D gravureGlace;\n'+shader.fragmentShader
      }
      shader.uniforms.serviceRame=service
      shader.uniforms.nuitVerre=nuit
      shader.fragmentShader='uniform float serviceRame,nuitVerre;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',parties[role]+ajout+'\n#include <opaque_fragment>')
    }
    m.needsUpdate=true
  })
  function regler(soir,feux=true) {
    nuit.value=soir?1:0
    service.value=feux?(soir?1:.092):0
  }
  function liberer() {
    for(const [m,initial] of originaux){
      Object.assign(m,initial)
      m.needsUpdate=true
    }
    originaux.clear()
    reunir()
  }
  return {regler,liberer}
}
