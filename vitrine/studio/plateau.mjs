// Plateau de prise de vue. Les lampes photographiques ont une étendue dans
// le reflet de la carrosserie. Seuls les rails et le sol utilisent le miroir.
import * as T from 'three'

const vec=(x,y,z)=>new T.Vector3(x,y,z)
const solY=-.033
const sommet=String.raw`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 monde;
  void main(){
    monde=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(monde,1.);
    #include <logdepthbuf_vertex>
  }
`
const fin=String.raw`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`
const bruit=String.raw`
  float hash(vec2 p){
    vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.x+v.y)*v.z);
  }
  float grain(vec2 p){
    vec2 a=floor(p),b=fract(p);
    b=b*b*(3.-2.*b);
    return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),
               mix(hash(a+vec2(0.,1.)),hash(a+1.),b.x),b.y);
  }
  float carre(float x){return x*x;}
  float cloche(float x){return exp(-x*x);}
`
const degrade=String.raw`
  vec3 horizon(vec3 v){
    float e=clamp(v.y,-.5,.9);
    vec3 c=vec3(.002,.003,.006);
    c+=vec3(.016,.022,.031)*cloche((e+.006)*8.8);
    c+=vec3(.074,.09,.116)*cloche((e-.061)*6.8)*cloche((v.z-.293)*2.7);
    c+=vec3(.054,.055,.061)*cloche((e-.023)*7.5)*cloche((v.z+.442)*2.6);
    c+=vec3(.024,.031,.042)*cloche((e-.28)*7.5)*(1.-abs(v.z));
    return c;
  }
`
const surface=String.raw`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 monde;
  uniform sampler2D miroir;
  uniform vec2 taille;
  uniform float niveau;
  uniform vec3 quais[3];
  ${bruit}
  ${degrade}
  void main(){
    #include <logdepthbuf_fragment>
    vec3 direction=normalize(monde-cameraPosition);
    float d=distance(monde,cameraPosition);
    vec2 p=monde.xz;
    float f=max(fwidth(p.x),fwidth(p.y));
    float ras=pow(1.-clamp(-direction.y,0.,1.),4.);
    float large=grain(p*.77)-.5;
    float veinure=grain(p*vec2(5.,1.7)+large*.63)-.5;
    float g=grain(p*64.)-.5;
    float usure=(grain(p*.31)-.5)*.24+large*.105+veinure*.048+g*.022*(1.-smoothstep(.007,.03,f));
    float piste=0.,face=0.,occl=0.,feux=0.,angle=0.;
    for(int j=0;j<3;j++){
      vec3 q=quais[j];
      if(q.z<.1)continue;
      vec2 t=p-q.xy;
      float z=abs(t.y);
      float a=abs(z-.752);
      float dz=max(.0006,fwidth(t.y))*.68;
      float gorge=1.-smoothstep(.063-dz,.063+dz,a);
      float acier=1.-smoothstep(.031-dz,.031+dz,a);
      float bord=1.-smoothstep(.005-dz,.005+dz,abs(a-.033));
      piste+=gorge;
      face+=acier;
      angle+=bord;
      float finRame=1.-smoothstep(55.,136.,t.x);
      float sous=smoothstep(-.8,2.1,t.x)*finRame;
      float empreinte=smoothstep(.2,2.82,t.x)*finRame;
      float flou=(1.-smoothstep(.18,3.2,z))*sous;
      float precise=(1.-smoothstep(.57,1.67,z))*empreinte;
      float contactAvant=cloche((t.x-1.6)/1.53)*cloche(z/.96);
      occl+=.44*flou+.52*precise+.21*contactAvant;
      occl+=.29*cloche((z-.75)/.37)*cloche((t.x-4.1)/2.12);
      float aval=smoothstep(-10.,-1.6,t.x)*(1.-smoothstep(-2.,.6,t.x));
      feux+=aval*cloche((z-.83)/(1.11-.075*t.x));
    }
    vec2 uv=gl_FragCoord.xy/taille;
    vec2 epaisseur=1./taille;
    float b=grain(p*vec2(22.,7.))-.5;
    vec2 delta=vec2(2.4*g+1.5*large,2.8*b+3.*veinure)*epaisseur;
    float loin=smoothstep(11.,52.,d);
    vec2 st=vec2(uv.x,1.-uv.y)+delta*(1.-loin);
    float niveauFlou=mix(.94,3.01,1.-ras)+usure*2.7+log2(max(.38,taille.y/980.));
    vec4 r=textureLod(miroir,st,clamp(niveauFlou,.1,6.6));
    vec3 lumiere=vec3(.022,.031,.042);
    float haut=cloche((p.y+.8)/17.)*cloche((p.x+.9)/10.);
    lumiere+=vec3(.055,.062,.074)*haut;
    lumiere+=vec3(.021,.028,.044)*cloche((p.y-7.)/5.)*cloche((p.x+3.)/10.);
    lumiere+=vec3(.024,.017,.013)*cloche((p.y+11.)/6.)*cloche((p.x+5.)/12.);
    lumiere+=vec3(.019,.016,.014)*feux;
    lumiere*=1.+usure;
    vec3 couleur=lumiere;
    float indirect=mix(.068,.259,ras)*niveau*(1.-smoothstep(37.,79.,d));
    couleur=mix(couleur,r.rgb/max(.001,r.a),clamp(indirect*r.a,0.,1.));
    couleur=mix(couleur,vec3(.017,.020,.023),clamp(piste,0.,1.));
    vec3 poli=vec3(.14,.155,.171)*(.61+ras+usure*3.6+b*.1);
    poli+=.12*textureLod(miroir,st,.46).rgb;
    couleur=mix(couleur,poli,clamp(face,0.,1.));
    couleur+=vec3(.21,.207,.19)*angle;
    couleur*=1.-min(.978,occl);
    couleur=mix(couleur,horizon(direction),smoothstep(32.,82.,d));
    gl_FragColor=vec4(couleur,1.);
    ${fin}
  }
`
const fond=String.raw`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 monde;
  ${bruit}
  ${degrade}
  void main(){
    #include <logdepthbuf_fragment>
    vec3 v=normalize(monde-cameraPosition);
    vec3 c=horizon(v);
    gl_FragColor=vec4(c,1.);
    ${fin}
  }
`

