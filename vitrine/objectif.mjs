import * as T from 'three'
import {glsl as diffusion} from './fanaux.mjs'

// Les positions en espace caméra sont reconstruites à partir du tampon
// de profondeur, logarithmique dans la visite, classique en studio. Le rayon des ombres de proximité est exprimé en mètres.
const fragment=`
  uniform sampler2D uScene,uProfondeur,uSol;
  uniform vec2 uPixels,uOuverture;
  uniform vec2 uPlage;
  uniform float uLoin,uNuit,uReflet,uStudio,uPerspective,uSalle;
  varying vec2 vUv;
  ${diffusion}
  float lecture(vec2 uv) {
    float p=texture2D(uProfondeur,uv).r;
    #ifdef STUDIO_PERSPECTIVE
      return uPlage.x*uPlage.y / (uPlage.y-p*(uPlage.y-uPlage.x));
    #else
      return exp2(p*uLoin)-1.;
    #endif
  }
  vec3 rayonLocal(vec2 uv, float d){
    return vec3((2.*uv-1.)*uOuverture,-1.)*d;
  }
  float relief(){
    if(uPerspective<.5)return 1.;
    float d=lecture(vUv);
    vec3 p=rayonLocal(vUv,d);
    vec3 tx=dFdx(p),ty=dFdy(p);
    if(d>.998*(exp2(uLoin)-1.)||d>140.)return 1.;
    float pixelMetre=d*2.*uOuverture.y/uPixels.y;
    if(max(abs(tx.z),abs(ty.z))>pixelMetre*6.3)return 1.;
    vec3 normale=normalize(cross(tx,ty));
    float rayonM=mix(.197,.077,uSalle);
    float rayonPx=min(46.,rayonM/pixelMetre);
    if(rayonPx<1.6)return 1.;
    float ombre=0.;
    const mat2 rotation=mat2(-.73737,.67549,-.67549,-.73737);
    vec2 axe=vec2(.8843,.4669);
    for(int i=0;i<14;i++){
      float r=(float(i)+1.2)/15.;
      vec2 uv=vUv+axe*mix(1.13,rayonPx,r*r*.71+.29*r)/uPixels;
      axe=rotation*axe;
      float z=lecture(uv);
      vec3 v=rayonLocal(uv,z)-p;
      float l=length(v);
      float angle=(dot(normale,v)-.00052-pixelMetre*.53)/max(.00001,l);
      float k=1.-smoothstep(rayonM*.31,rayonM*1.38,l);
      ombre+=k*smoothstep(.04,.91,angle);
    }
    return max(.54,1.-ombre*.071*smoothstep(1.4,4.,rayonPx));
  }
  float bruit(vec2 p){
    vec3 q=fract(vec3(p.xyx)*.1031);
    q+=dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
  // Ce reflet n’apparaît que sur le sol du cyclorama sous la rame. Même
  // projection que la caméra, inversée à la hauteur du plateau. Le flou croît
  // avec la hauteur apparente de la surface au-dessus du plateau satiné.
  vec3 plateau(vec3 base){
    if(uReflet==0.)return base;
    vec2 auSol=vec2(vUv.x,1.-vUv.y);
    float flou=2.15+1.93*smoothstep(.45,.93,auSol.y);
    vec4 r=textureLod(uSol,auSol,flou);
    float q=.046*r.a*uReflet;
    return mix(base,max(r.rgb/max(r.a,.0001),vec3(.0)),q);
  }
  void main(){
    vec4 f=texture2D(uScene,vUv);
    float a=clamp(f.a,0.,1.);
    float contact=relief();
    vec3 signal=diffusionFanaux();
    vec3 rgb=f.rgb*contact+signal;
    a=clamp(a+max(signal.r,signal.b)*.7,0.,1.);
    if(uStudio>.5) {
      // Dégradé du plateau, laissé à la même exposition que la rame.
      vec2 e=vUv-vec2(.38,.46);
      float halo=1.-smoothstep(.0,.8,length(e));
      float bas=1.-smoothstep(.03,.54,vUv.y);
      vec3 mur=mix(vec3(.735,.802,.858),vec3(1.15,1.18,1.21),vUv.y);
      mur+=vec3(.19,.168,.141)*halo+bas*vec3(.28,.26,.23);
      vec3 nuit=mix(vec3(.011,.019,.036),vec3(.018,.029,.052),vUv.y);
      nuit+=vec3(.034,.04,.052)*halo+vec3(.011,.015,.017)*bas;
      vec3 fond=plateau(mix(mur,nuit,uNuit));
      rgb+=fond*(1.-a);
      a=1.;
    }
    gl_FragColor=vec4(rgb/max(.0001,a),a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    float grain=(bruit(gl_FragCoord.xy)-.5)*.0046;
    gl_FragColor.rgb=(gl_FragColor.rgb+grain)*a;
  }
`

const compatibleHDR=gl=>gl.getExtension('EXT_color_buffer_float')&&gl.getExtension('OES_texture_float_linear')

// En MSAA, le centre du pixel peut être hors d’un triangle très rasant.
// Pour le tampon logarithmique, interpoler la profondeur sur un échantillon
// couvert. Sinon le chant du palier peut passer devant la porte fermée.
for(const morceau of ['logdepthbuf_pars_vertex','logdepthbuf_pars_fragment']){
  T.ShaderChunk[morceau]=T.ShaderChunk[morceau].replace(/^(\s*)varying float vFragDepth;/m,'$1centroid varying float vFragDepth;')
}

