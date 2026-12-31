import * as T from 'three'
import {construire} from './ligne.mjs'

// Les points de vue restent dans la voiture. La ligne se prolonge au-delà
// du plan de coupe de la maquette. On conserve les angles et les UV exacts,
// en ne comprimant que la profondeur logarithmique des fragments lointains.
const vertex=`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 point,teinte;
varying vec2 coord;
attribute vec3 ton;
#ifdef FIL
attribute vec4 direction;
varying float couverture;
uniform vec2 pixels;
#endif
void main(){
  point=position;
  teinte=ton;
  coord=uv;
  vec4 vue=modelViewMatrix*vec4(position,1.);
  #ifdef FIL
    vec3 axe=mat3(modelViewMatrix)*direction.xyz;
    vec3 normalFil=cross(vue.xyz,axe);
    float demiPixel=max(.0,-vue.z)/(projectionMatrix[1][1]*pixels.y);
    float rayon=abs(direction.w);
    float largeur=max(rayon,demiPixel*1.22);
    vue.xyz+=normalFil/max(.00001,length(normalFil))*sign(direction.w)*largeur;
    couverture=rayon/largeur;
  #endif
  gl_Position=projectionMatrix*vue;
  #include <logdepthbuf_vertex>
  gl_Position.z=min(gl_Position.z,gl_Position.w*.999999);
}`