export const lireCiel=`
      uniform sampler2D image;
      uniform float uDepart,taux,hauteur,attaque;
      vec3 paysage(vec3 dir){
        float u=atan(dir.z,dir.x)/6.283185307+uDepart;
        float v=asin(clamp(dir.y,-1.,1.))/3.14159265+.5;
        v+=hauteur*(1.-smoothstep(.47,.86,v));
        vec3 c=texture2D(image,vec2(u,clamp(v,.0,1.))).rgb;
        c*=taux;
        c=mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),attaque);
        return c;
      }
`

// La brume de la rame doit se fondre dans le même dégradé que le sol
// et la cyclo, y compris si la caméra regarde entre deux voitures.
export function fondDeStudio(groupe,lointain){
  const materiaux=new Set()
  groupe.traverse(o=>{
    const m=o.material
    if(!m?.isMeshStandardMaterial||!m.fog||materiaux.has(m))return
    materiaux.add(m)
    const avant=m.onBeforeCompile,cle=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cle+'-studio'
    m.onBeforeCompile=function(code,r){
      avant.call(this,code,r)
      Object.assign(code.uniforms,lointain)
      code.fragmentShader=`
        #ifndef FOG_EXP2
          ${lireCiel}
        #endif
        float cloche(float x){return exp(-x*x);}
        ${degrade}
      `+code.fragmentShader.replace('#include <lights_fragment_begin>',`
        #ifdef FOG_EXP2
          // Une source de studio étendue élargit la distribution des reflets
          // directs. Conserver la rugosité mesurée pour la carte de reflets.
          float rugositeTole=material.roughness;
          material.roughness=min(1.,sqrt(rugositeTole*rugositeTole+.045));
          #ifdef USE_CLEARCOAT
            float rugositeLaque=material.clearcoatRoughness;
            material.clearcoatRoughness=min(1.,sqrt(rugositeLaque*rugositeLaque+.061));
          #endif
        #endif
        #include <lights_fragment_begin>
        #ifdef FOG_EXP2
          material.roughness=rugositeTole;
          #ifdef USE_CLEARCOAT
            material.clearcoatRoughness=rugositeLaque;
          #endif
        #endif
      `).replace('#include <fog_fragment>',`
        #ifdef FOG_EXP2
          #include <fog_fragment>
          vec3 axeVue=normalize(-vViewPosition*mat3(viewMatrix));
          vec3 cielDuStudio=linearToOutputTexel(vec4(horizon(axeVue),1.)).rgb;
          gl_FragColor.rgb=mix(gl_FragColor.rgb,cielDuStudio,smoothstep(25.,83.,vFogDepth));
        #elif defined(USE_FOG)
          // L’air diffuse une teinte uniforme. Les détails du panorama
          // n’interviennent qu’au lointain, quand la voie se perd de vue.
          {
            float profondeurAir=smoothstep(fogNear,fogFar,vFogDepth);
            gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.46*profondeurAir);
            vec3 axeVoie=-vViewPosition*mat3(viewMatrix);
            float abscissePlateau=axeVoie.x+cameraPosition.x;
            if(abscissePlateau>239. || abscissePlateau< -50.){
              float portee=abscissePlateau>0.?smoothstep(239.,278.,abscissePlateau):smoothstep(50.,90.,-abscissePlateau);
              vec3 fondPaysage=linearToOutputTexel(vec4(paysage(normalize(axeVoie)),1.)).rgb;
              gl_FragColor.rgb=mix(gl_FragColor.rgb,fondPaysage,portee);
            }
          }
        #endif
      `)
    }
  })
}

