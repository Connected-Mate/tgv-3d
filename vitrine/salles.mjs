// Éclairage de proximité calculé sur les surfaces réelles de chaque salle.
// Une sonde de visibilité tous les 4 cm, quelle que soit la distance à l'œil.
// Les sondes restent fixes par rapport à la caisse en mouvement.
import * as T from 'three'


const cache=new Map()
const loader=new T.TextureLoader()
function commander(nom,atlas,notifier){
  const key='sondes/'+nom+'.webp'
  let donnee=cache.get(key)
  if(!donnee){
    const abonnes=new Set()
    const texture=loader.load(new URL(key,import.meta.url).href,()=>{
      if(donnee.detruit)return texture.dispose()
      donnee.uniform.value=texture
      donnee.actif.value=1
      for(const alerter of abonnes)alerter()
    },undefined,()=>{
      if(cache.get(key)===donnee)cache.delete(key)
      texture.dispose()
    })
    texture.name=nom
    texture.flipY=false
    if(atlas){
      texture.generateMipmaps=false
      texture.minFilter=T.LinearFilter
    }else{
      texture.wrapS=texture.wrapT=T.RepeatWrapping
      texture.anisotropy=6
    }
    donnee={abonnes,texture,uniform:{value:null},actif:{value:0}}
  }
  cache.delete(key)
  cache.set(key,donnee)
  donnee.abonnes.add(notifier)
  return donnee
}
function oublier(liste,notifier){
  for(const plan of liste)plan?.abonnes.delete(notifier)
  // Les textures en cours d'emploi n'entrent jamais dans la liste d'éviction.
  let reserves=0
  for(const [nom,e] of [...cache].reverse()){
    if(e.abonnes.size||!nom.includes('-ambiant-')||reserves++<1)continue
    e.detruit=true
    e.texture.dispose()
    cache.delete(nom)
  }
}