const fragment=`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 point,teinte;
varying vec2 coord;
uniform float soir,sol;
uniform sampler2D grain,ombres,feuilles;
#ifdef FIL
varying float couverture;
#endif
#ifdef CIEL
uniform sampler2D voute;
uniform float pret;
vec3 azur(vec3 d){
  float a=atan(d.z,d.x+.0000001)*.15915494;
  float h=asin(clamp(d.y,0.,1.));
  float u=fract(a+mix(.591,.636,soir));
  // Les deux voûtes Poly Haven sont encodées en radiance logarithmique.
  // Corriger la ligne de crête du panorama au voisinage du sol.
  float bord=max(1.-smoothstep(.015,.096,u),smoothstep(.67,.744,u));
  float relief=mix(.062,mix(.03,.216,bord),soir);
  float v=.111111+.565884*(h+relief*exp(-4.*h));
  vec3 photo=.25*(exp2(5.04439412*textureLod(voute,vec2(u,v),.65).rgb)-1.);
  vec3 bleu=mix(vec3(.32,.54,.88),vec3(.055,.107,.223),soir);
  vec3 couleur=photo*mix(vec3(1.37,1.42,1.53),vec3(.239,.215,.265),soir);
  vec3 brume=mix(vec3(.69,.77,.81),vec3(.235,.144,.143),soir);
  return mix(mix(bleu,couleur,pret),brume,.55*exp(-h*18.));
}
#endif
#ifdef SOL
float bruit(vec2 p){return texture2D(grain,p/256.).r;}
vec3 cultures(vec2 p,float d){
  vec2 q=vec2(p.x+.32*p.y,p.y-.32*p.x);
  float a=bruit(q*.053);
  float b=bruit(q*.36);
  float c=bruit(q*3.1);
  float f=bruit(q*22.);
  float s=sin(q.x*.094+.43*sin(q.y*.21)+.4*a);
  float rang=.086*cos(q.x*5.+.68*b)*(1.-smoothstep(20.,88.,d));
  vec3 orge=mix(vec3(.193,.227,.072),vec3(.493,.363,.141),smoothstep(.21,.89,a));
  vec3 prairie=mix(vec3(.067,.119,.039),vec3(.216,.268,.092),a);
  vec3 champ=mix(orge,prairie,smoothstep(-.4,-.23,s+b*.15));
  champ=mix(champ,vec3(.087,.132,.047),1.-smoothstep(9.,20.,abs(p.y-2.25)));
  float ombre=texture2D(ombres,(p-vec2(-144.,-128.))/vec2(512.,256.)).r;
  return champ*(.13+.34*a+.42*b+.54*c+.48*f+rang)*(.33+.67*ombre);
}
vec3 plateForme(vec2 p,float d){
  float caillou=texture2D(grain,p*.074).g;
  float t=bruit(p*.56);
  vec3 pierre=mix(vec3(.126,.108,.096),vec3(.247,.221,.208),t);
  float axe=abs(abs(p.y-2.25)-2.25);
  float matelas=1.-smoothstep(1.3,1.92,axe);
  float charbon=1.-smoothstep(.01,.37,abs(axe-.737));
  float marques=1.-smoothstep(.14,.28,abs(fract(p.x/.625+.5)-.5));
  float trace=(1.-smoothstep(.02,.13,fwidth(p.x)))*marques;
  float flanc=smoothstep(4.01,4.22,abs(p.y-2.25));
  vec3 c=mix(pierre,vec3(.366,.338,.287),flanc);
  float ombre=1.-.33*charbon-.17*matelas-.25*trace*matelas;
  return c*(.21+1.57*caillou)*ombre;
}
#endif
void main(){
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    float loin=max(0.,vFragDepth-101.);
    float profondeur=min(vFragDepth,101.)+loin/(1.+loin/81.);
    gl_FragDepth=log2(profondeur)*logDepthBufFC*.5;
  #endif
  vec3 dir=point-(cameraPosition+vec3(0.,sol,0.));
  float d=length(dir);
  vec3 c=teinte;
  float alpha=1.;
  #ifdef CIEL
    c=azur(normalize(dir));
  #else
    #ifdef SOL
      vec3 herbe=cultures(coord,d);
      vec3 pierre=plateForme(coord,d);
      float limite=abs(coord.y-2.25)+.43*(bruit(coord*4.)-.5);
      c*=mix(pierre,herbe,smoothstep(5.64,6.11,limite));
    #endif
    #ifdef ARBRE
      vec4 f=texture2D(feuilles,coord);
      float bord=max(.17,.43-.27*smoothstep(31.,171.,d));
      if(f.a<bord)discard;
      c*=.23+1.52*f.r/max(.16,f.a);
    #endif
    #ifdef FIL
      alpha=min(1.,couverture*1.34);
    #endif
    #if defined(SOL) || defined(OUVRAGE)
      float x=max(.0,point.x-4.);
      float l=exp(-pow(abs(point.z)/(1.9+.114*x),2.))/(1.+.00135*x*x);
      c*=1.-.59*(1.-smoothstep(3.9,6.4,abs(point.x-141.)))*(1.-smoothstep(5.,8.,point.y));
      c*=mix(vec3(1.),vec3(.189,.206,.325)+vec3(1.61,1.34,.86)*l,soir);
    #else
      c*=mix(vec3(1.),vec3(.156,.173,.264),soir);
    #endif
    vec3 haze=mix(vec3(.556,.664,.765),vec3(.133,.114,.157),soir);
    float brume=1.-exp(-d*(.00196+.0000016*d));
    c=mix(c,haze,brume);
  #endif
  gl_FragColor=vec4(c,alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function paysage(scene,spec,espace,notifier){
  const poste=espace==='poste'
  const niveau=poste?(spec.id==='m'?1.575:1.55):spec.decks===2?(espace.includes('-bas-')?.36:2.43):1.23
  const groupe=new T.Group()
  groupe.name='Pleine ligne'
  groupe.position.y=-niveau
  const textures=new Set()
  const pixels=new T.Vector2(1,1)
  const uniforms={soir:{value:0},sol:{value:niveau},pixels:{value:pixels},pret:{value:0},voute:{value:null}}
  function carte(nom,donnees,w,h){
    const t=new T.DataTexture(donnees,w,h,donnees.length===w*h?T.RedFormat:T.RGBAFormat)
    if(nom==='grain')t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true
    t.minFilter=T.LinearMipmapLinearFilter
    t.magFilter=T.LinearFilter
    t.anisotropy=nom==='grain'?4:1
    t.needsUpdate=true
    uniforms[nom]={value:t}
    textures.add(t)
  }
  function ajouter(nom,geo){
    const fil=nom==='FIL'
    const mat=new T.ShaderMaterial({
      vertexShader:vertex,fragmentShader:fragment,uniforms,defines:{[nom]:1},
      side:nom==='CIEL'?T.BackSide:T.DoubleSide,
      transparent:fil,depthWrite:!fil,forceSinglePass:true
    })
    const objet=new T.Mesh(geo,mat)
    objet.name=nom
    objet.frustumCulled=false
    objet.renderOrder=fil?-20:nom==='CIEL'?500:200
    if(fil)objet.onBeforeRender=r=>r.getDrawingBufferSize(pixels)
    groupe.add(objet)
  }
  construire(poste,ajouter,carte)
  ajouter('CIEL',new T.SphereGeometry(1600,32,12))
  scene.add(groupe)
  const ciels=[]
  let actif=true
  function heure(nuit){
    if(!actif)return
    const index=nuit?1:0
    uniforms.soir.value=index
    if(!ciels[index]){
      const url=new URL(nuit?'voute-soir.webp':'voute-jour.webp',import.meta.url)
      const ciel=new T.TextureLoader().load(url.href,t=>{
        if(!actif||uniforms.voute.value!==t)return
        uniforms.pret.value=1
        notifier?.()
      })
      ciel.wrapS=T.RepeatWrapping
      ciels[index]=ciel
      textures.add(ciel)
    }
    const carte=ciels[index]
    uniforms.voute.value=carte
    uniforms.pret.value=carte.image?1:0
  }
  function liberer(){
    if(!actif)return
    actif=false
    groupe.removeFromParent()
    for(const o of groupe.children){o.geometry.dispose();o.material.dispose()}
    for(const t of textures)t.dispose()
    groupe.clear()
    textures.clear()
    ciels.length=0
    uniforms.voute.value=null
  }
  return {heure,liberer}
}
