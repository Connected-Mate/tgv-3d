import * as T from 'three'

// La passe de tirage fournit uScene (HDR linéaire), uPixels et vUv.
// uFanaux contient les centres UV, un rayon rapporté à la hauteur du
// cadre et le flux signé (blanc positif, rouge négatif).
export const glsl = `
uniform vec4 uFanaux[3];
uniform vec3 uBlancFanal;
#ifdef STUDIO_PERSPECTIVE
  uniform vec4 uFanauxVoisins[6];
  uniform vec3 uBlancVoisin;
#endif

float mesureFanal(vec2 uv, bool rouge) {
  if (any(greaterThan(abs(uv - .5), vec2(.5)))) return 0.;
  vec3 c = textureLod(uScene, uv, 0.).rgb;
  float signal = rouge ? c.r - max(c.g,c.b) : min(c.r,c.g);
  return rouge ? smoothstep(.29,.92,signal) : smoothstep(.54,1.72,signal);
}

vec3 diffusionFanal(vec4 f,vec3 blanc) {
  if (f.w == 0.) return vec3(0.);
  float rayon = f.z * uPixels.y;
  vec2 p = (vUv-f.xy) * uPixels / rayon;
  float r2 = dot(p,p);
  if (r2 > 18.) return vec3(0.);

  // Mesurer la lumière qui arrive réellement à l'objectif après les
  // masques, la verrine et les reflets. Une platine annulaire peut être
  // noire au centre. Répartir les sondes sur sa couronne et son foyer.
  bool rouge = f.w < 0.;
  vec2 d = rayon / uPixels;
  vec2 a = d * vec2(.37,.13), b = d * vec2(-.13,.37);
  vec2 c = d * vec2(.31,.53), e = d * vec2(-.53,.31);
  float reception = .24 * mesureFanal(f.xy,rouge)
    + .115 * (mesureFanal(f.xy+a,rouge) + mesureFanal(f.xy-a,rouge)
            + mesureFanal(f.xy+b,rouge) + mesureFanal(f.xy-b,rouge))
    + .075 * (mesureFanal(f.xy+c,rouge) + mesureFanal(f.xy-c,rouge)
            + mesureFanal(f.xy+e,rouge) + mesureFanal(f.xy-e,rouge));

  // Diffusion courte du foyer et traîne plus douce dans le verre.
  float voile = .34*exp(-2.2*r2) + .093*exp(-.67*r2) + .024*exp(-.26*r2);
  vec3 teinte = rouge ? vec3(1.,.017,.031) : blanc;
  return teinte * voile * abs(f.w) * smoothstep(.035,.67,reception);
}

vec3 diffusionFanaux() {
  vec3 lueur=vec3(0.);
  for(int i=0;i<3;i++)lueur+=diffusionFanal(uFanaux[i],uBlancFanal);
  #ifdef STUDIO_PERSPECTIVE
    for(int i=0;i<6;i++)lueur+=diffusionFanal(uFanauxVoisins[i],uBlancVoisin);
  #endif
  return lueur;
}
`

// Pic d'émission linéaire de nuit. Les paraboles, les prismes et le
// support de la platine restent nettement moins lumineux que les diodes.
const niveaux = {
  'Lentilles blanches': 12,
  'Lentilles rouges': 4.3,
  'Optique · parabole du phare': 5.6,
  'Éclairage · 710617': 1.15,
  'Optique · retour du feu rouge': .36,
  'Optique réflecteur': 2.45,
  'Optique fresnel': 5.1,
  'Optique diodes': 14
}
const niveauxRouges = {
  'Optique réflecteur': .76,
  'Optique fresnel': 1.63,
  'Optique diodes': 3.65
}