const commun=`
  varying vec3 vSalle3d;
  uniform sampler2D champSalle;
  uniform vec3 origineSalle;
  uniform vec2 rampesSalle;
  uniform float sondePrete;
  uniform float pupitreSalle;
  uniform float soirSalon;
  vec3 lireCoupeSalle(vec2 pt,float z) {
    vec2 debut=vec2(mod(z,8.)*448.,floor(z/8.)*64.);
    return texture2D(champSalle,(debut+pt)/vec2(3584.,640.)).rgb;
  }
  vec3 visibiliteSalle(vec3 pos) {
    vec3 pixel=clamp((pos+vec3(8.96,.08,1.6))*25.,vec3(.5),vec3(447.5,63.5,79.5));
    float z=pixel.z-.5;
    return mix(lireCoupeSalle(pixel.xy,floor(z)),lireCoupeSalle(pixel.xy,ceil(z)),fract(z));
  }
  float rubanSalle(vec2 v,vec2 n){
    float r=dot(v,v)+.035;
    return max(0.,dot(v,n))*(.36+.64*max(0.,v.x)*inversesqrt(r))/(sqrt(r)*(1.+2.45*r));
  }
`
const relief=`
  uniform sampler2D grainSalle;
  uniform float grainPret;
  vec3 microSalle(vec3 n,vec3 p,float h){
    vec3 tx=dFdx(p),ty=dFdy(p);
    vec3 x=cross(ty,n),y=cross(n,tx);
    float det=dot(tx,x);
    return normalize(n-sign(det)*(dFdx(h)*x+dFdy(h)*y)/max(1.e-7,abs(det)));
  }
`
// Les trois rayons sont pris dans l'air, en suivant la normale, à l'écart de
// la surface opaque. Les rebonds réchauffent les dessous sans griser les blancs.
const indirect=`
  vec3 locSalle=vSalle3d-origineSalle;
  vec3 nSalle=inverseTransformDirection(normal,viewMatrix);
  vec3 procheSalle=visibiliteSalle(locSalle+nSalle*.047);
  vec3 largeSalle=visibiliteSalle(locSalle+nSalle*.124);
  float occlSalle=mix(procheSalle.r,largeSalle.r,mix(.274,.136,pupitreSalle));
  float jourSalle=.265*procheSalle.g+.735*largeSalle.g;
  float hautSalle=mix(procheSalle.b,largeSalle.b,.65);
  float ombreSalle=mix(.236+pupitreSalle*.276,1.105+pupitreSalle*.04,smoothstep(.259,.868,occlSalle));
  float lampeSalle=rubanSalle(rampesSalle-locSalle.yz,nSalle.yz)
    +rubanSalle(rampesSalle*vec2(1.,-1.)-locSalle.yz,nSalle.yz);
  float apertureSalle=smoothstep(.023,.757,jourSalle);
  vec3 baieSalle=mix(vec3(.808,.772,.746),vec3(1.194,1.211,1.237),apertureSalle);
  float cacheSalle=mix(.82,1.,smoothstep(.2,.8,hautSalle));
  float tombantSalle=smoothstep(.02,.731,nSalle.y);
  vec3 refletSalle=vec3(1.,.844,.666)*(.015+.102*lampeSalle+.04*tombantSalle);
  vec3 diffusSalle=outgoingLight*mix(baieSalle,vec3(.846,.777,.713),soirSalon)*cacheSalle;
  diffusSalle+=diffuseColor.rgb*refletSalle*mix(.96+soirSalon*3.47,.76+soirSalon*1.76,pupitreSalle);
  diffusSalle+=diffuseColor.rgb*vec3(.096,.132,.178)*apertureSalle*mix(1.,.21,soirSalon);
  if(pupitreSalle>.5){
    // Le plafonnier latéral éclaire le dossier et les bras du pupitre.
    vec3 bras=vec3(-.442,rampesSalle.x,sign(locSalle.z)*rampesSalle.y)-locSalle;
    float g=dot(bras,bras)+.17;
    float local=max(dot(nSalle,bras*inversesqrt(g)),0.)/(1.+g*1.14);
    float plateau=pow(max(.0,dot(nSalle,normalize(vec3(.86,.06,-.14)))),2.);
    float instruments=exp(-2.87*dot(locSalle.xy-vec2(.036,.911),locSalle.xy-vec2(.036,.911)));
    float halo=exp(-.937*locSalle.x*locSalle.x-6.82*abs(bras.y)-4.21*abs(bras.z));
    diffusSalle+=diffuseColor.rgb*(vec3(.895,.727,.546)*(.108+.635*local+.618*halo)
      +vec3(.111,.292,.42)*plateau*instruments*.772)*(.31+soirSalon);
  }
  outgoingLight=mix(outgoingLight,diffusSalle*ombreSalle,sondePrete);
`

