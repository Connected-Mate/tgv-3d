// Les dossiers ont leur origine à l'assise, même lorsqu'ils sont regroupés
// pour le dessin des fauteuils. Ce repère suit le fauteuil qui s'incline.
export function positionDossier(shader,texture){
  shader.uniforms.fibresSalon={value:texture}
  const attribut='varying vec3 pointDossier;\n'
  shader.vertexShader=attribut+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\npointDossier=position;')
  shader.fragmentShader=attribut+'uniform sampler2D fibresSalon;\n'+shader.fragmentShader
}

export const etoffe=`
  // L'orientation des fils varie entre l'endroit et le chant. Les deux
  // fréquences s'éteignent avant la limite de Nyquist en vue éloignée.
  vec3 pT=pointDossier;
  vec2 filT=vec2(pT.z+1.228*pT.x,pT.y-.213*pT.z);
  vec2 armureT=vec2(dot(filT,vec2(105.,231.)),dot(filT,vec2(237.,-126.)));
  vec2 attenuationT=1.-smoothstep(vec2(.115),vec2(.433),fwidth(armureT));
  vec4 echantillonT=texture2D(fibresSalon,filT*1.76+vec2(.033,.016));
  vec4 melangeT=texture2D(fibresSalon,filT.yx*.419+vec2(.253,.464));
  float tissageT=dot(cos(armureT*6.2831853),attenuationT)*.028;
  // Le stratifié et les garnitures fixes partagent le matériau. Leurs
  // coordonnées sont celles de la voiture entière, hors du volume local.
  float gaineT=step(abs(pT.z),.254)*step(abs(pT.y-.424),.435)*step(abs(pT.x-.119),.312);
  float hauteurT=pT.y;
  float dosT=1.-smoothstep(-.044,.009,pT.x+.114*hauteurT);
  float aileT=smoothstep(.103,.222,abs(pT.z));
  float nuqueT=smoothstep(.51,.694,hauteurT);
  float bordT=.55+.043*aileT+.051*dosT;
  float creuxT=1.-smoothstep(.006,.069,abs(hauteurT-bordT));
  float montantT=.682+.297*smoothstep(.097,.679,hauteurT);
  float matiereT=mix(1.,.137,dosT*(1.-nuqueT));
  vec2 contourT=vec2(abs(pT.z)-.176,abs(hauteurT-.343)-.124);
  float ombreT=1.-.118*dosT*(1.-smoothstep(-.005,.046,max(contourT.x,contourT.y)));
  ombreT*=1.-.223*creuxT*(1.-.44*dosT);
  ombreT*=1.-.112*aileT*(1.-.57*nuqueT);
  ombreT*=montantT+.137*axe.y;
  float trameT=dot(echantillonT-.5,vec4(.097,.040,.051,.172))
     +dot(melangeT-.5,vec4(.097,.015,.013,.043))+tissageT;
  // Le velours accroche une bande de lumière froide au sommet. Le
  // redressement de la nappe de tissu produit un reflet rasant et diffus.
  float refletT=1.-clamp(abs(dot(normal,geometryViewDir)),.0,1.);
  refletT=refletT*refletT;
  vec3 couleurT=outgoingLight*ombreT*(1.+matiereT*trameT);
  couleurT+=vec3(.044,.045,.053)*matiereT*(.21+nuqueT)*refletT
    *(.12+.88*serviceRame)*(.83+.61*axe.y)*(1.-.392*creuxT);
  outgoingLight=mix(outgoingLight,couleurT,gaineT);
`