function environnement(rendu) {
  const box=new T.Scene()
  box.background=new T.Color(.033,.039,.049)
  const cube=new T.BoxGeometry(1,1,1)
  function lampe(x,y,z,l,h,p,intensite,couleur=0xffffff,ry=0,rx=0){
    const c=new T.Color(couleur).multiplyScalar(intensite)
    const b=new T.Mesh(cube,new T.MeshBasicMaterial({color:c,side:T.DoubleSide}))
    b.position.set(x,y,z);b.scale.set(l,h,p);b.rotation.set(rx,ry,0)
    box.add(b)
  }
  // Diffuseur suspendu, contre-jour bleu, bandes de modelage sur les épaulements.
  lampe(2.1,11.9,6.6,15.2,.09,3.8,2.39,0xfff9f0,-.11,-.26)
  lampe(3,10.4,-3.3,18,.064,.47,3.55,0xe3edff,.19,.3)
  lampe(-1.6,8.75,2.06,5.8,.046,.64,.93,0xfffcf4,.27,-.28)
  lampe(-4.3,9.3,-1.27,5.6,.12,.43,.48,0xb7e1ff,.15,.13)
  lampe(-6.5,9.2,1.57,5.4,.046,.16,1.36,0xe1ecfc,-.17,-.28)
  lampe(-2,6,-6.2,24,.08,1.1,4.7,0xc0d9fc,.1,.56)
  lampe(1,5,8.8,29,.06,.65,6.3,0xfff2db,0,-.5)
  lampe(-3,4,9,27,.02,.22,7.8,0xdbeaff,0,-.55)
  lampe(-5,3.2,-9,16,5.6,.02,.18,0xedc6bb)
  lampe(-6,2.22,7,8,3.8,.07,.57,0xb3c2d6,-.61)
  lampe(-9,1.3,-1.7,.1,4,3.6,.19,0xeaf0ff,.45)
  for(const z of [-8,-7.2,5.7])lampe(-12,4,z,.03,8,.35,2.67,0xd9e6f4,.12)
  lampe(-7,9.3,.5,.3,.12,24,2.17,0xfff8f2,-.12)
  lampe(14,5,-12,.6,11,8,1.6,0xbad6ff,.34)
  lampe(4,-2,0,45,.1,38,.157,0x9caabd)
  const gen=new T.PMREMGenerator(rendu)
  const env=gen.fromScene(box,.023,.1,75,{size:256})
  cube.dispose()
  for(const b of box.children)b.material.dispose()
  gen.dispose()
  return env
}

