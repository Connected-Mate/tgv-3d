import * as T from 'three'

// Deuxième réfraction sur le côté opposé de la bouteille du déjeuner et
// du verre à facettes. Les pans réels fournissent la normale d’entrée.
// Le dernier trajet est borné au plateau et à l’image disponible à l’écran.
const dioptre=`
  uniform vec3 piedVerre;
  uniform float niveauVerre;
  vec3 derriereVerre(vec3 pos,vec3 normale,vec3 regard,vec3 simple){
    vec2 axe=pos.xz-piedVerre.xz;
    float hauteur=pos.y-piedVerre.y;
    float rempli=1.-smoothstep(niveauVerre-.0009,niveauVerre+.0005,hauteur);
    if(rempli<=0.||length(axe)<.007)return pos+simple;
    vec3 rayon=refract(-regard,normale,1./1.338);
    float largeur=-2.*dot(axe,rayon.xz)/max(dot(rayon.xz,rayon.xz),.001);
    if(largeur<=0.)return pos+simple;
    float fond=hauteur/max(-rayon.y,.001);
    vec3 sortie=pos+rayon*min(fond,largeur);
    float courbe=1.-smoothstep(.102,.183,largeur);
    if(fond>largeur){
      vec2 bord=sortie.xz-piedVerre.xz;
      vec3 retour=normalize(vec3(-bord.x,0.,-bord.y));
      vec3 suite=refract(rayon,retour,1.338);
      float distanceTable=max(0.,sortie.y-piedVerre.y)/max(-suite.y,.001);
      float portee=min(distanceTable,.38);
      courbe*=smoothstep(.01,.14,length(suite));
      sortie+=suite*portee;
    }
    return mix(pos+simple,sortie,rempli*courbe);
  }
`
export function carafe(o){
  const n=o.material.name
  if(!/Petite bouteille nervurée|Gobelet à pans coupés/.test(n))return
  const g=o.geometry
  if(!g.boundingBox)g.computeBoundingBox()
  const pied=g.boundingBox.getCenter(new T.Vector3())
  pied.y=g.boundingBox.min.y
  const niveau=/Gobelet/.test(n)?.0555:.141
  return shader=>{
    shader.uniforms.piedVerre={value:pied}
    shader.uniforms.niveauVerre={value:niveau}
    const source=T.ShaderChunk.transmission_pars_fragment.replaceAll(
      'vec3 refractedRayExit = position + transmissionRay;',
      'vec3 refractedRayExit = derriereVerre(position,n,v,transmissionRay);'
    ).replaceAll(
      'refractionCoords /= 2.0;',
      `refractionCoords /= 2.0;
        vec2 marge=min(refractionCoords,vec2(1.)-refractionCoords);
        vec4 alternative=projMatrix*viewMatrix*vec4(position+transmissionRay,1.);
        refractionCoords=mix(.5+.5*alternative.xy/alternative.w,refractionCoords,smoothstep(.0,.032,min(marge.x,marge.y)));`
    )
    shader.fragmentShader=shader.fragmentShader.replace('#include <transmission_pars_fragment>',dioptre+source)
  }
}
