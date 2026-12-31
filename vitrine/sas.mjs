// Les hublots d'une même forme partagent un verre. Leur repère est celui
// du vantail, y compris pour les portes inversées et les baies décentrées.
export function distinguerHublots(racine){
  const variantes=new Map(),origines=new Map()
  racine.traverse(o=>{
    if(!/^Porte_R\d{2}_[GD]$/.test(o.name))return
    o.traverse(piece=>{
      const mat=piece.material
      if(!mat?.isMeshStandardMaterial||!['Baie Inoui','Vitrage · baie voyageurs'].includes(mat.name))return
      const geo=piece.geometry
      if(!geo.boundingBox)geo.computeBoundingBox()
      const {min,max}=geo.boundingBox
      const cadre=[min.x+max.x,min.y+max.y,max.x-min.x,max.y-min.y].map(n=>n*.5)
      const cle=mat.id+'|'+cadre.map(n=>n.toFixed(4)).join('|')
      if(!variantes.has(cle)){
        const copie=mat.clone()
        copie.userData.hublot=cadre
        variantes.set(cle,copie)
      }
      origines.set(piece,mat)
      piece.material=variantes.get(cle)
    })
  })
  return ()=>{
    for(const [piece,m] of origines)piece.material=m
    for(const m of variantes.values())m.dispose()
    variantes.clear();origines.clear()
  }
}

