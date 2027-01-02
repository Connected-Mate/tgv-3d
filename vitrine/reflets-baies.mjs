// Une seule passe réduite par paroi visible, partagée par toutes ses baies.
// Les deux ponts du Bistro disposent de plans de vitrage indépendants.
import * as T from 'three'

const laterale=nom=>/^(?:Vitrage · voyageurs intérieur|Baie voyageur|Vitre de la salle)/i.test(nom)
const xInverse=new T.Matrix4().makeScale(-1,1,1)
const planNeuf=()=>({boite:new T.Box3(),n:0,y:0,z:0,carre:0,produit:0})
function enregistrer(plan,v){
  plan.boite.expandByPoint(v)
  const {y,z}=v
  plan.n++;plan.y+=y;plan.z+=z;plan.carre+=y*y;plan.produit+=y*z
}
function ajuster(p,signe){
  if(p.n<3)return null
  const y=p.y/p.n,z=p.z/p.n
  const den=p.carre-p.y*y
  const a=den>1.e-7?(p.produit-p.z*y)/den:0
  const normale=new T.Vector3(0,a*signe,-signe).normalize()
  const plan=new T.Plane().setFromNormalAndCoplanarPoint(normale,new T.Vector3(0,y,z))
  return {plan,boite:p.boite.expandByScalar(.012)}
}

export function coupeMiroir(camera,plan,miroir){
  // La matrice de symétrie suit l'inclinaison réelle du vitrage. Inverser
  // aussi X dans le repère caméra conserve le sens des faces géométriques.
  const {x,y,z}=plan.normal,d=plan.constant
  miroir.matrix.set(
    1-2*x*x,-2*x*y,-2*x*z,-2*d*x,
    -2*y*x,1-2*y*y,-2*y*z,-2*d*y,
    -2*z*x,-2*z*y,1-2*z*z,-2*d*z,
    0,0,0,1
  ).multiply(camera.matrixWorld).multiply(xInverse)
  miroir.matrixAutoUpdate=false
  miroir.near=camera.near;miroir.far=camera.far
  miroir.updateMatrixWorld(true)
  const projection=miroir.projectionMatrix.copy(camera.projectionMatrix)
  const t=projection.elements
  t[8]*=-1
  // Projection à plan proche oblique (Eric Lengyel). Rejeter le cache
  // extérieur, en gardant la poignée du store devant la fenêtre.
  const section=plan.clone()
  section.constant-=.002
  section.applyMatrix4(miroir.matrixWorldInverse)
  const n=section.normal
  const k=new T.Vector4(n.x,n.y,n.z,section.constant)
  const fond=new T.Vector4(Math.sign(k.x),Math.sign(k.y),1,1)
    .applyMatrix4(miroir.projectionMatrixInverse.copy(projection).invert())
  const den=k.dot(fond)
  if(den<1.e-5)return false
  k.multiplyScalar(2/den)
  t[2]=k.x-t[3];t[6]=k.y-t[7];t[10]=k.z-t[11];t[14]=k.w-t[15]
  miroir.projectionMatrixInverse.copy(projection).invert()
  return true
}

// Borner le rendu à la partie de l’écran occupée par les vitrages.
// Les tranches du volume qui coupent le plan proche sont écrêtées avant
// la division par w. La marge de 8 px couvre le second reflet et ses mips.
function emprise(){
  const p=Array.from({length:8},()=>new T.Vector4()),q=new T.Vector4()
  return (boite,projection,proche,cible)=>{
    const {width:w,height:h}=cible
    let x0=1,y0=1,x1=-1,y1=-1
    function ajouter(v){
      const x=-v.x/v.w,y=v.y/v.w
      x0=Math.min(x,x0);x1=Math.max(x,x1)
      y0=Math.min(y,y0);y1=Math.max(y,y1)
    }
    const a=boite.min,b=boite.max
    for(let i=0;i<8;i++){
      p[i].set(i&1?a.x:b.x,i&2?a.y:b.y,i&4?a.z:b.z,1).applyMatrix4(projection)
      if(p[i].w>=proche)ajouter(p[i])
    }
    for(let i=0;i<8;i++){
      const v=p[i]
      if(v.w>=proche)continue
      for(const axe of [1,2,4]){
        const u=p[i^axe]
        if(u.w>=proche)ajouter(q.lerpVectors(v,u,(proche-v.w)/(u.w-v.w)))
      }
    }
    const x=Math.max(0,Math.floor((1+x0)*w*.5)-8)
    const y=Math.max(0,Math.floor((1+y0)*h*.5)-8)
    const dx=Math.min(w,Math.ceil((1+x1)*w*.5)+8)-x
    const dy=Math.min(h,Math.ceil((1+y1)*h*.5)+8)-y
    if(dx<1||dy<1)return false
    cible.scissor.set(x,y,dx,dy)
    cible.scissorTest=true
    return true
  }
}

