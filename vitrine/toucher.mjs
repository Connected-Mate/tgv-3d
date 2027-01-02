// Échelle réelle des grains. Aucune texture ne dépend de la caméra ni du temps.
import * as T from 'three'

let empreinte
export function grain(){
  if(empreinte)return empreinte
  const n=128,taille=n*n,base=new Float32Array(taille),pixels=new Uint8ClampedArray(4*taille)
  let a=10281
  for(let i=0;i<taille;i++){
    a=(Math.imul(a,1664525)+1013904223)>>>0
    base[i]=a/4294967296
  }
  const h=(x,y)=>base[(x&127)+n*(y&127)]
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=4*(i+n*j)
    pixels[k]=127.5*(1.+h(i+1,j)-h(i-1,j))
    pixels[k+1]=127.5*(1.+h(i,j+1)-h(i,j-1))
    pixels[k+2]=255*h(i,j)
    pixels[k+3]=255
  }
  const t=new T.DataTexture(new Uint8Array(pixels.buffer),n,n)
  t.name='Échantillon de surface'
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter
  t.generateMipmaps=true
  t.anisotropy=4
  t.needsUpdate=true
  return empreinte=t
}
function profil(m){
  if(m.transparent||m.emissiveMap||m.emissive.getHex()!==0)return
  const n=m.name
  // Nombre de répétitions par mètre, pente, contraste de la fibre, reflet rasant.
  if(/^(?:Tissu (?:Bas|Haut|Tete)|Bordure Tete)/.test(n))return [6.8,.083,.162,.178]
  if(/^(?:T[12]b?$|O[12]b?$|Assise|Dossier |Têtière (?:Tallon|INOUI)|Tissu à pois|Dos tissé|Poche textile|Manchette|Passepoil|Lin écru|Cordon|Chiné|Filet à revues)/i.test(n))
    return m.normalMap?[8.5,.077,.135,.185]:[7.93,.285,.282,.183]
  if(/cuir|gainée|galette|sangle|veau|garniture poche|peau retournée|bistro strapontin/i.test(n))
    return [10.33,.174,.098,.058]
  if(/coque|cache store|résine|pied moulé|façade d’accoudoir|habillage|appui-bras|graphite satiné|structure tallon|gomme|accoudoir|tapis tablette/i.test(n))
    return [14.2,.072,.054,.012]
  if(/^(?:Aluminium|Bandeau|Pied Alu|Inox brossé|Acier|Joue Table|All[eè]ge)/.test(n))
    return [18.12,.049,.048,.009]
}

export function toucher(m){
  const mesure=profil(m)
  if(!mesure)return
  const hook=m.onBeforeCompile,key=m.customProgramCacheKey()
  const echelle={value:new T.Vector4(...mesure)}
  m.customProgramCacheKey=()=>key+'-toucher'
  m.onBeforeCompile=function(shader,gl){
    hook.call(this,shader,gl)
    shader.uniforms.uTrame={value:grain()}
    shader.uniforms.uEchelle=echelle
    shader.vertexShader='varying vec3 vTrame;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvTrame=position;')
    shader.fragmentShader='varying vec3 vTrame;\nuniform sampler2D uTrame;\nuniform vec4 uEchelle;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 fil=(vTrame.zy+vec2(.63,-.805)*vTrame.x)*uEchelle.x;
        vec3 trame=texture2D(uTrame,fil).rgb-.5;
        float presence=1.-smoothstep(.95,5.5,128.*length(fwidth(fil)));
        trame*=presence;
        diffuseColor.rgb*=1.+trame.b*uEchelle.z;
        roughnessFactor=clamp(roughnessFactor+trame.b*.119,.07,1.);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 ax=cross(-dFdy(vViewPosition),normal),ay=cross(normal,-dFdx(vViewPosition));
        vec3 tu=ax*dFdx(fil.x)+ay*dFdy(fil.x);
        vec3 tv=ax*dFdx(fil.y)+ay*dFdy(fil.y);
        float rapport=inversesqrt(max(1.e-19,max(dot(tu,tu),dot(tv,tv))));
        normal=normalize(normal-(tu*trame.x+tv*trame.y)*rapport*uEchelle.y);
      `)
      .replace('#include <opaque_fragment>',`
        float incidence=clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.);
        float duvet=uEchelle.w*pow(incidence,2.52);
        vec3 teinte=sqrt(max(outgoingLight,vec3(.0)));
        outgoingLight+=duvet*(.68*teinte+.217*vec3(1.,.959,.954));
        #include <opaque_fragment>
      `)
  }
}