function vitrage(m,nuits){
  m.onBeforeCompile=shader=>{
    shader.uniforms.soirSalon=nuits
    shader.fragmentShader='uniform float soirSalon;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        vec3 r=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float bord=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.28);
        float bande=smoothstep(.02,.062,abs(r.y-.231+r.x*.184));
        float bande2=smoothstep(.009,.028,abs(r.y-.319+r.x*.203));
        float l=(1.-bande)*.178+(1.-bande2)*.131;
        diffuseColor.a=mix(.056,.136,soirSalon)+.148*bord+l*.21;
        outgoingLight=vec3(.373,.48,.512)*.406+vec3(1.,.847,.68)*l*(1.15+1.93*soirSalon);
        #include <opaque_fragment>
      `)
  }
  m.customProgramCacheKey=()=> 'vitre-avec-rampes'
}

export function eclairageSalle(root,spec,espace,e,reveil){
  if(espace.startsWith('fauteuil')||espace==='poste'&&spec.id==='m')return ()=>{}
  const mode=espace.split('-')[0]
  const modern=spec.id==='m',single=spec.decks===1,bar=mode==='bar'
  const poste=mode==='poste'
  const id=espace
  const sonde=commander(spec.id+'-ambiant-'+id,true,reveil)
  if(!sonde)return ()=>{}
  const plans=[sonde],textures={},sources=new Map(),restaurer=[]
  const bandes=poste?[single?1.777:1.872,.831]:bar?[single?1.89:1.689,.91]:modern?[1.735,1.056]:single?[1.518,1.149]:spec.id==='duplex'?[1.496,1.077]:[1.566,.929]
  const lum={value:new T.Vector2(...bandes)}
  // La casquette du poste reçoit un retour du plafonnier. Garder les
  // dispositifs rétroéclairés à leur propre luminance dans les deux cas.
  function filtre(source){
    if(!source?.isMeshStandardMaterial||source.colorWrite===false)return source
    if(sources.has(source))return sources.get(source)
    if(source.transparent){
      if(!/vitrage · voyageurs intérieur|baie voyageur|vitre.*salle/i.test(source.name))return source
      const m=source.clone()
      vitrage(m,e)
      sources.set(source,m)
      return m
    }
    if(source.emissiveIntensity>0&&source.emissive.getHex()!==0)return source
    const bois=source.userData.bois||/bois|placage|chêne/i.test(source.name)
    const sol=source.userData.textile&&!source.map&&source.roughness>.897||/moquette/i.test(source.name)
    const nom=bois?'placage':sol?'moquette':''
    if(nom&&!Object.hasOwn(textures,nom)){
      textures[nom]=commander(nom,false,reveil)
      plans.push(textures[nom])
    }
    const grain=textures[nom]
    const m=source.clone(),key=source.customProgramCacheKey(),hook=source.onBeforeCompile
    sources.set(source,m)
    m.customProgramCacheKey=()=>key+'-indirect-'+(grain?nom:'uni')+(poste?'-poste':'')
    m.onBeforeCompile=function(shader,gl){
      hook.call(this,shader,gl)
      Object.assign(shader.uniforms,{
        pupitreSalle:{value:Number(poste)},soirSalon:e,origineSalle:{value:root.position},rampesSalle:lum,
        champSalle:sonde.uniform,sondePrete:sonde.actif
      })
      shader.vertexShader='varying vec3 vSalle3d;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        vec4 ptSalle=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          ptSalle=instanceMatrix*ptSalle;
        #endif
        vSalle3d=(modelMatrix*ptSalle).xyz;
        #include <project_vertex>
      `)
      shader.fragmentShader=commun+shader.fragmentShader
        .replace('#include <opaque_fragment>',indirect+'\n#include <opaque_fragment>')
      if(grain){
        shader.uniforms.grainSalle=grain.uniform
        shader.uniforms.grainPret=grain.actif
        shader.fragmentShader=relief+shader.fragmentShader
          .replace('#include <roughnessmap_fragment>',`
            #include <roughnessmap_fragment>
            vec3 boisLocal=vSalle3d-origineSalle;
            vec2 uvGrain=${bois?'vec2(boisLocal.x+.121*boisLocal.y,boisLocal.z+boisLocal.y)*vec2(.8621,1.7241)':'boisLocal.xz*1.35135'};
            vec3 reponse=texture2D(grainSalle,uvGrain).rgb-vec3(.502);
            diffuseColor.rgb*=1.+grainPret*reponse.r*${bois?'2.71':'2.19'};
            roughnessFactor=clamp(roughnessFactor+reponse.b*grainPret*.814,.027,1.);
          `)
          .replace('#include <normal_fragment_maps>',`
            #include <normal_fragment_maps>
            normal=microSalle(normal,-vViewPosition,reponse.g*grainPret*${bois?'.00132':'.00186'});
          `)
      }
    }
    return m
  }
  root.traverse(o=>{
    if(!o.isMesh)return
    const src=o.material
    const mat=Array.isArray(src)?src.map(filtre):filtre(src)
    if(src!==mat){restaurer.push([o,src]);o.material=mat}
  })
  return ()=>{
    for(const [o,original] of restaurer)o.material=original
    for(const m of sources.values())m.dispose()
    oublier(plans,reveil)
  }
}