function cible(){
  return {carte:{value:null},actif:{value:0},tampon:null,vue:new T.PerspectiveCamera()}
}

// Sur les voitures-bars, la troisième passe est commune à toutes les
// tables de même niveau ou, sur le Duplex, limitée au sol réfléchissant.
// Au Bistro, le bas des deux caisses est dans le même plan incliné.
// Les deux reçoivent la même passe bornée aux dalles réellement visibles.
export function refletsBaies(root,double=false,surface=''){
  const surfaces=[],sol=new T.Box3()
  const bornes=double?[new T.Box3(),new T.Box3()]:null
  let ecran=null
  const groupes=[],plans=[planNeuf(),planNeuf(),planNeuf(),planNeuf()]
  const point=new T.Vector3()
  root.updateMatrixWorld(true)
  root.traverse(o=>{
    if(!o.isMesh)return
    if(surface&&o.material?.name===surface){
      surfaces.push(o)
      const pos=o.geometry.attributes.position
      for(let i=0;i<pos.count;i++)sol.expandByPoint(point.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld))
    }
    if(bornes&&/^(?:Borne ?Ecran|Visuel[ _]Bistro ?Ecrans)$/.test(o.material?.name)){
      // Le clavier bancaire et les écrans vidéo possèdent les mêmes
      // matériaux. Relever uniquement les dalles des caisses, en mètres.
      const a=o.geometry.attributes.position
      for(let i=0;i<a.count;i++){
        point.fromBufferAttribute(a,i)
        const {x,y,z}=point
        if(Math.abs(x-(x<0?-.2985:1.0625))>.162||Math.abs(y-.51175*z-.734)>.0013
          ||z<.668||z>1.12)continue
        bornes[Number(x>0)].expandByPoint(point.applyMatrix4(o.matrixWorld))
        if(!ecran)ecran=new T.Plane(new T.Vector3(0,1,-.51175),-.734)
          .normalize().applyMatrix4(o.matrixWorld)
      }
    }
    if(!laterale(o.material?.name))return
    const a=o.geometry.attributes.position
    for(let i=0;i<a.count;i++){
      point.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
      if(Math.abs(point.z)<1.17)continue
      const indice=Number(point.z>0)+(double&&point.y>1.91?2:0)
      enregistrer(plans[indice],point)
    }
    groupes.push(o)
  })
  if(!groupes.length&&!surfaces.length&&!ecran)return null
  const baies=plans.map((p,i)=>ajuster(p,i%2?1:-1))
  const cibles=[cible(),cible()],taille=new T.Vector2(),volume=new T.Frustum()
  const champ=new T.Matrix4(),niveau={value:-1},cadrer=emprise()
  if(surfaces.length){
    const y=sol.max.y
    sol.min.y=y
    baies[4]={plan:new T.Plane(new T.Vector3(0,1,0),-y),boite:sol.expandByScalar(.009)}
    cibles.push(cible())
  }else if(ecran){
    baies[4]={plan:ecran,boite:new T.Box3()}
    cibles.push(cible())
  }
  function liberer(){
    for(const c of cibles){
      c.tampon?.dispose()
      c.tampon=null;c.carte.value=null;c.actif.value=0
    }
  }
  function tracer(r,scene,camera,tactile){
    // Une borne et son clavier peuvent partager le même matériau. La
    // texture de l’image précédente ne doit jamais rester liée quand on dessine dedans,
    // même si le shader ignore son reflet durant la passe miroir.
    for(const c of cibles){c.actif.value=0;c.carte.value=null}
    if(!camera.isPerspectiveCamera)return
    r.getDrawingBufferSize(taille)
    const facteur=Math.min(tactile?.337:.403,(tactile?576:1152)/Math.max(taille.x,taille.y))
    const w=Math.max(1,Math.ceil(taille.x*facteur)),h=Math.max(1,Math.ceil(taille.y*facteur))
    camera.updateWorldMatrix(true,false)
    volume.setFromProjectionMatrix(champ.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    const dessus=double&&camera.position.y>1.91
    niveau.value=double?Number(dessus):-1
    const anciens=groupes.map(o=>o.visible),etat=surfaces.map(o=>o.visible)
    const initial=r.getRenderTarget()
    try{
      for(const o of groupes)o.visible=false
      for(const [i,c] of cibles.entries()){
        const horizontal=i===2
        if(horizontal&&ecran){
          if(dessus)continue
          const cadre=baies[4].boite.makeEmpty()
          for(const dalle of bornes){
            if(!dalle.isEmpty()&&volume.intersectsBox(dalle))cadre.union(dalle)
          }
          if(cadre.isEmpty())continue
          cadre.expandByScalar(.009)
        }else if(horizontal&&!etat.some(Boolean))continue
        const baie=baies[horizontal?4:i+(dessus?2:0)]
        if(!baie||!volume.intersectsBox(baie.boite)||baie.plan.distanceToPoint(camera.position)<.01)continue
        if(!coupeMiroir(camera,baie.plan,c.vue))continue
        if(!c.tampon){
          c.tampon=new T.WebGLRenderTarget(w,h,{
            type:!tactile&&r.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType,
            generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
          })
          c.tampon.texture.name=horizontal?(ecran?'Bornes · Bistro':surface):'Baie · '+(i?'droite':'gauche')
        }else c.tampon.setSize(w,h)
        if(!cadrer(baie.boite,champ,camera.near,c.tampon))continue
        if(horizontal)for(const o of surfaces)o.visible=false
        r.setRenderTarget(c.tampon)
        r.render(scene,c.vue)
        c.actif.value=1
        c.carte.value=c.tampon.texture
      }
    }finally{
      groupes.forEach((o,i)=>{o.visible=anciens[i]})
      surfaces.forEach((o,i)=>{o.visible=etat[i]})
      r.setRenderTarget(initial)
    }
  }
  const [g,d,h]=cibles
  const vernis=h&&{aspectBar:h.carte,aspectActif:h.actif}
  return {liberer,tracer,horizontal:ecran?null:vernis,caisses:ecran?vernis:null,uniformes:{
    glaceA:g.carte,glaceB:d.carte,activeA:g.actif,activeB:d.actif,niveauVitre:niveau
  }}
}

