// Éclairage de proximité calculé sur les surfaces réelles de chaque salle.
// Une sonde de visibilité tous les 4 cm, quelle que soit la distance à l'œil.
// Les sondes restent fixes par rapport à la caisse en mouvement.
import * as T from 'three'
import {refletsBaies,vitrage} from './reflets-baies.mjs'


const cache=new Map()
const loader=new T.TextureLoader()
function commander(nom,atlas,notifier){
  const key='sondes/'+nom+'.webp'
  let donnee=cache.get(key)
  if(!donnee){
    const abonnes=new Set()
    const texture=loader.load(new URL(key,import.meta.url).href,()=>{
      if(donnee.detruit)return texture.dispose()
      donnee.uniform.value=texture
      donnee.actif.value=1
      for(const alerter of abonnes)alerter()
    },undefined,()=>{
      if(cache.get(key)===donnee)cache.delete(key)
      texture.dispose()
    })
    texture.name=nom
    texture.flipY=false
    if(atlas){
      texture.generateMipmaps=false
      texture.minFilter=T.LinearFilter
    }else{
      texture.wrapS=texture.wrapT=T.RepeatWrapping
      texture.anisotropy=6
    }
    donnee={abonnes,texture,uniform:{value:null},actif:{value:0}}
  }
  cache.delete(key)
  cache.set(key,donnee)
  donnee.abonnes.add(notifier)
  return donnee
}
function oublier(liste,notifier){
  for(const plan of liste)plan?.abonnes.delete(notifier)
  // Les textures en cours d'emploi n'entrent jamais dans la liste d'éviction.
  let reserves=0
  for(const [nom,e] of [...cache].reverse()){
    if(e.abonnes.size||!(nom.includes('-ambiant-')||nom.endsWith('-appui.webp'))||reserves++<1)continue
    e.detruit=true
    e.texture.dispose()
    cache.delete(nom)
  }
}

// Une seule texture par assise. En haut, 56 coupes de 80 × 88 à 15 mm.
// Les 320 dernières lignes portent l'ombre au sol du piètement réel.
function eclairerSiege(root,nom,soir,reveil){
  const empreinte=commander(nom+'-appui',true,reveil)
  const uniforms={appuiSiege:empreinte.uniform,appuiPret:empreinte.actif,soirSiege:soir}
  const attaches=new Map()
  root.traverse(o=>{
    const m=o.material
    if(!o.isMesh||!m?.isMeshStandardMaterial||m.transparent||attaches.has(m))return
    const hook=m.onBeforeCompile,cle=m.customProgramCacheKey,base=cle.call(m)
    attaches.set(m,{hook,cle})
    m.customProgramCacheKey=()=>base+'-assise'
    m.onBeforeCompile=function(shader,gl){
      hook.call(this,shader,gl)
      couleursCouvertes(shader)
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader='varying vec3 vAssise;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          vec4 siegeLocal=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            siegeLocal=instanceMatrix*siegeLocal;
          #endif
          vAssise=(modelMatrix*siegeLocal).xyz;
          #include <project_vertex>
        `)
      shader.fragmentShader=`
        varying vec3 vAssise;
        uniform sampler2D appuiSiege;
        uniform float appuiPret;
        uniform float soirSiege;
        float coupeAssise(vec2 p,float z){
          vec2 origine=vec2(mod(z,8.)*80.,floor(z/8.)*88.);
          return texture2D(appuiSiege,(p+origine)/vec2(640.,936.)).r;
        }
        float contactAssise(vec3 p){
          vec3 q=clamp((p+vec3(.795,.045,.42))/.015,vec3(.5),vec3(79.5,87.5,55.5));
          float z=q.z-.5;
          return mix(coupeAssise(q.xy,floor(z)),coupeAssise(q.xy,ceil(z)),fract(z));
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 nAssise=inverseTransformDirection(normal,viewMatrix);
        float masqueAssise=.57*contactAssise(vAssise+.022*nAssise)
                          +.43*contactAssise(vAssise+.062*nAssise);
        float creux=smoothstep(.18,.594,masqueAssise);
        float chant=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.);
        float bord=pow(chant,3.8)*smoothstep(.0,.42,vAssise.y);
        vec3 refletSiege=mix(vec3(.949,.981,1.08),vec3(1.,.823,.685),soirSiege);
        outgoingLight+=refletSiege*(.071+.18*sqrt(diffuseColor.rgb))*bord;
        outgoingLight*=1.-appuiPret*creux*.63;
        #include <opaque_fragment>
      `)
    }
    m.needsUpdate=true
  })
  const sol=new T.Mesh(new T.PlaneGeometry(2.4,2.4),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec2 coord;
      void main(){
        coord=vec2(uv.x*320.,616.+(1.-uv.y)*320.)/vec2(640.,936.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D appuiSiege;
      uniform float appuiPret;
      uniform float soirSiege;
      void main(){
        float ombre=texture2D(appuiSiege,coord).r;
        float bord=smoothstep(616.,617.,coord.y*936.);
        gl_FragColor=vec4(.037,.042,.062,bord*appuiPret*ombre*mix(.83,.69,soirSiege));
        #include <colorspace_fragment>
      }
    `
  }))
  sol.name='Ombre du piètement'
  sol.position.set(-.15,-.00015,0)
  sol.rotation.x=-Math.PI*.5
  sol.renderOrder=-2
  sol.raycast=()=>{}
  root.add(sol)
  return ()=>{
    sol.removeFromParent()
    sol.geometry.dispose()
    sol.material.dispose()
    for(const [m,{hook,cle}] of attaches){
      m.onBeforeCompile=hook;m.customProgramCacheKey=cle;m.needsUpdate=true
    }
    oublier([empreinte],reveil)
  }
}

