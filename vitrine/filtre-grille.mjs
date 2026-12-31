// La texture contient 64 motifs verticaux de huit texels. Le niveau 3
// intègre exactement une période, sans remplacer la texture en gros plan.
const trame=`
  #include <map_fragment>
  float cyclesGrille=64.*length(vec2(dFdx(vMapUv.x),dFdy(vMapUv.x)));
  vec3 moyenneGrille=diffuse*textureLod(map,vMapUv,3.).rgb;
  diffuseColor.rgb=mix(diffuseColor.rgb,moyenneGrille,smoothstep(.19,.34,cyclesGrille));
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

// Appeler une fois par matériau extérieur, après vernir().
export function filtrerGrille(m,spec){
  if(spec.id!=='atlantique'&&spec.id!=='reseau')return
  const fond=m.map?.name==='Filtre des motrices classiques'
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
