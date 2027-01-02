// Les huit lames sous le fronton du kiosque font 14 × 6 mm au pas de
// 33 mm. À incidence rasante, plusieurs biseaux se projettent dans un
// pixel. Mesurer la phase sur leur plan inférieur à 1,680 m du sol.
const filtre=`
  #ifdef TONE_MAPPING
  {
    vec3 vue=vViewPosition*mat3(viewMatrix);
    float h=1.68-cameraPosition.y;
    vec2 p=cameraPosition.xz-vue.xz*(h/max(.0001,-vue.y));
    float phase=(-p.y-.901)/.033;
    float cycles=length(vec2(dFdx(phase),dFdy(phase)));
    vec3 ecart=abs(lieuBar-vec3(4.9,1.683,-1.0165));
    if(all(lessThan(ecart,vec3(.531,.0031,.123)))){
      float pente=-vue.y/max(.001,vue.z);
      float poids=smoothstep(.18,.37,cycles)*(1.-smoothstep(.495,.531,abs(p.x-4.9)));
      poids*=smoothstep(-.75,-.37,phase)*(1.-smoothstep(7.,7.3,phase));
      poids*=smoothstep(.01,.045,pente)*(1.-smoothstep(.185,.245,pente));
      if(poids>0.){
        // Moyenne et deux premiers harmoniques du profil sRGB estimés
        // par suréchantillonnage sous plusieurs angles. La ligne de
        // lumière sous le meuble éclaire davantage les lames du fond.
        float incidence=vue.x/max(.001,vue.z);
        float biais=smoothstep(.7,1.1,incidence)-smoothstep(.38,1.28,-incidence);
        float rasant=1.-smoothstep(.055,.115,pente);
        vec3 teinte=vec3(123.,103.,78.)+mix(16.,7.,rasant)*biais+vec3(17.,12.,12.)*rasant;
        teinte+=17.*smoothstep(4.,5.5,phase);
        // Intégrer le profil sur un pixel. sinc(2x) = sinc(x) cos(x).
        float pas=PI*cycles;
        float ouverture=sin(pas)/pas*(1.-smoothstep(.60,1.,cycles));
        float angle=2.*PI*fract(phase);
        float signal=(58.+9.*biais)*cos(angle)+(395.*pente-69.+22.*abs(biais))*sin(angle);
        float second=12.*cos(2.*angle)+(62.-420.*pente)*sin(2.*angle);
        signal+=second*cos(pas)*(1.-smoothstep(.32,.50,cycles));
        vec3 motif=(teinte+vec3(.94,1.,.98)*ouverture*signal)/255.;
        gl_FragColor.rgb=mix(gl_FragColor.rgb,motif,poids);
      }
    }
  }
  #endif
  #include <dithering_fragment>
`

// Après l'éclairage du bar, uniquement sur l'aluminium du Sud-Est.
export function reglette(m){
  if(m.name!=='Chant · aluminium anodisé')return
  const avant=m.onBeforeCompile,cle=m.customProgramCacheKey()
  m.onBeforeCompile=function(shader,gl){
    avant.call(this,shader,gl)
    shader.fragmentShader=shader.fragmentShader.replace('#include <dithering_fragment>',filtre)
  }
  m.customProgramCacheKey=()=>cle+'-reglette'
}