export function creerRendu(tactile,logarithmique=true){
  const options={alpha:true,powerPreference:'high-performance',logarithmicDepthBuffer:logarithmique,preserveDrawingBuffer:false}
  if(tactile){
    // En HDR, seule la feuille plein écran arrive sur le canevas. La profondeur
    // et l'anticrénelage de la rame sont déjà calculés dans la cible hors écran.
    const canvas=document.createElement('canvas')
    const context=canvas.getContext('webgl2',{...options,depth:false,antialias:false})
    if(context&&compatibleHDR(context))return new T.WebGLRenderer({...options,canvas,context,depth:false})
    // Le rendu direct exige un vrai tampon de profondeur.
    context?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return new T.WebGLRenderer({...options,antialias:true})
}

export class Objectif{
  constructor(renderer) {
    this.rendu=renderer
    const gl=renderer.getContext()
    this.hdr=!!compatibleHDR(gl)
    if(!this.hdr)return
    const echantillons=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)
    this.msaa=Math.min(4,echantillons?.[0]||0)
    this.miroir=new T.PerspectiveCamera()
    this.retour=new T.Matrix4().makeScale(1,-1,1)
    this.taille=new T.Vector2()
    const sources=this.neutres=Array.from({length:3},()=>new T.Vector4(0,0,1,0))
    this.u={
      uScene:{value:null},uProfondeur:{value:null},uSol:{value:null},
      uPlage:{value:new T.Vector2()},uPixels:{value:new T.Vector2()},uOuverture:{value:new T.Vector2()},
      uLoin:{value:1},uNuit:{value:0},uSalle:{value:0},uReflet:{value:0},
      uPerspective:{value:1},uStudio:{value:0},
      uFanauxVoisins:{value:Array.from({length:6},()=>new T.Vector4(0,0,1,0))},
      uBlancVoisin:{value:new T.Vector3(1,.838,.634)},
      uFanaux:{value:sources},uBlancFanal:{value:new T.Vector3(1,1,1)}
    }
    const m=new T.ShaderMaterial({
      defines:renderer.capabilities.logarithmicDepthBuffer?{}:{STUDIO_PERSPECTIVE:1},
      depthTest:false,depthWrite:false,uniforms:this.u,
      vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader:fragment
    })
    this.fin=new T.Scene()
    this.viseur=new T.OrthographicCamera(-1,1,1,-1,0,1)
    const feuille=new T.Mesh(new T.PlaneGeometry(2,2),m)
    feuille.frustumCulled=false
    this.fin.add(feuille)
  }
  allouer(reflet) {
    const {x:w,y:h}=this.rendu.getDrawingBufferSize(this.taille)
    const samples=w*h>6500000?0:this.msaa
    const u=this.u
    if(this.cible?.width!==w||this.cible.height!==h||this.cible.samples!==samples){
      this.liberer()
      const rt=this.cible=new T.WebGLRenderTarget(w,h,{
        type:T.HalfFloatType,samples,depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)
      })
      u.uPixels.value.set(w,h);u.uScene.value=rt.texture
      u.uProfondeur.value=rt.depthTexture
    }
    if(reflet&&!this.sol){
      this.sol=new T.WebGLRenderTarget(Math.ceil(w/4),Math.ceil(h/4),{
        type:T.HalfFloatType,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true})
      u.uSol.value=this.sol.texture
    }
  }
  liberer(){
    this.cible?.dispose();this.sol?.dispose()
    this.cible=null;this.sol=null
    if(this.u)this.u.uScene.value=this.u.uSol.value=this.u.uProfondeur.value=null
  }
  tracer(modele) {
    const {rendu:r,vue,scene,feux,options,espace,ombre,lumiere}=modele
    const camera=vue.camera
    feux?.actualiser(camera)
    modele.baies?.tracer(r,scene,camera,modele.tactile)
    if(!this.hdr){r.render(scene,camera);return}
    const u=this.u
    u.uFanaux.value=feux?.positions||this.neutres
    if(feux)u.uBlancFanal.value=feux.blanc
    if(!r.capabilities.logarithmicDepthBuffer){
      const voisins=modele.voisins||[]
      for(let i=0;i<2;i++){
        const autre=voisins[i]
        autre?.actualiser(camera)
        if(autre)u.uBlancVoisin.value.copy(autre.blanc)
        for(let j=0;j<3;j++)u.uFanauxVoisins.value[3*i+j].copy(autre?.positions[j]||this.neutres[j])
      }
    }
    u.uNuit.value=Number(options.soir);u.uPerspective.value=Number(!vue.entier)
    u.uSalle.value=Number(vue.salle);u.uStudio.value=Number(!vue.salle&&!modele.detourer)
    u.uLoin.value=Math.log2(1+camera.far)
    u.uPlage.value.set(camera.near,camera.far)
    u.uOuverture.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
    u.uReflet.value=0
    const reflet=!espace&&!vue.entier&&!options.voie&&camera.position.y>.22
      &&camera.position.distanceTo(vue.centre)<90
    this.allouer(reflet)
    const m=this.miroir
    try{
      r.setRenderTarget(this.cible)
      r.render(scene,camera)
      if(reflet) {
        m.copy(camera)
        m.matrixAutoUpdate=false
        m.matrix.multiplyMatrices(this.retour,camera.matrixWorld).multiply(this.retour)
        // Le plateau passe sous les boudins, 26 mm sous le dessus du rail.
        m.matrix.elements[13]+=2*lumiere.sol.position.y
        m.matrixWorldNeedsUpdate=true
        ombre.visible=false;lumiere.sol.visible=false
        r.setRenderTarget(this.sol)
        r.render(scene,m)
        u.uReflet.value=T.MathUtils.smoothstep(camera.position.y,.22,1.3)
      }
    }finally{
      if(reflet){ombre.visible=true;lumiere.sol.visible=true}
      r.setRenderTarget(null)
    }
    r.render(this.fin,this.viseur)
  }
}
