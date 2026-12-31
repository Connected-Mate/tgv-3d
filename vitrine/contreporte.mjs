// Ombre de proximité sous le vantail déboîté. La position des portes vient
// des nœuds animés du GLB, y compris si l'on arrête la lecture en cours de route.
const gabarits={
  horizon:[.672,1.146,.117],
  deux:[.5645,1.0855,.040],
  simple:[.5895,.964,0]
}

function code(spec,bas){
  const [largeur,demi,r]=gabarits[spec.id==='m'?'horizon':spec.decks===1?'simple':'deux']
  return `
  // Deux faces concourantes. La première appartient au vantail lui-même,
  // la seconde reste en retrait sur les panneaux et vitrages de la voiture.
  {
    vec3 surfaceAcces=cameraPosition-vViewPosition*mat3(viewMatrix);
    float leveeAcces=abs(levierAcces);
    float cotePorte=sign(levierAcces);
    if(leveeAcces>.0003 && surfaceAcces.z*cotePorte>1.246 &&
       surfaceAcces.y>.298 && surfaceAcces.y<3.19){
      vec4 ecarts=min(abs(surfaceAcces.x-centresAcces[0]),abs(surfaceAcces.x-centresAcces[1]));
      ecarts=min(ecarts,abs(surfaceAcces.x-centresAcces[2]));
      float xPorte=min(min(ecarts.x,ecarts.y),min(ecarts.z,ecarts.w));
      float yPorte=surfaceAcces.y-${(bas+demi).toFixed(5)};
      float courbeAcces=${r.toFixed(5)};
      vec2 cadreAcces=vec2(${largeur.toFixed(5)},${demi.toFixed(5)})-courbeAcces;
      vec2 dBord=vec2(xPorte,abs(yPorte))-cadreAcces;
      float bordAcces=length(max(dBord,vec2(0.)))+min(max(dBord.x,dBord.y),0.)-courbeAcces;
      float forceAcces=smoothstep(.001,.043,leveeAcces);
      if(vVantail>.5){
        // Joint comprimé et mince retour lumineux sur l'arrondi de la tôle.
        // Limiter la brillance du filet s'il devient plus étroit qu'un pixel.
        float facePorte=abs(inverseTransformDirection(normal,viewMatrix).z);
        float pasBord=max(.0006,fwidth(bordAcces));
        float eclairageBord=1.-smoothstep(.0008,.0016+.6*pasBord,abs(bordAcces+.0066));
        float chantPorte=1.-smoothstep(.14,.86,facePorte);
        float jointPorte=smoothstep(-.0068-pasBord,-.0006,bordAcces);
        float densite=1.-smoothstep(.004,.019,pasBord);
        outgoingLight*=1.-forceAcces*(.387*chantPorte+.449*jointPorte*densite);
        outgoingLight+=vec3(.063,.053,.048)*forceAcces*eclairageBord*densite*(.48+.52*facePorte);
      }else{
        // La pénombre s’élargit au cours de la sortie du vantail.
        float diffusionAcces=.027+.684*leveeAcces;
        float contactAcces=1.-smoothstep(-.065,diffusionAcces,bordAcces);
        vec2 sousPorte=vec2(xPorte,abs(yPorte+leveeAcces*.37))-cadreAcces;
        float sourceAcces=length(max(sousPorte,vec2(0.)))+min(max(sousPorte.x,sousPorte.y),0.)-courbeAcces;
        float dessousAcces=1.-smoothstep(-.024,.038+leveeAcces*1.25,sourceAcces);
        float jupeAcces=smoothstep(1.246,1.325,surfaceAcces.z*cotePorte);
        outgoingLight*=1.-forceAcces*jupeAcces*(.286*contactAcces+.207*dessousAcces);
      }
    }
  }`
}

export function contreporte(racine,spec,pistes){
  const portes=pistes.filter(({noeud})=>noeud.name.startsWith('Porte_R'))
  if(!portes.length)return {actualiser(){},liberer(){}}
  const flancs=[1,-1].map(s=>portes.filter(p=>p.cote===s).map(p=>p.noeud))
  if(flancs.some(f=>!f.length||f.length>12))throw new Error('Nombre de vantaux inconnu')
  const repos=flancs.map(f=>Math.abs(f[0].position.z))
  const bas=flancs[0][0].position.y
  const glsl=code(spec,bas)
  const levier={value:0},centres={value:new Float32Array(12).fill(-1000)}
  const registres=new Map()
  racine.traverse(o=>{
    const m=o.material
    if(!o.isMesh||!m?.isMeshStandardMaterial||registres.has(m))return
    const cle=m.customProgramCacheKey()
    if(!cle.includes('-tgv-laque-')&&!cle.includes('-eclairement-baie-')&&!cle.includes('-eclairement-verre-'))return
    const {customProgramCacheKey,onBeforeCompile}=m
    registres.set(m,{customProgramCacheKey,onBeforeCompile})
    m.customProgramCacheKey=()=>cle+'-contreporte-'+spec.id
    m.onBeforeCompile=function(shader,gl){
      onBeforeCompile.call(this,shader,gl)
      shader.uniforms.levierAcces=levier
      shader.uniforms.centresAcces=centres
      const variable='varying float vVantail;\n'
      shader.vertexShader=variable+shader.vertexShader.replace('#include <project_vertex>',`
        vVantail=step(abs(modelMatrix[3].y-${bas.toFixed(5)}),.003)*step(1.30,abs(modelMatrix[3].z));
        #include <project_vertex>`)
      shader.fragmentShader=variable+'uniform float levierAcces;\nuniform vec4 centresAcces[3];\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',glsl+'\n#include <opaque_fragment>')
    }
    m.needsUpdate=true
  })
  function actualiser(){
    levier.value=0
    for(let s=0;s<flancs.length;s++){
      const flanc=flancs[s]
      const levee=Math.abs(flanc[0].position.z)-repos[s]
      if(levee<.0003)continue
      levier.value=s?-levee:levee
      for(let i=0;i<flanc.length;i++)centres.value[i]=flanc[i].position.x
      break
    }
  }
  function liberer(){
    for(const [m,source] of registres){
      Object.assign(m,source)
      m.needsUpdate=true
    }
    registres.clear()
  }
  return {actualiser,liberer}
}