export function plateau(rendu,scene,camera,hauteQualite) {
  const accessoires=new T.Group()
  const lumiere=new T.Group()
  const env=environnement(rendu)
  const arriere=new T.Mesh(new T.SphereGeometry(160,36,22),new T.ShaderMaterial({
    vertexShader:sommet,fragmentShader:fond,side:T.BackSide,depthWrite:false
  }))
  arriere.renderOrder=-20
  accessoires.add(arriere)
  const uniforms={
    taille:{value:new T.Vector2()},miroir:{value:null},niveau:{value:1.04},
    quais:{value:[vec(0,0,0),vec(0,0,0),vec(0,0,0)]}
  }
  const miroir=new T.WebGLRenderTarget(1,1,{
    type:rendu.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true
  })
  uniforms.miroir.value=miroir.texture
  const sol=new T.Mesh(new T.PlaneGeometry(242,242).rotateX(-Math.PI/2),new T.ShaderMaterial({
    vertexShader:sommet,fragmentShader:surface,uniforms
  }))
  sol.position.y=solY
  accessoires.add(sol)
  const douce=new T.HemisphereLight(0xfffdfb,0x949ba3,.36)
  const devant=new T.DirectionalLight(0xfffcf5,1.58)
  devant.position.set(-6.1,6.12,6.5)
  const retour=new T.DirectionalLight(0xd3e0f9,1.37)
  retour.position.set(3.3,4.7,-.9)
  const faible=new T.DirectionalLight(0xfff7f0,.68)
  faible.position.set(-5.4,2.1,-3.6)
  const rebond=new T.DirectionalLight(0xe4eeff,.326)
  rebond.position.set(.9,-1.7,5.8)
  lumiere.add(douce,devant,retour,faible,rebond)
  scene.add(accessoires,lumiere)
  const lyre=new T.PerspectiveCamera()
  const bascule=new T.Matrix4().makeScale(1,-1,1)
  function activer(positions){
    accessoires.visible=lumiere.visible=true
    // Sur la vue de face, décaler le contre-jour hors de l’axe des projecteurs.
    if(positions.length===3)retour.position.set(5.1,4.7,-3.88)
    else retour.position.set(3.3,4.7,-.9)
    scene.background=null
    scene.environment=env.texture
    scene.environmentIntensity=.74
    scene.environmentRotation.set(0,0,0)
    scene.fog=new T.FogExp2(new T.Color(.026,.034,.049),.0165)
    rendu.toneMappingExposure=1.04
    uniforms.quais.value.forEach((v,i)=>v.set(...(positions[i]||[0,0,0])))
  }
  function refleter(){
    const t=rendu.getDrawingBufferSize(uniforms.taille.value)
    const e=hauteQualite?.54:.38
    miroir.setSize(Math.ceil(t.x*e),Math.ceil(t.y*e))
    camera.updateMatrixWorld()
    lyre.copy(camera)
    lyre.matrixAutoUpdate=false
    lyre.matrix.multiplyMatrices(bascule,camera.matrixWorld).multiply(bascule)
    lyre.matrix.elements[13]+=2*solY
    lyre.matrixWorldNeedsUpdate=true
    accessoires.visible=false
    const cible=rendu.getRenderTarget()
    try{
      rendu.setRenderTarget(miroir)
      rendu.render(scene,lyre)
    }finally{
      rendu.setRenderTarget(cible)
      accessoires.visible=true
    }
  }
  function cacher(){accessoires.visible=lumiere.visible=false}
  return {activer,cacher,refleter,uniforms,accessoires,lumiere,env}
}

