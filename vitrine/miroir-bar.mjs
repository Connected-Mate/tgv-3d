import * as T from 'three'

// Le plateau poli du Sud-Est a une face plane à 1,177 m. La sonde de la
// pièce suffit pour les joncs et les cintrages. Sur le dessus on voit aussi
// la presse, les verres et les objets posés à leur emplacement exact.
const niveau=1.177
const boite=new T.Box3(new T.Vector3(1.86,niveau,-.837),new T.Vector3(5.57,niveau,.125))

export function miroir(r,scene){
  if(!r.extensions.has('EXT_color_buffer_float')&&!r.extensions.has('EXT_color_buffer_half_float'))return
  // Un format HDR disponible en écriture ne garantit pas la prise en
  // charge du multisampling. Interroger la carte une fois, hors rendu.
  const gl=r.getContext()
  const possibilites=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES)??[]
  const samples=possibilites.includes(2)?2:possibilites.includes(4)?4:0
  const pixels=samples>2?1_360_000:1_850_000
  const table=new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType,
    minFilter:T.LinearMipmapLinearFilter,
    generateMipmaps:true,
    depthBuffer:true,
    samples
  })
  const miroir=new T.PerspectiveCamera()
  const champ=new T.Frustum(),pv=new T.Matrix4(),sens=new T.Vector3()
  const limite=[new T.Plane(new T.Vector3(0,1,0),-niveau-.00015)]
  const uniforms={
    planInox:{value:null},
    projectionInox:{value:new T.Matrix4()},
    largeurInox:{value:0}
  }
  const entete=`
    uniform sampler2D planInox;
    uniform mat4 projectionInox;
    uniform float largeurInox;
    vec3 surfaceBar(vec3 lointain,vec3 normale,float grain){
      if(largeurInox==0. || abs(lieuBar.y-1.177)>.00022)return lointain;
      float dessus=inverseTransformDirection(normale,viewMatrix).y;
      if(dessus<.97)return lointain;
      vec4 c=projectionInox*vec4(lieuBar,1.);
      if(c.w<.01)return lointain;
      vec2 uv=.5+.5*c.xy/c.w;
      vec2 bord=min(uv,vec2(1.)-uv);
      float poids=smoothstep(.0,.018,min(bord.x,bord.y))*smoothstep(.97,.999,dessus);
      float flou=log2(max(1.,largeurInox*grain*grain*.28));
      // Quatre lectures avant la réduction complète limitent la pulsation
      // du reflet des plafonniers au déplacement de la caméra.
      vec2 pas=.373*exp2(flou)/vec2(textureSize(planInox,0));
      float niveau=max(0.,flou-.91);
      vec3 local=(textureLod(planInox,uv+pas,niveau).rgb+textureLod(planInox,uv-pas,niveau).rgb
        +textureLod(planInox,uv+vec2(-pas.x,pas.y),niveau).rgb+textureLod(planInox,uv+vec2(pas.x,-pas.y),niveau).rgb)*.25;
      return mix(lointain,local,poids*.965);
    }
  `
  function projeter(oeil){
    const cible=uniforms.planInox
    cible.value=null
    uniforms.largeurInox.value=0
    oeil.updateMatrixWorld()
    pv.multiplyMatrices(oeil.projectionMatrix,oeil.matrixWorldInverse)
    if(oeil.position.y<=niveau||!champ.setFromProjectionMatrix(pv).intersectsBox(boite))return
    const w=r.domElement.width,h=r.domElement.height
    const taille=Math.min(.94,Math.sqrt(pixels/(w*h)))
    // Garder les cinq premiers niveaux de réduction centrés sur des blocs pairs.
    const bloc=x=>Math.max(32,32*Math.round(x*taille/32))
    table.setSize(bloc(w),bloc(h))
    miroir.projectionMatrix.copy(oeil.projectionMatrix)
    miroir.projectionMatrixInverse.copy(oeil.projectionMatrixInverse)
    miroir.position.copy(oeil.position)
    miroir.position.y=2*niveau-oeil.position.y
    miroir.up.set(0,-1,0)
    oeil.getWorldDirection(sens)
    sens.y*=-1
    miroir.lookAt(sens.add(miroir.position))
    miroir.updateMatrixWorld()
    uniforms.projectionInox.value.multiplyMatrices(miroir.projectionMatrix,miroir.matrixWorldInverse)
    const ancien=r.getRenderTarget(),coupe=r.clippingPlanes
    try{
      r.clippingPlanes=limite
      r.setRenderTarget(table)
      r.render(scene,miroir)
    }finally{
      r.setRenderTarget(ancien)
      r.clippingPlanes=coupe
    }
    cible.value=table.texture
    uniforms.largeurInox.value=table.width
  }
  return {
    projeter,uniforms,entete,
    modifier:source=>source.replace(
      'return envMapColor.rgb * envMapIntensity;',
      'return surfaceBar(envMapColor.rgb * envMapIntensity,normal,roughness);'
    ),
    quitter(){table.dispose()}
  }
}