export function eclairageAcces(spec){
  const m=spec.id==='m',simple=spec.decks===1
  // Cotes prises sur les diffuseurs et parements de forge/vestibule.py.
  const largeur=m?'.672':simple?'.5895':'.5645'
  const niveau=m?'2.827':simple?'2.744':'2.7345'
  const position=m?'.5':'.42'
  const ruban=m?'.064':'.045'
  const profondeur=m?'1.368':simple?'1.345':'1.325'
  const main=m?'vec3(.212,.182,.239)':spec.id==='duplex'?'vec3(.989,.624,.153)':
    spec.id==='reseau'?'vec3(.823,.741,.592)':'vec3(.76,.783,.812)'
  const hublot=`
    // Reflet des rampes du sas sur la face interne, dans le sens de la
    // largeur de la rame. Travailler en coordonnées projetées protège
    // les directions presque parallèles au verre des divisions instables.
    float plafondSas=${niveau}-pBaie.y;
    float lumineuxSas=${largeur}*${position};
    float uSas=abs(pointAcces.x*rBaie.y+plafondSas*rBaie.x)-lumineuxSas*rBaie.y;
    float largeurSas=max(.007,abs(rBaie.y)*${ruban}+.004);
    float filtreSas=max(.008,.68*fwidth(uSas));
    float liseronSas=1.-smoothstep(largeurSas-filtreSas,largeurSas+filtreSas,abs(uSas));
    float porteeSas=abs(pBaie.z*rBaie.y+plafondSas*rBaie.z);
    float plafonnierSas=smoothstep(.03,.16,rBaie.y)*(1.-smoothstep(1.11*rBaie.y,1.30*rBaie.y+.02,porteeSas));
    float bandeSas=plafonnierSas*(liseronSas+.227*exp(-48.*uSas*uSas));
    // L'éclat et la teinte de l'inox varient avec l'angle réel du regard.
    vec3 refletSas=serviceRame*vec3(1.,.823,.647)*(.29*bandeSas+.08*plafonnierSas);
    float fenetreSas=smoothstep(-.156,.128,rBaie.y+.26*(pBaie.y-1.91));
    // Sur la face intérieure du hublot, reflet du profil en inox côté quai
    // et de la barre d'appui située 225 mm en retrait du nez du seuil.
    float cosSas=abs(rBaie.z);
    float traverseSas=abs(pBaie.z)+${profondeur};
    vec2 axeSas=vec2(pointAcces.x,pointAcces.y)*cosSas;
    vec2 cadreSas=axeSas+(traverseSas-.087)*rBaie.xy;
    vec2 mainSas=axeSas+(traverseSas-.225)*rBaie.xy;
    float riveSas=abs(cadreSas.x)-(${largeur}-.037)*cosSas;
    float seuilSas=abs(mainSas.x)-(${largeur}-.063)*cosSas;
    float etendueSas=smoothstep(.372*cosSas,.487*cosSas+.001,mainSas.y)*
      (1.-smoothstep(1.379*cosSas,1.53*cosSas+.001,mainSas.y))*smoothstep(.62,.85,cosSas);
    float tigeSas=etendueSas*(1.-smoothstep(.007,.036,abs(seuilSas)));
    float eclatSas=etendueSas*exp(-3100.*pow(abs(seuilSas+.007),2.));
    float chanfreinSas=(1.-smoothstep(.018,.077,abs(riveSas)))*smoothstep(.51,.89,cosSas);
    vec3 pigmentSas=vec3(.012,.026,.037)+vec3(.014,.028,.043)*fenetreSas;
    pigmentSas*=mix(1.,.37,nuitVerre);
    vec3 inoxSas=mix(vec3(.132,.137,.121),vec3(.364,.289,.207),serviceRame);
    pigmentSas+=inoxSas*(.43+.32*serviceRame)*chanfreinSas;
    pigmentSas+=${main}*(.039+.071*serviceRame)*tigeSas+inoxSas*.195*eclatSas;
    // Une fraction de la lumière extérieure traverse les deux lames
    // parallèles. La direction émergente est celle du rayon incident.
    vec3 exterieurSas=vec3(0.);
    #ifdef ENVMAP_TYPE_CUBE_UV
      vec3 regardSas=-inverseTransformDirection(geometryViewDir,viewMatrix);
      vec3 environnementSas=textureCubeUV(envMap,envMapRotation*regardSas,.108).rgb;
      exterieurSas=environnementSas/(1.+.61*max3(environnementSas));
      // Panneaux diffuseurs du mur à douze mètres. Deux passages dans
      // le feuilletage laissent un second trait plus faible sur le montant.
      float murSas=12.-abs(pBaie.z);
      float incidenceSas=abs(regardSas.z);
      vec2 panneauSas=vec2(pBaie.x,pBaie.y)*incidenceSas+murSas*regardSas.xy;
      float horizonSas=panneauSas.y-1.785*incidenceSas;
      float elevationSas=smoothstep(-.125,.177,horizonSas);
      float netteSas=exp(-60.*horizonSas*horizonSas);
      float montantSas=abs(mod(panneauSas.x+1.53*incidenceSas,max(.001,3.06*incidenceSas))-1.53*incidenceSas);
      // Les traverses en aluminium et les montants se voient à travers la
      // baie en face. Adoucir sur la largeur d'un pixel quand on s'éloigne.
      float dhSas=max(.018,.73*fwidth(horizonSas));
      float dvSas=max(.024,.68*fwidth(montantSas));
      float traverseClaire=1.-smoothstep(.007,.019+dhSas,abs(horizonSas-.037));
      float gorgeSas=1.-smoothstep(.021,.055+dhSas,abs(horizonSas+.018));
      float vitrailSas=smoothstep(.055,.108+dvSas,montantSas);
      float jointSas=1.-smoothstep(.004,.023+dvSas,abs(montantSas-.093));
      float azurSas=elevationSas*(.19+.81*vitrailSas)+.19*netteSas;
      vec3 lumiereSas=vec3(.056,.067,.085)*azurSas+vec3(.062,.065,.067)*jointSas*elevationSas;
      lumiereSas+=vec3(.059,.060,.061)*traverseClaire*(.52+.48*vitrailSas);
      lumiereSas*=1.-.62*gorgeSas;
      exterieurSas=(exterieurSas*vec3(.116,.153,.177)+lumiereSas*smoothstep(.43,.88,incidenceSas))*
        (1.-fresnelBaie)*mix(1.,.36,nuitVerre);
    #endif
    float fondSas=mix(.94,.825,nuitVerre)+mix(.052,.15,nuitVerre)*fresnelBaie;
    diffuseColor.a=mix(diffuseColor.a,fondSas,derriere);
    outgoingLight+=derriere*(pigmentSas+refletSas+.25*miroir+exterieurSas);

    // Reprendre le profil mesuré de chaque glace. Les quelques millimètres
    // sous le joint retiennent la poussière et interceptent la lumière.
    vec2 localSas=pointAcces.xy-cadreGlace.xy;
    float rayonSas=${m?'.0061':simple?'.111':'.104'};
    vec2 bordSas=abs(localSas)-cadreGlace.zw+rayonSas;
    float distanceSas=rayonSas-min(max(bordSas.x,bordSas.y),0.)-length(max(bordSas,vec2(0.)));
    float echelleSas=max(.00065,fwidth(distanceSas));
    vec4 filmSas=texture2D(gravureGlace,pointAcces.xy*vec2(.913,.738)+.213);
    vec4 voileSas=texture2D(gravureGlace,pointAcces.xy*vec2(1.913,1.29));
    float deposSas=.76*(filmSas.r-.5)+.185*(voileSas.g-.5)+.112*(voileSas.a-.5);
    float bordureSas=exp(-max(0.,distanceSas-.016)/.009);
    float filetSas=1.-smoothstep(.00045,.00127+.88*echelleSas,abs(distanceSas-.0157));
    float grainSas=clamp(.441+deposSas,0.,1.);
    float visSas=(1.-smoothstep(.002,.021,echelleSas));
    float traversSas=clamp(.56-.36*nuitVerre+.28*serviceRame,0.,1.);
    outgoingLight*=vec3(1.+.162*deposSas-.49*bordureSas);
    outgoingLight+=vec3(.86,.917,.963)*traversSas*(
      .103*filetSas*visSas*grainSas+.023*bordureSas*grainSas+.0034*grainSas);
    diffuseColor.a+=(1.-diffuseColor.a)*bordureSas*.41;
  `
  const parement=`
    // Énergie de chacune des rampes, intégrée le long des deux flancs.
    float uPorte=pointAcces.x;
    float vPorte=pointAcces.y;
    float yHaut=${niveau}-${m?'.598':simple?'.879':'.6265'}-vPorte;
    float rivePorte=${largeur}-abs(uPorte);
    float zonePorte=smoothstep(-.05,.26,yHaut)*smoothstep(.0,.205,vPorte);
    float retourPorte=smoothstep(.006,.168,rivePorte);
    float aureolePorte=0.;
    for(int k=0;k<2;k++){
      float coteRuban=(float(k)*2.-1.)*${largeur}*${position};
      float dx=uPorte-coteRuban;
      float d2=dx*dx+yHaut*yHaut;
      aureolePorte+=.10/(.12+d2);
    }
    vec3 chaudPorte=vec3(1.,.795,.612);
    float basePorte=max(.0,.147+.103*zonePorte+.054*retourPorte);
    float visPorte=(.59+.41*retourPorte)*(.68+.32*smoothstep(.023,.278,vPorte));
    vec3 eclatPorte=chaudPorte*serviceRame*(basePorte+.81*aureolePorte);
    outgoingLight=outgoingLight*vec3(.968,.977,1.)*mix(.88,.53,nuitVerre);
    outgoingLight=(outgoingLight+diffuseColor.rgb*eclatPorte)*visPorte;
  `
  return {hublot,parement}
}