export function vitrage(m,nuits,prises,barHaut=false){
  if(!prises)return
  m.depthWrite=false
  m.forceSinglePass=true
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,prises.uniformes,{soirSalon:nuits})
    shader.vertexShader='varying vec3 vBaie; varying vec4 vEcran;\n'+shader.vertexShader
      .replace('#include <project_vertex>',`
        #include <project_vertex>
        vBaie=(modelMatrix*vec4(transformed,1.)).xyz;
        vEcran=gl_Position;
      `)
    shader.fragmentShader=`
      varying vec3 vBaie;
      varying vec4 vEcran;
      uniform float soirSalon,activeA,activeB,niveauVitre;
      uniform sampler2D glaceA,glaceB;
      `+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float incidence=clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.);
        float bord=pow(1.-incidence,3.8);
        float lateral=smoothstep(1.17,1.256,abs(vBaie.z));
        float cote=step(0.,vBaie.z);
        vec2 uv=vec2(.5)+vec2(-.5,.5)*(vEcran.xy/vEcran.w);
        float dispo=mix(activeA,activeB,cote)*lateral;
        if(niveauVitre>=0.&&niveauVitre!=step(1.91,vBaie.y))dispo=0.;
        vec3 retour=vec3(.183,.216,.243)*mix(.87,.211,soirSalon);
        if(dispo>.001){
          // Un reflet principal et l'écho décalé dans le second feuillet.
          vec2 autre=uv+vec2(.00213*(1.-cote*2.),.00097)*(1.-incidence);
          vec3 a,b;
          if(cote>.5){
            a=textureLod(glaceB,uv,.32).rgb;
            b=textureLod(glaceB,autre,1.22).rgb;
          }else{
            a=textureLod(glaceA,uv,.32).rgb;
            b=textureLod(glaceA,autre,1.22).rgb;
          }
          retour=mix(retour,min(mix(a,b,.274),vec3(3.43)),dispo);
        }
        // Les doubles vitrages inclinés des bars 2N reprennent les
        // appliques proches et le bandeau sous un angle très rasant.
        float f=${barHaut?'.211+.552*bord+.085*soirSalon':'.078+.337*bord+.036*soirSalon'};
        float fumee=${barHaut?'.102+.035*soirSalon':'.051+.033*soirSalon'};
        ${barHaut?`
        // Éviter que la teinte froide du double vitrage n'efface le
        // reflet des appliques rouges dans un paysage très clair.
        float laque=smoothstep(.03,.31,retour.r-max(retour.g,retour.b));
        f=min(.81,f+.27*laque);
        `:''}
        diffuseColor.a=f+fumee;
        outgoingLight=(retour*f+vec3(.182,.246,.276)*fumee*(1.-.75*soirSalon))/diffuseColor.a;
        #include <opaque_fragment>
      `)
  }
  m.customProgramCacheKey=()=>barHaut?'vitre-reflet-bar-2n':'vitre-reflet-interieur'
}
