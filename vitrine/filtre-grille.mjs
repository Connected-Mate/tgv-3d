// La texture contient 64 motifs verticaux de huit texels. Le niveau 3
// intègre exactement une période, sans remplacer la texture en gros plan.
const trame=`
  #include <map_fragment>
  float cyclesGrille=64.*length(vec2(dFdx(vMapUv.x),dFdy(vMapUv.x)));
  vec3 moyenneGrille=diffuse*textureLod(map,vMapUv,3.).rgb;
  diffuseColor.rgb=mix(diffuseColor.rgb,moyenneGrille,smoothstep(.19,.34,cyclesGrille));
`

// Sud-Est. La fondamentale du profil reste lisible quand les arêtes
// les plus fines du pli ne le sont plus. Les deux coefficients sont les
// projections en lumière linéaire du motif d’origine sur cosinus et sinus.
// Une ouverture d’un pixel puis une extinction avant la fréquence de
// Nyquist évitent les battements dans les travellings obliques.
const persiennes=`
  #include <map_fragment>
  vec2 pente=64.*vec2(dFdx(vMapUv.x),dFdy(vMapUv.x));
  float cadence=length(pente);
  vec3 moyenne=diffuse*textureLod(map,vMapUv,3.).rgb;
  float phase=6.283185307*fract(64.*vMapUv.x);
  float pas=max(.00001,3.141592654*cadence);
  float ouverture=(sin(pas)/pas)*(1.-smoothstep(.355,.497,cadence));
  vec3 motif=vec3(.461,.450,.402)*cos(phase)+vec3(.495,.481,.455)*sin(phase);
  vec3 filtre=moyenne*(1.+motif*ouverture);
  diffuseColor.rgb=mix(diffuseColor.rgb,filtre,smoothstep(.102,.235,cadence));
  // Le pli capte la lumière sur deux facettes. Une fois les chants
  // confondus, conserver leur contribution, y compris au ras du flanc.
  float rasant=1.-abs(normalize(vViewPosition*mat3(viewMatrix)).z);
  diffuseColor.rgb*=mix(vec3(1.29,1.26,1.22),vec3(1.84,1.79,1.7),rasant);
`

// Une lame oblique de 9 mm tous les 24 mm recouvre le fond. Mesurer
// l'empreinte du pixel sur le plan de la grille, en retirant la pente de
// la lame pour que le fondu coïncide sur les deux surfaces.
const lames=`
  #include <normal_fragment_maps>
  vec3 pointGrille=vViewPosition*mat3(viewMatrix);
  vec3 rayonGrille=isOrthographic?vec3(0.,0.,1.)*mat3(viewMatrix):pointGrille;
  float coteGrille=rayonGrille.z<0.?-1.:1.;
  float penteGrille=rayonGrille.y*coteGrille/max(abs(rayonGrille.z),.0001);
  vec2 pasGrille=vec2(dFdx(pointGrille.y),dFdy(pointGrille.y))
                -penteGrille*vec2(dFdx(pointGrille.z),dFdy(pointGrille.z));
  float fonduGrille=smoothstep(.024/5.5,.024/3.2,length(pasGrille));
  // La grille supérieure partage le métal des lames, avec un autre pas.
  if(cameraPosition.y-pointGrille.y<2.8) {
    // Réflexion du ciel sur les chants emboutis et le tissu de protection.
    diffuseColor.rgb+=vec3(.0129,.0142,.017);
  }
  if(cameraPosition.y-pointGrille.y<2.8 && fonduGrille>0.) {
    // Moyenne en lumière linéaire du fond (62,5 %) et du métal (37,5 %).
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03463,.03722,.04500),fonduGrille);
    roughnessFactor=mix(roughnessFactor,.60,fonduGrille);
    metalnessFactor=mix(metalnessFactor,.187,fonduGrille);
    vec3 nGrille=normalize(mat3(viewMatrix)*vec3(0.,-.22,coteGrille));
    normal=normalize(mix(normal,nGrille,fonduGrille));
  }
`

// Les 48 plis sur 1,067 m se fondent progressivement quand la focale ne
// permet plus de les distinguer. Même réponse optique au fond et en crête.
// L'échelle est calculée sur le plan de la caisse, hors du pli de la lame.
const lamesBleues=`
  #include <normal_fragment_maps>
  vec3 vueBleue=vViewPosition*mat3(viewMatrix);
  vec3 axeBleu=isOrthographic?vec3(0.,0.,1.)*mat3(viewMatrix):vueBleue;
  vec3 nBleu=vec3(0.,0.,axeBleu.z<0.?-1.:1.);
  float penteBleue=axeBleu.y/max(abs(axeBleu.z),.0001)*nBleu.z;
  vec2 ecartBleu=vec2(dFdx(vueBleue.y),dFdy(vueBleue.y))
                  -penteBleue*vec2(dFdx(vueBleue.z),dFdy(vueBleue.z));
  float moyenBleu=smoothstep(.0037,.00765,length(ecartBleu));
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.0121,.0374,.158),moyenBleu);
  roughnessFactor=mix(roughnessFactor,.483,moyenBleu);
  metalnessFactor=mix(metalnessFactor,.248,moyenBleu);
  normal=normalize(mix(normal,mat3(viewMatrix)*nBleu,moyenBleu));
`

// Appeler une fois par matériau extérieur, après vernir().
export function filtrerGrille(m,spec){
  const fond=m.map?.name==='Filtre des motrices classiques'
  const original=spec.id==='patrick'&&fond
  const argent=spec.id==='argent'&&/^Bleu Atlantique · (persiennes|ailette)$/.test(m.name)
  if(original||argent){
    const initial=m.onBeforeCompile,cle=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cle+(original?'-pse-filtre':'-argent-lames')
    m.onBeforeCompile=function(shader,gl){
      initial.call(this,shader,gl)
      shader.fragmentShader=original?shader.fragmentShader.replace('#include <map_fragment>',persiennes):
        shader.fragmentShader.replace('#include <normal_fragment_maps>',lamesBleues)
    }
    return
  }
  if(spec.id!=='atlantique'&&spec.id!=='reseau')return
  if(!fond&&m.name!=='Métal · 25272D')return
  const initial=m.onBeforeCompile,cle=m.customProgramCacheKey()
  m.customProgramCacheKey=()=>cle+(fond?'-grille-fond':'-grille-lames')
  m.onBeforeCompile=function(shader,gl){
    initial.call(this,shader,gl)
    let code=shader.fragmentShader
    if(fond)code=code.replace('#include <map_fragment>',trame)
    shader.fragmentShader=code.replace('#include <normal_fragment_maps>',lames)
  }
}