const commun=`
  varying vec3 vSalle3d;
  uniform sampler2D champSalle;
  uniform vec3 origineSalle;
  uniform vec2 rampesSalle;
  uniform float sondePrete;
  uniform float pupitreSalle;
  uniform float lampesSalle;
  uniform float etagesSalle;
  uniform float nendoSalle;
  uniform float voitureBar;
  uniform float laqueBar;
  uniform float socleBar;
  uniform vec3 matSalle;
  uniform float soirSalon;
  // Réflexion des baies sur les tôles. Hauteur du centre, demi-hauteur,
  // demi-largeur et fin de la dernière baie en mètres, depuis le carré.
  uniform float poliSalle;
  uniform vec4 fenetresSalle;
  uniform vec3 trameSalle;
  float bandeBrillante(vec2 section,vec3 r,vec3 p,float largeur,float diffusion) {
    // Mesurer la distance à la droite lumineuse parallèlement à l'axe du train.
    vec2 a=section-p.yz;
    float t=dot(a,r.yz)/max(.001,dot(r.yz,r.yz));
    float biais=length(a-r.yz*t);
    float flou=.004+diffusion*max(t,.0);
    float trait=1.-smoothstep(max(.0,largeur-flou),largeur+flou,biais);
    float fin=1.-smoothstep(fenetresSalle.w-.24,fenetresSalle.w+.26,abs(p.x+t*r.x));
    return fin*trait*smoothstep(.004,.064,t)*largeur/(largeur+.97*flou);
  }
  vec3 eclatSalon(vec3 p,vec3 n,vec3 vue,float rug,float metal) {
    vec3 r=reflect(-vue,n);
    float flou=.012+(.54*rug*rug);
    float incidence=1.-clamp(dot(n,vue),.0,1.);
    float fresnel=incidence*incidence;fresnel*=fresnel;
    float brillance=(.158+.67*fresnel+.36*metal)*(1.-smoothstep(.20,.81,rug));
    // Les meneaux coupent la fenêtre réfléchie à la même cadence que la
    // fenêtre réelle. Le flou augmente avec le trajet après réflexion.
    float ds=abs(r.z);
    float t=(1.396-sign(r.z)*p.z)/max(ds,.001);
    float h=max(.0,t)*flou+.009;
    vec2 b=p.xy+t*r.xy;
    float bordX=abs(fract((b.x-trameSalle.y)/trameSalle.x+.5)-.5)*trameSalle.x;
    float bordY=abs(b.y-fenetresSalle.x);
    vec2 demi=fenetresSalle.zy;
    // R4 à deux niveaux. Le pan fermé derrière le comptoir n’éclaire
    // pas la laque. Sur Océane le premier jour du côté gauche est étroit.
    float limite=fenetresSalle.w;
    if(voitureBar>.5&&voitureBar<2.5){
      if(r.z<0.&&b.x< -4.092&&voitureBar>1.5){
        bordX=abs(b.x+4.945);
        demi.x=.267;
      }
      if(b.x>0.)limite=r.z<0.?0.:4.092;
    }
    vec2 coins=max(vec2(bordX,bordY)-demi+.051,vec2(.0));
    float bande=1.-smoothstep(.051-h,.051+h,length(coins));
    float bout=1.-smoothstep(limite-.042,limite+.042,abs(b.x));
    float ciel=bande*bout*smoothstep(.018,.166,ds)*smoothstep(.018,.16,t);
    ciel*=demi.y/(.83*demi.y+h);
    float haut=smoothstep(fenetresSalle.x-.23,fenetresSalle.x+.12,b.y);
    vec3 eclat=ciel*mix(vec3(.64,.801,.794),vec3(.912,1.103,1.317),haut)*(1.-soirSalon*.954);
    float ligne=bandeBrillante(rampesSalle,r,p,trameSalle.z,flou)
               +bandeBrillante(rampesSalle*vec2(1.,-1.),r,p,trameSalle.z,flou);
    vec3 rampe=ligne*vec3(1.,.823,.624)*lampesSalle*(.73+.665*soirSalon);
    return poliSalle*brillance*(1.73*eclat+1.39*rampe);
  }
  vec3 lireCoupeSalle(vec2 pt,float z) {
    vec2 debut=vec2(mod(z,8.)*448.,floor(z/8.)*64.);
    return texture2D(champSalle,(debut+pt)/vec2(3584.,640.)).rgb;
  }
  vec3 visibiliteSalle(vec3 pos) {
    vec3 pixel=clamp((pos+vec3(8.96,.08,1.6))*25.,vec3(.5),vec3(447.5,63.5,79.5));
    float z=pixel.z-.5;
    return mix(lireCoupeSalle(pixel.xy,floor(z)),lireCoupeSalle(pixel.xy,ceil(z)),fract(z));
  }
  float rubanSalle(vec2 v,vec2 n){
    float r=dot(v,v)+.035;
    return max(0.,dot(v,n))*(.36+.64*max(0.,v.x)*inversesqrt(r))/(sqrt(r)*(1.+2.45*r));
  }
`
function couleursCouvertes(shader){
  // Avec l’anticrénelage multi-échantillons, un pixel peut n’être couvert
  // que par un coin de la face. Prélever la couleur sur cette face et
  // éviter d’extrapoler les valeurs d’occlusion au-delà de son arête.
  for(const etape of ['vertex','fragment']){
    const bloc='color_pars_'+etape
    shader[etape+'Shader']=shader[etape+'Shader'].replace('#include <'+bloc+'>',
      T.ShaderChunk[bloc].replace(/varying (vec[34] vColor;)/g,'centroid varying $1'))
  }
  // La racine carrée de la couleur du tissu exige un albédo positif ou nul.
  shader.fragmentShader=shader.fragmentShader
    .replace('#include <metalnessmap_fragment>',`
      diffuseColor.rgb=max(diffuseColor.rgb,vec3(.0));
      #include <metalnessmap_fragment>
    `)
}
const relief=`
  uniform sampler2D grainSalle;
  uniform float grainPret;
  vec3 microSalle(vec3 n,vec3 p,float h){
    vec3 tx=dFdx(p),ty=dFdy(p);
    vec3 x=cross(ty,n),y=cross(n,tx);
    float det=dot(tx,x);
    return normalize(n-sign(det)*(dFdx(h)*x+dFdy(h)*y)/max(1.e-7,abs(det)));
  }
`
// Les trois rayons sont pris dans l'air, en suivant la normale, à l'écart de
// la surface opaque. Les rebonds réchauffent les dessous sans griser les blancs.
const indirect=`
  vec3 locSalle=vSalle3d-origineSalle;
  vec3 nSalle=inverseTransformDirection(normal,viewMatrix);
  vec3 procheSalle=visibiliteSalle(locSalle+nSalle*.047);
  vec3 largeSalle=visibiliteSalle(locSalle+nSalle*.124);
  float occlSalle=mix(procheSalle.r,largeSalle.r,mix(.274,.136,pupitreSalle));
  float jourSalle=.265*procheSalle.g+.735*largeSalle.g;
  float hautSalle=mix(procheSalle.b,largeSalle.b,.65);
  float ombreSalle=mix(.395+pupitreSalle*.178,1.022,smoothstep(.204,.844,occlSalle));
  vec3 placeSalle=locSalle;
  if(etagesSalle>.5&&placeSalle.y>1.91)placeSalle.y-=1.98;
  vec2 paireSalle=rampesSalle;
  float lampeSalle=rubanSalle(paireSalle-placeSalle.yz,nSalle.yz)
    +rubanSalle(paireSalle*vec2(1.,-1.)-placeSalle.yz,nSalle.yz);
  float apertureSalle=smoothstep(.018,.697,jourSalle);
  vec3 baieSalle=mix(vec3(.896,.884,.876),vec3(1.073,1.092,1.132),apertureSalle);
  float cacheSalle=mix(.908,1.,smoothstep(.2,.8,hautSalle));
  float tombantSalle=smoothstep(.02,.731,nSalle.y);
  float hautVoute=smoothstep(1.32,1.78,placeSalle.y);
  float plafondSalle=hautVoute*(.43+.57*max(0.,-nSalle.y));
  // Les deux rampes renvoient de la lumière sur le haut des voussoirs
  // et dans la gorge du plafond. Les sièges n'en reçoivent que le retour.
  vec2 ecartRampe=vec2(placeSalle.y,abs(placeSalle.z))-paireSalle;
  float accotement=exp(-dot(ecartRampe,ecartRampe)*21.6);
  float gorge=exp(-14.6*abs(abs(placeSalle.z)-mix(.51,.714,step(.97,rampesSalle.y))))*plafondSalle*nendoSalle;
  float gorgeBord=(.318*accotement+.199*plafondSalle+.568*gorge)*(1.-pupitreSalle);
  vec3 refletSalle=vec3(1.,.876,.719)*(.024+.326*lampeSalle+.08*tombantSalle+gorgeBord);
  vec3 diffusSalle=outgoingLight*mix(baieSalle,vec3(.797,.792,.831),soirSalon)*cacheSalle;
  diffusSalle+=diffuseColor.rgb*refletSalle*lampesSalle*mix( .73+soirSalon*1.964,.65+soirSalon*.93,pupitreSalle);
  float retourSalle=.064+.217*apertureSalle+.21*plafondSalle;
  diffusSalle+=diffuseColor.rgb*vec3(.847,.939,1.064)*retourSalle*mix(1.,.08,soirSalon);
  // Le velours accroche encore la lumière du plafond lorsque le dossier
  // fait face à l'allée, perpendiculairement aux deux rampes.
  float faceSalle=1.-abs(nSalle.y);
  float hauteurTete=smoothstep(.43,1.17,placeSalle.y);
  vec3 laineSalle=diffuseColor.rgb*(.176+.26*hauteurTete)+.036*sqrt(diffuseColor.rgb);
  diffusSalle+=laineSalle*matSalle.x*faceSalle*lampesSalle*(.13+.93*soirSalon)*vec3(1.,.959,.936);
  if((nendoSalle>.5||matSalle.z>.5)&&etagesSalle<.5){
    // L'optique du carré est à 195 mm du plateau, un peu en avant de
    // l'axe du pied. La coque arrête le faisceau au-dessus du réflecteur.
    float dz=placeSalle.z>0.?1.151:1.1345;
    vec3 sourceLampe=mix(vec3(0.,.926,1.184),vec3(0.,.919,dz),matSalle.z);
    vec3 bulbe=sourceLampe*vec3(1.,1.,sign(placeSalle.z))-placeSalle;
    float dist=dot(bulbe,bulbe);
    vec3 l=bulbe*inversesqrt(dist+.00001);
    float face=max(0.,dot(nSalle,l));
    float cone=smoothstep(-.21,.36,l.y+.34*abs(l.z));
    float puissance=(.27+.79*face)*cone*(1.-smoothstep(.243,.596,dist))/(.053+dist);
    vec3 chaud=vec3(1.,.668,.343)*lampesSalle;
    vec3 vue=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    vec3 reflet=reflect(-vue,nSalle);
    // La lumière reste sous la calotte. Le velours diffuse l'éclat et
    // les chromes gardent un point chaud, sans tache sur le dossier opposé.
    float poli=(1.-smoothstep(.27,.766,roughnessFactor))*(1.-matSalle.x);
    float eclat=pow(max(0.,dot(reflet,l)),32.)*poli*cone*(1.-smoothstep(.106,.48,dist));
    diffusSalle+=chaud*(puissance*diffuseColor.rgb+eclat*.579/(.107+dist))*(.047+.116*soirSalon);
    if(matSalle.y>.5){
      // Laque brillante. Le grand diffuseur horizontal et le ciel se
      // lisent sur le galbe de la calotte et sur le pied légèrement conique.
      float fenetre=(1.-smoothstep(.085,.367,abs(reflet.y-.068)))*abs(reflet.z);
      float bande=1.-smoothstep(.026,.258,abs(reflet.y-.51));
      float coupe=1.-smoothstep(.014,.614,abs(reflet.x+.421));
      float fenetreHaute=1.-smoothstep(.016,.203,abs(reflet.y-.237));
      float bord=pow(1.-clamp(dot(nSalle,vue),0.,1.),2.74);
      diffusSalle+=vec3(.764,.842,.984)*fenetre*fenetre*(.184-.157*soirSalon)
         +vec3(1.,.864,.633)*(.073*bande*bande+.137*bord+.34*coupe*bande+.224*fenetreHaute*coupe)*lampesSalle;
      diffusSalle+=chaud*diffuseColor.rgb*.161*exp(-7.3*abs(placeSalle.y-.867));
    }
  }
  if(pupitreSalle>.5){
    // Le plafonnier latéral éclaire le dossier et les bras du pupitre.
    vec3 bras=vec3(mix(-.442,.683,nendoSalle),rampesSalle.x,sign(locSalle.z)*rampesSalle.y)-locSalle;
    float g=dot(bras,bras)+.17;
    float local=max(dot(nSalle,bras*inversesqrt(g)),0.)/(1.+g*1.14);
    float plateau=pow(max(.0,dot(nSalle,normalize(vec3(.86,.06,-.14)))),2.);
    float instruments=exp(-2.87*dot(locSalle.xy-vec2(.036,.911),locSalle.xy-vec2(.036,.911)));
    float halo=exp(-.937*locSalle.x*locSalle.x-6.82*abs(bras.y)-4.21*abs(bras.z));
    float lisere=exp(-5.3*abs(locSalle.x-mix(.251,1.66,nendoSalle))-10.6*abs(locSalle.y-.988));
    float regard=max(0.,dot(nSalle,normalize(vec3(-.69,.75,.03))));
    float bordure=(.13+.64*regard)*lisere+.084*halo;
    diffusSalle+=lampesSalle*(.17+.92*soirSalon)*bordure*(diffuseColor.rgb+.038)*vec3(.828,.932,1.12);
    if(nendoSalle>.5){
      float bordSiege=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
      float assise=exp(-2.346*abs(placeSalle.x-.864)-2.5*abs(placeSalle.z));
      float relief=(.31+.69*max(.0,dot(nSalle,normalize(vec3(-.47,.66,.82)))));
      vec3 reflets=vec3(.868,.927,1.)*(.018+.034*bordSiege)+.197*sqrt(diffuseColor.rgb);
      diffusSalle+=lampesSalle*assise*(.42+.9*soirSalon)*reflets*(.26+relief+.734*bordSiege);
    }
    diffusSalle+=diffuseColor.rgb*(vec3(.895,.727,.546)*(.108+.635*local+.618*halo)
      +vec3(.111,.292,.42)*plateau*instruments*.772)*(.31+soirSalon);
  }
  vec3 diffusLibre=outgoingLight+diffuseColor.rgb*refletSalle*lampesSalle*( .73+soirSalon*1.964);
  if(etagesSalle>.5){
    // Retour des six rampes verticales sur les boissons et les clayettes.
    float bordFrigo=max(abs(placeSalle.x+2.234)-1.351,0.);
    float planFrigo=abs(placeSalle.z+.882);
    float rangFrigo=exp(-9.8*bordFrigo-4.35*planFrigo)*(1.-smoothstep(.579,.818,abs(locSalle.y-1.087)));
    float tube=abs(fract((placeSalle.x+3.558)/.444)-.5);
    float dose=rangFrigo*(.46+.76*smoothstep(.217,.5,tube));
    vec3 retour=vec3(1.,.894,.774)*lampesSalle;
    diffusLibre+=retour*(.054+diffuseColor.rgb)*dose*(.598+soirSalon*.915);
  }
  if(pupitreSalle<.5&&roughnessFactor<.72&&(placeSalle.y>1.31||metalnessFactor>.52)){
    // La lumière reste liée au train pendant l'orbite. Éviter les tissus
    // mats, les moquettes et les plastiques du pupitre.
    vec3 vuePavillon=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
    float reponsePavillon=clamp(smoothstep(1.31,1.56,placeSalle.y)+metalnessFactor,0.,1.);
    vec3 brillance=eclatSalon(placeSalle,nSalle,vuePavillon,roughnessFactor,metalnessFactor)*reponsePavillon;
    diffusLibre+=brillance;
    diffusSalle+=brillance;
  }
  // Le guichet des voitures-bars se trouve derrière des cloisons pleines.
  // Les appliques sont fixées à leurs vrais trumeaux. Le reflet du bandeau
  // lumineux et celui de la baie opposée parcourent la calotte avec l'œil.
  if(voitureBar>.5){
    float tallon=1.-step(1.5,voitureBar);
    float oceane=step(1.5,voitureBar)-step(2.5,voitureBar);
    float lacroix=step(2.5,voitureBar);
    float avancement=smoothstep(-.86-lacroix*.74,1.763,placeSalle.x);
    float guichet=avancement*(1.-.53*apertureSalle);
    float train=(1.-guichet*(.538*tallon+.323*oceane+.365*lacroix));
    float plafond=plafondSalle*(lacroix+oceane*.705);
    vec3 chaleur=mix(vec3(1.),vec3(1.,.945,.849),lacroix*.88+oceane*.44);
    vec3 bain=chaleur*(.945-.073*tallon-.152*oceane-.195*lacroix-.18*plafond);
    diffusSalle*=bain*train;
    if(lacroix>.5){
      // Les feuillets métalliques microperforés reçoivent le halo de
      // chaque traverse et la réflexion allongée des diffuseurs latéraux.
      float x=abs(fract(placeSalle.x/2.167+.5)-.5)*2.167;
      float z=abs(placeSalle.z);
      float az=abs(z-1.153);
      float voute=smoothstep(1.862,2.088,placeSalle.y);
      float halo=exp(-6.48*az)*1.02+exp(-10.56*x)*.61;
      vec3 lueur=vec3(1.,.744,.383)*lampesSalle;
      vec3 vue=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
      vec3 r=reflect(-vue,nSalle);
      float flou=.026+min(.25,roughnessFactor*.215);
      float t=bandeBrillante(vec2(1.986,sign(placeSalle.z)*1.172),r,placeSalle,.068,flou);
      diffusSalle+=voute*lueur*((.087+.926*diffuseColor.rgb)*halo+.823*t);
    }
    if(voitureBar<2.5){
      float i=oceane*clamp(floor((placeSalle.x+6.025)/2.),0.,2.);
      float ax=mix(placeSalle.x< -3.069?-4.092:-2.046,-5.025+i*2.,oceane);
      vec3 site=vec3(ax,mix(1.356,1.002,oceane),mix(sign(placeSalle.z)*1.149,1.135,oceane));
      vec3 l=site-placeSalle;
      float r2=max(.00001,dot(l,l));
      l*=inversesqrt(r2);
      float nappe=max(0.,dot(nSalle,l))*smoothstep(-.21,.842,l.y);
      nappe*=1.-smoothstep(.392,.88,r2);
      vec3 teinte=mix(vec3(1.,.89,.71),vec3(1.,.835,.657),oceane);
      diffusSalle+=diffuseColor.rgb*teinte*nappe*(.081+soirSalon*.052+.057*oceane)*lampesSalle/(.071+r2);
      if(oceane>.5){
        float cote=abs(placeSalle.z);
        vec2 haut=vec2(1.938,.691);
        vec2 bas=vec2(1.699,1.137);
        vec2 yz=vec2(placeSalle.y,cote);
        vec2 a=yz-haut,b=yz-bas;
        float gorge=exp(-dot(a,a)*49.)*.677+exp(-dot(b,b)*65.)*.513;
        // Réverbération du plafonnier dans les deux creux du voussoir,
        // sans ajouter une nouvelle source ponctuelle à chaque section.
        diffusSalle+=diffuseColor.rgb*lampesSalle*vec3(1.,.878,.671)*gorge;
        if(socleBar>.5){
          vec3 vue=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
          vec3 r=reflect(-vue,nSalle);
          float lisse=pow(clamp(1.-abs(nSalle.y),0.,1.),4.);
          float filet=.22+.65*abs(r.z)+.094*sin(r.z*13.);
          vec3 alu=vec3(.183,.176,.162)*filet*(1.-.61*soirSalon);
          diffusSalle+=alu*(.41+.986*lisse);
        }
      }
      if(laqueBar>.5){
        vec3 vue=inverseTransformDirection(normalize(vViewPosition),viewMatrix);
        vec3 reflechie=reflect(-vue,nSalle);
        vec3 direct=normalize(vec3(-.171,.491,-sign(placeSalle.z)));
        float face=max(0.,dot(reflechie,direct));
        float eclat=pow(face,116.)*2.85+pow(face,13.)*.36;
        float liseron=bandeBrillante(vec2(1.781,-sign(placeSalle.z)*1.092),reflechie,placeSalle,.061,.043);
        diffusSalle+=vec3(.98,.967,1.)*eclat*(1.-soirSalon*.87);
        diffusSalle+=teinte*liseron*lampesSalle*.76;
        vec3 h=mix(vec3(.29,.335,.65),vec3(1.,.157,.092),max(step(-3.069,ax),oceane));
        diffusSalle+=h*(.088+oceane*.113)*smoothstep(-.176,.862,-nSalle.y)*lampesSalle;
        float pied=(1.-smoothstep(.919,1.023,placeSalle.y))*oceane;
        diffusSalle+=h*(pied*.235+.039*oceane)*lampesSalle;
      }
    }
  }
  outgoingLight=mix(diffusLibre,diffusSalle*ombreSalle,sondePrete);
`