// Le GLB encode les stries de la parabole et le profil de chaque calotte
// dans COLOR_0. Le matériau standard seul émettrait un aplat uniforme.
function moduler(shader) {
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    totalEmissiveRadiance *= .06 + .94 * sqrt(max(0., diffuseColor.r));
  `)
}

// La voie persiste entre deux rames. Chaque fiche garde ses deux phares
// bas en mètres, indépendamment de leur visibilité dans l’objectif.
const faisceaux=new WeakMap()
const eteints=Array.from({length:3},()=>new T.Vector3())
export const pharesDeVoie=spec=>faisceaux.get(spec)??eteints

export function fanaux(racine,spec) {
  const positions=Array.from({length:3},()=>new T.Vector4(0,0,1,0))
  const horizon=spec.id==='m'
  const blanc=horizon?new T.Vector3(.91,.957,1):new T.Vector3(1,.838,.634)
  const sources=[], foyers=[]
  racine.updateWorldMatrix(true,true)
  const inverse=new T.Matrix4().copy(racine.matrixWorld).invert()
  const p=new T.Vector3()
  racine.traverse(o=>{
    const m=o.material
    // Les deux couleurs sont présentes à chaque extrémité des rames 1N.
    // Seule l'optique active possède une composante émissive dans le GLB.
    if(!o.isMesh || !m?.emissive?.r || !Object.hasOwn(niveaux,m.name))return
    const rouge=m.emissive.g<.08
    const pic=(rouge?niveauxRouges[m.name]:null)??niveaux[m.name]
    const lampe=m.clone()
    if(lampe.vertexColors)lampe.onBeforeCompile=moduler
    sources.push({o,m,lampe,pic})
    o.material=lampe
    if(!/^(Lentilles |Optique diodes)/.test(m.name))return

    const repere=new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld)
    const {position,color}=o.geometry.attributes
    const boites=[new T.Box3(),new T.Box3(),new T.Box3()]
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(repere)
      const haut=p.y>3
      // Sur M la veilleuse excentrée décalerait le centre optique du
      // projecteur. Le sommet de la lentille est son seul point au pic.
      if(horizon&&!haut&&color.getX(i)<.95)continue
      boites[haut?2:Number(p.z>0)].expandByPoint(p)
    }
    boites.forEach((b,i)=>{
      if(b.isEmpty())return
      const centre=b.getCenter(new T.Vector3())
      // Sur la rangée de quatre diodes du fanal supérieur du M, le
      // milieu tombe dans le joint. Viser la diode centrale côté gauche.
      if(horizon&&i===2)centre.z+=.032
      const axe=horizon&&i!==2
        ?new T.Vector3(rouge ? .388 : -.388,.899,.202*Math.sign(centre.z))
        :new T.Vector3(rouge?1:-1,0,0)
      foyers.push({centre,axe,rouge,i})
    })
  })

  const phares=[null,null,blanc]
  for(const {rouge,i,centre} of foyers)if(!rouge&&i<2)phares[i]=centre
  function couper(){
    if(faisceaux.get(spec)===phares)faisceaux.delete(spec)
  }
  let actif=false,transmission=1
  const effacer=()=>positions.forEach(f=>f.set(0,0,1,0))
  function regler(nuit,feux=true) {
    // Les feux de position restent allumés sous les éclairages du plateau.
    // Le diaphragme fermé de jour réduit la diffusion autour du foyer.
    if(nuit&&feux&&phares[0]&&phares[1])faisceaux.set(spec,phares)
    else couper()
    actif=feux
    transmission=nuit?1:.435
    effacer()
    for(const {m,lampe,pic} of sources){
      const phare=/^Lentilles |^Optique diodes/.test(m.name)
      const diurne=phare?(m.emissive.g<.08?.69:horizon?.34:.53):.36
      lampe.emissiveIntensity=feux?(nuit?pic:Math.max(m.emissiveIntensity,pic*diurne)):0
    }
  }

  const vue=new T.Vector3(),vp=new T.Matrix4()
  const lisse=T.MathUtils.smoothstep
  function actualiser(camera) {
    effacer()
    if(!actif||camera.isOrthographicCamera)return
    camera.updateWorldMatrix(true,false)
    racine.updateWorldMatrix(true,false)
    inverse.copy(racine.matrixWorld).invert()
    vue.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse)
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(racine.matrixWorld)
    for(const {centre,axe,rouge,i} of foyers){
      p.subVectors(vue,centre).normalize()
      const incidence=lisse(p.x*(rouge?1:-1),.065,.81)*lisse(p.dot(axe),.025,.39)
      if(!incidence)continue
      const f=positions[i].set(centre.x,centre.y,centre.z,1).applyMatrix4(vp)
      if(f.w<=0||Math.max(Math.abs(f.x),Math.abs(f.y),Math.abs(f.z))>=f.w){
        f.set(0,0,1,0)
        continue
      }
      const bord=1-Math.max(Math.abs(f.x),Math.abs(f.y))/f.w
      // Le fanal unique des 1N mesure 63 mm de diamètre. Ses sondes
      // doivent rester sur les stries éclairées autour du culot.
      const rayon=i===2 ? (horizon ? .074 : .037) : .078
      const angle=rayon*.5*camera.projectionMatrix.elements[5]/f.w
      // En macro, laisser progressivement place au détail des diodes.
      const flux=(i===2 ? .53 : rouge ? -1.28 : 1.04)*transmission*incidence*
        lisse(bord,0,.026)*lisse(angle,.00045,.0022)*(1-lisse(angle,.048,.19))
      f.set(.5+.5*f.x/f.w,.5+.5*f.y/f.w,Math.hypot(.0032,angle),flux)
    }
  }

  function liberer() {
    couper()
    actif=false
    effacer()
    for(const {o,m,lampe} of sources){
      o.material=m
      lampe.dispose()
    }
    sources.length=foyers.length=0
  }
  return {regler,actualiser,liberer,positions,blanc,glsl}
}