// Les diffuseurs ont une âme plus lumineuse que leur sertissage.
// Conserver la matière d'origine pour que la commande d'éclairage
// continue de régler son intensité durant les transitions jour/nuit.
function diffuseurs(root,lum,modern,bar){
  const retour=[]
  const traites=new Set()
  root.traverse(o=>{
    const m=o.material
    if(!o.isMesh||!m?.isMeshStandardMaterial||traites.has(m))return
    const nom=m.name.replaceAll(' ','')
    const gorge=nom==='OpaleGorge'
    if(!gorge&&nom!=='OpaleLongitudinale'&&!/^Éclairage·(?:FFEDC9|FFDDA0|FFE3BC)$/.test(nom))return
    traites.add(m)
    const hook=m.onBeforeCompile,cle=m.customProgramCacheKey,ancien=cle.call(m)
    const niveau=modern&&bar?1.98:0
    const axe=gorge?(lum.value.y>.97?.714:.507):lum.value.y
    const rayon=gorge?.012:modern?.083:.108
    const profil={value:new T.Vector3(axe,rayon,niveau)}
    m.customProgramCacheKey=()=>ancien+'-vasque'
    m.onBeforeCompile=function(shader,gl){
      hook.call(this,shader,gl)
      shader.uniforms.uVasque=profil
      shader.vertexShader='varying vec3 vVasque;\n'+shader.vertexShader
        .replace('#include <project_vertex>',`
          vec4 pVasque=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            pVasque=instanceMatrix*pVasque;
          #endif
          vVasque=(modelMatrix*pVasque).xyz;
          #include <project_vertex>
        `)
      shader.fragmentShader='varying vec3 vVasque;\nuniform vec3 uVasque;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          float bord=abs(abs(vVasque.z)-uVasque.x)/uVasque.y;
          float largeur=min(.6,fwidth(bord)*.5);
          float chant=smoothstep(.35-largeur,1.02+largeur,bord);
          float voile=smoothstep(1.37,1.48,vVasque.y-(vVasque.y>1.91?uVasque.z:0.));
          float face=abs(dot(normal,normalize(vViewPosition)));
          float noyau=(1.-pow(1.-face,3.))*.14+.22;
          float niveau=mix(noyau,-.186,chant);
          vec3 effet=totalEmissiveRadiance*(niveau*vec3(.85,1.,1.16));
          outgoingLight+=voile*effet;
          #include <opaque_fragment>
        `)
    }
    m.needsUpdate=true
    retour.push(()=>{m.customProgramCacheKey=cle;m.onBeforeCompile=hook;m.needsUpdate=true})
  })
  return ()=>{for(const fin of retour)fin()}
}

export function eclairageSalle(root,spec,espace,e,reveil,lampes={value:1}){
  if(espace.startsWith('fauteuil'))return eclairerSiege(root,spec.id+'-'+espace,e,reveil)
  const mode=espace.split('-')[0]
  const modern=spec.id==='m',single=spec.decks===1,bar=mode==='bar'
  const poste=mode==='poste'
  const id=espace
  const sonde=modern&&bar?{uniform:{value:null},actif:{value:0}}:commander(spec.id+'-ambiant-'+id,true,reveil)
  if(!sonde)return ()=>{}
  const plans=modern&&bar?[]:[sonde],textures={},sources=new Map(),restaurer=[]
  const bandes=poste?[single?1.777:1.872,.831]:bar?[single?1.89:modern?1.697:1.689,.91]:modern?(espace.includes('-bas-')?[1.5875,1.045]:[1.604,.879]):single?[1.507,1.16]:spec.id==='duplex'?[1.507,1.086]:[1.549,.924]
  const poli=modern?1:bar?.853:single?.83:spec.id==='duplex'?.463:.647
  const bas=id.includes('-bas-')
  const fenetres=modern?(bar?[1.141,.449,.890,7.91]:[bas?1.094:1.060,bas?.264:.231,.939,4.90])
    :bar?(single?[1.344,.432,.865,8.666]:[1.339,.3,.726,6.165])
    :single?[1.137,.366,.815,6.923]:[1.096,.333,spec.id==='duplex'?.725:.743,6.85]
  const trame=modern?(bar?[2.203,0,.079]:[2.142,-.160,.078])
    :bar?(single?[2.167,1.0835,.053]:[2.046,1.023,.053]):[2.036,0,single?.027:spec.id==='duplex'?.062:.044]
  const ouvertures={value:new T.Vector4(...fenetres)},montants={value:new T.Vector3(...trame)}
  const surface=bar&&single?'Verre fumé sur laque prune':bar&&spec.id==='duplex'?'Sol vinyle moucheté':''
  const prises=poste?null:refletsBaies(root,modern&&bar,surface)
  const lum={value:new T.Vector2(...bandes)}
  const enlever=poste?null:diffuseurs(root,lum,modern,bar)
  // La casquette du poste reçoit un retour du plafonnier. Garder les
  // dispositifs rétroéclairés à leur propre luminance dans les deux cas.
  function filtre(source){
    if(!source?.isMeshStandardMaterial||source.colorWrite===false)return source
    if(sources.has(source))return sources.get(source)
    if(source.transparent&&source.name!=='Cristal'){
      if(!/vitrage · voyageurs intérieur|baie voyageur|vitre.*salle/i.test(source.name))return source
      const m=source.clone()
      vitrage(m,e,prises,bar&&!modern&&!single)
      sources.set(source,m)
      return m
    }
    const borne=prises?.caisses&&/^(?:Borne ?Ecran|Visuel[ _]Bistro ?Ecrans)$/.test(source.name)
    if(!borne&&source.emissiveIntensity>0&&source.emissive.getHex()!==0)return source
    const bois=!source.map&&(source.userData.bois||/bois|fr[eê]ne|placage|chêne/i.test(source.name))
    const sol=source.userData.textile&&!source.map&&source.roughness>.897||/moquette/i.test(source.name)
    const horizontal=surface!==''&&source.name===surface&&prises?.horizontal
    const nom=bois?'placage':sol?'moquette':''
    if(nom&&!Object.hasOwn(textures,nom)){
      textures[nom]=commander(nom,false,reveil)
      plans.push(textures[nom])
    }
    const grain=textures[nom]
    const m=source.clone(),key=source.customProgramCacheKey(),hook=source.onBeforeCompile
    if(/^Frene(\.001)?$/.test(m.name)&&!m.map)m.color.setHex(0xcab79e)
    if(m.name==='Voûte mate')m.color.setHex(0x95877b)
    const laine=/assise|tissu|dossier|têtière|manchette|cuir|velours|^T[12]b?$|^O[12]b?$|^dos tissé|poche textile/i.test(m.name)
    const nendo=m.name==='Soleil Nendo'
    const tallon=spec.id==='duplex'&&id.startsWith('salon-')&&id.endsWith('-1')
    const mat={value:new T.Vector3(Number(laine),Number(nendo),Number(tallon))}
    sources.set(source,m)
    m.customProgramCacheKey=()=>key+'-indirect-'+(grain?nom:'uni')+(poste?'-poste':'')+(borne?'-caisse':horizontal?single?'-verre-bar':'-sol-bar':'')
    m.onBeforeCompile=function(shader,gl){
      if(!horizontal)hook.call(this,shader,gl)
      Object.assign(shader.uniforms,{
        fenetresSalle:ouvertures,trameSalle:montants,poliSalle:{value:poli},
        voitureBar:{value:!bar||modern?0:single?3:spec.id==='duplex'?1:2},
        socleBar:{value:Number(m.name==='Plinthe inox · comptoir Océane')},
        laqueBar:{value:Number(/^(Applique (rouge|bleue) · Duplex|Liseuses laquées · Océane)$/.test(m.name))},
        matSalle:mat,lampesSalle:lampes,nendoSalle:{value:Number(modern)},etagesSalle:{value:Number(modern&&bar)},
        pupitreSalle:{value:Number(poste)},soirSalon:e,origineSalle:{value:root.position},rampesSalle:lum,
        champSalle:sonde.uniform,sondePrete:sonde.actif
      })
      shader.vertexShader='varying vec3 vSalle3d;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 ptSalle=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          ptSalle=instanceMatrix*ptSalle;
        #endif
        vSalle3d=(modelMatrix*ptSalle).xyz;
        #include <project_vertex>
      `)
      couleursCouvertes(shader)
      shader.fragmentShader=commun+shader.fragmentShader
        .replace('#include <opaque_fragment>',indirect+'\n#include <opaque_fragment>')
      if(horizontal||borne){
        Object.assign(shader.uniforms,borne?prises.caisses:horizontal)
        shader.vertexShader='varying vec4 ecranBar;\n'+shader.vertexShader
          .replace('#include <project_vertex>', '#include <project_vertex>\n ecranBar=gl_Position;')
        shader.fragmentShader='varying vec4 ecranBar; uniform sampler2D aspectBar; uniform float aspectActif;\n'+shader.fragmentShader
          .replace('#include <opaque_fragment>',`
            ${borne?`
            float distanceEcran=abs(locSalle.y-.51175*locSalle.z-.734);
            float centreBorne=locSalle.x<0.?-.2985:1.0625;
            if(aspectActif>.5&&distanceEcran<.0014&&abs(locSalle.x-centreBorne)<.163
              &&locSalle.z>.668&&locSalle.z<1.12){
              vec2 uv=vec2(.5)+vec2(-.5,.5)*(ecranBar.xy/ecranBar.w);
              float incidence=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
              float biais=1.-incidence;
              float fresnel=.073+.69*biais*biais*biais*biais;
              vec3 brut=textureLod(aspectBar,uv,.28).rgb;
              vec3 couleur=min(brut,vec3(3.84))*vec3(.923,.968,1.);
              outgoingLight=mix(outgoingLight,couleur,fresnel);
            }`:`
            if(aspectActif>.5&&nSalle.y>.36){
              vec2 refletUv=vec2(.5)+vec2(-.5,.5)*(ecranBar.xy/ecranBar.w);
              float cosVue=abs(dot(normal,normalize(vViewPosition)));
              float biais=clamp(1.-cosVue,0.,1.);
              float fresnel=biais*biais*biais;
              float niveau=${single?'(.04+.34*fresnel)':'(.013+.114*fresnel)'};
              float flou=${single?'(.49+.84*cosVue)':'(2.44+.91*cosVue)'};
              vec3 brut=textureLod(aspectBar,refletUv,flou).rgb;
              vec3 couleur=min(brut,vec3(3.21))*${single?'vec3(.697,.887,1.)':'vec3(.975,.983,1.)'};
              outgoingLight=mix(outgoingLight,couleur,niveau*smoothstep(.36,.9,nSalle.y));
            }`}
            #include <opaque_fragment>
          `)
      }
      if(grain){
        shader.uniforms.grainSalle=grain.uniform
        shader.uniforms.grainPret=grain.actif
        shader.fragmentShader=relief+shader.fragmentShader
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            vec3 boisLocal=vSalle3d-origineSalle;
            vec2 uvGrain=${bois?'vec2(boisLocal.x+.121*boisLocal.y,boisLocal.z+boisLocal.y)*vec2(.8621,1.7241)':'boisLocal.xz*1.35135'};
            vec3 reponse=texture2D(grainSalle,uvGrain).rgb-vec3(.502);
            diffuseColor.rgb*=1.+grainPret*reponse.r*${bois?'2.71':'2.19'};
            roughnessFactor=clamp(roughnessFactor+reponse.b*grainPret*.814,.027,1.);
          `)
          .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            normal=microSalle(normal,-vViewPosition,reponse.g*grainPret*${bois?'.00132':'.00186'});
          `)
      }
    }
    return m
  }
  root.traverse(o=>{
    if(!o.isMesh)return
    const src=o.material
    const mat=Array.isArray(src)?src.map(filtre):filtre(src)
    if(src!==mat){restaurer.push([o,src]);o.material=mat}
  })
  const detacher=()=>{
    prises?.liberer()
    enlever?.()
    for(const [o,original] of restaurer)o.material=original
    for(const m of sources.values())m.dispose()
    oublier(plans,reveil)
  }
  detacher.baies=prises
  return detacher
}
