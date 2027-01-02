// Élévations depuis le quai. Les tracés sont en mètres, y positif vers le toit.
// Les abscisses et les largeurs des boutons restent proportionnelles à la rame.
const graphite = {
  caisse:'#e3e6e9', bande:'#bdc3ca', jupe:'#949ca6', joint:'#747e89',
  vitre:'#46515f', masque:'#343f4d', reflet:'#fafbfc', texte:'#4a535e'
}
const carmillon = {
  caisse:'#a20536', bande:'#861031', jupe:'#760b2b', joint:'#700527',
  vitre:'#fff6f8', masque:'#54061f', reflet:'#f6c2d1', texte:'#a20536'
}
const q = x => Math.round(x * 10000) / 10000
const forme = (d, fond, bord='none', ep=.12) =>
  `<path d="${d}" fill="${fond}" stroke="${bord}" stroke-width="${ep}"/>`
const trait = (d, couleur, ep=.1) => forme(d,'none',couleur,ep)
const rectangle = (x,y,w,h) => `M${q(x)} ${q(y)}h${q(w)}v${h}h-${q(w)}Z`
const reflet = (dessin,l) => `<g transform="translate(${l} 0) scale(-1 1)">${dessin}</g>`
const serie = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('')

// Un seul chemin par rangée de baies. L'arrondi reste visible au zoom.
function baie(x,y,w,h) {
  const d=q(w-.2), v=q(h-.2)
  return `M${q(x-d/2)} ${q(y-h/2)}h${d}q.1 0 .1 .1v${v}q0 .1 -.1 .1h-${d}q-.1 0 -.1 -.1v-${v}q0 -.1 .1 -.1Z`
}
function grille(x,y,w,h,c) {
  return forme(rectangle(x,y,w,h),c.joint)+trait(serie(3,i=>`M${x} ${q(y+(i+1)*h/4)}h${w}`),c.bande,.062)
}
function bandeau1N(a,b,c) {
  return forme(rectangle(a,1.5845,b-a,1.167),c.bande)+trait(`M${q(a)} 2.75H${q(b)}`,c.joint,.098)
}
function acces(x,modele,c,service=false) {
  const [w,bas,haut,largeur,centre,h] = modele==='m' ? [1.344,.598,2.89,.683,1.843,.659] :
    modele==='1n' ? [1.179,.879,2.807,.465,2.24,.673] : [1.129,.6265,2.7975,.374,1.651,.822]
  return forme(baie(x,(bas+haut)/2,w,haut-bas),c.caisse,c.masque,.14) +
    (service?bandeau1N(x-w/2+.07,x+w/2-.07,c):'') +
    forme(baie(modele==='1n'?x-.074:x,centre,largeur,h),c.vitre) +
    trait(`M${q(x-w/2)} ${q(bas-.16)}h${w}`,c.masque,.14)
}

// Les bogies Jacobs sont communs aux deux caisses qui les encadrent.
function bogie(x,demi=1.5) {
  const roues=[q(x-demi),q(x+demi)]
  return forme(roues.map(t=>`M${t} 0a.45 .45 0 1 1 0 .9a.45 .45 0 1 1 0 -.9Z`).join(''),graphite.masque) +
    forme(`M${q(roues[0]-.36)} .88h${2*demi+.72}l-.16 -.43H${q(roues[0]-.2)}Z`,graphite.vitre) +
    trait(roues.map(t=>`M${q(t-.112)} .43h.224`).join(''),graphite.bande,.204)
}
function pantographe(x,y,leve,c) {
  const compas=leve?'M-1.42 0L.91 .71L-.67 1.53M-1.27 1.53H-.03':'M-1.42 0L1.09 .28L-.66 .43M-1.23 .43H-.08'
  return `<g transform="translate(${x} ${y})">${trait('M-1.68 0H1.5',c.joint,.23)}${trait(compas,c.masque,.152)}</g>`
}

// Projection côté quai, comme dans atlantique.mjs. Le déflecteur est suivi
// d'une petite vitre triangulaire et du coulissant. La porte est aveugle.
function motrice1N(id,arriere,c) {
  const atl=id==='atlantique'
  const nez='M0 1.359Q1.18 2.152 2.539 2.743L3.396 3.385Q4.25 4.082 4.842 4.082'
  const pas=(13.69-6.80)/9
  let d=forme('M.05 1.02L.17 .7L.48 .214H3.04L3.64 .96H22V1.18Z',c.joint)
  d+=forme(nez+'H17.55V3.748H18.9V4.082H22.015V1.02H.05Z',c.caisse,c.joint)
  d+=forme(nez+'L6.064 3.94L4.864 2.743H3.45Q2.21 2.365 .61 1.495Z',c.masque)
  d+=forme('M2.658 2.829L3.386 3.375H3.84L3.123 2.829Z'+
    'M3.297 2.845L3.87 3.337H3.955L3.8 2.845Z'+
    'M4.012 2.787H4.342L4.28 3.172ZM4.399 2.815H4.768L4.707 3.193H4.338Z',c.reflet)
  d+=trait('M.46 1.65L1.12 1.87',c.reflet,.158)
  d+=forme('M13.556 1.024L16.126 2.945L17.06 3.39H22.006V1.024Z',c.bande)
  d+=trait('M1.544 1.252V1.885L2.32 2.254V1.252ZM4.208 1.362V2.526H4.852V1.362Z',c.joint,.065)
  d+=trait('M5.625 1.054V2.945L5.772 3.279H6.1965L6.27 2.945V1.054Z',c.joint)
  d+=forme('M7.372 1.04L7.49 .393H16.82L16.934 1.04Z',c.jupe)
  d+=forme(rectangle(6.48,1.5335,15.525,1.168),c.masque)
  d+=grille(7.23,1.586,12.62,1.058,c)
  d+=forme(serie(9,i=>rectangle(6.831+i*pas,3.39,pas-.062,.55)),c.vitre)
  d+=trait('M13.69 3.801H16.36',c.joint,.108)
  if (atl) d+=forme(rectangle(19.864,1.024,2.13,2.366),c.jupe)
  else d+=forme(rectangle(19.8465,1.559,2.133,1.116),c.vitre)
  return d+pantographe(15.96,3.99,!arriere,c)
}

function motrice(id,arriere,l,c) {
  const m=id==='m', classique=id==='atlantique'||id==='reseau'
  let d=m ? bogie(5.505,1.5625)+bogie(14.866,1.5625) : bogie(5.1)+bogie(19.1)
  if (m) {
    // Axe du carénage Horizon, d'après les sections de galbe-lumiere.mjs.
    const nez='M0 1.122Q.034 1.3 .55 1.537L2.711 2.526C3.45 2.87 4.31 3.56 5.15 3.877Q5.68 4.1 6.28 4.222'
    d+=forme('M.56 .62L.97 .15H3.16L3.66 .87H17.81V1.25H3.64Z',c.joint)
    d+=forme(nez+'Q6.7 4.318 7.215 4.318H8.35L8.58 4.422H11.86L12.12 4.318H17.8V.9H5.91C3.59 1.52 2.23 .43 .78 .42Q0 .43 0 1.122Z',c.caisse,c.joint)
    d+=forme(nez+'Q5.02 3.9 4.16 3.05L2.58 2.23L.23 1.21Z',c.masque)
    d+=forme('M3.83 2.69Q3.91 2.97 4.93 3.16Q5.28 3.23 5.25 2.73Q5.2 2.47 4.78 2.51Q3.84 2.5 3.83 2.69Z',c.masque)
    d+=trait('M4.36 2.76L5.04 2.89M.48 1.29L1.46 1.71',c.reflet,.158)
    d+=forme('M11.25 2.92H17.79V.95H14.65Z',c.bande)
    d+=forme('M7.86 .91L8.12 .32H12.4L12.68 .91Z',c.jupe)
    d+=trait('M5.86 .97V3.9M6.38 1V3.12H7.13V1M7.44 1V3.12',c.joint)
    d+=grille(7.7,3.52,4.5,.51,c)+grille(16.32,3.52,1.27,.51,c)
    d+=pantographe(14.32,4.31,!arriere,c)
  } else if (classique) {
    d+=motrice1N(id,arriere,c)
  } else {
    // Galbe commun aux deux générations Duplex, puis optiques et panneaux propres à la 857.
    const nez='M0 1.055Q0 1.47 .85 2.038L3.47 3.706Q4.32 4.193 5.6 4.192'
    d+=forme(nez+'L12.85 4.16V3.71H19.74V4.16H22.02V1.124H4.76C3.65 1.09 2.34 .53 .86 .53Q0 .53 0 1.055Z',c.caisse,c.joint)
    d+=forme(nez+'Q4.4 4.05 3.67 3.48L.61 1.6Z',c.masque)
    d+=forme('M4.36 3.16L5.12 3.46Q5.28 3.48 5.28 2.96L4.54 2.72Z',c.masque)
    d+=trait('M1.84 2.56L3.3 3.49',c.reflet,.114)
    d+=forme('M.12 .72L.28 .19H3.21L4.05 .94L1.6 .57Z',c.joint)
    d+=forme('M15.85 2.79L18.21 3.58H22V2.79Z',c.bande)
    const led=id==='oceane'
    d+=trait(led?'M.36 1.48L.85 1.82L1.04 1.76':'M.52 1.57L.87 1.77',c.reflet,.214)
    if (led) d+=grille(19.96,3.46,1.54,.414,c)
    d+=forme('M7.4 1.14L7.89 .36H16.84L17.34 1.14Z',c.jupe)
    d+=forme(rectangle(7.41,1.48,14.58,1.12),c.joint)
    d+=trait('M7.41 2.8H22M6.39 1.156V3.35H7.33V1.156M1.78 1.33V1.88L2.86 2.37V1.33Z',c.joint)
    d+=trait('M7.41 1.78H21.92M7.41 2.28H21.92',c.jupe,.077)
    d+=forme(serie(9,i=>rectangle(7.46+i*.59,3.49,.497,.451)),c.vitre)
    d+=pantographe(15.45,3.93,!arriere,c)
  }
  return arriere ? reflet(d,l) : d
}

function unNiveau(id,n,l,porte,fin,c) {
  const atl=id==='atlantique', bout=n===1||fin, bar=n===4
  // Tracé local dans le sens accès → salle. Le bar de l’Atlantique
  // a sa porte côté voiture 5, celui du Réseau côté voiture 3.
  const inverse=porte>l/2, x=inverse?q(l-porte):porte
  const toit=bout?'M.138 4.11H4.855Q7.108 4.11 9.36 3.493V3.469':'M.138 3.469'
  let d=forme(toit+`H${q(l-.138)}V.944H.138Z`,c.caisse,c.joint)
  if (bout) d+=trait('M.18 3.49H5.05Q6.11 3.49 6.24 3.46H9.27',c.jupe)
  d+=bandeau1N(.138,x-.744,c)+bandeau1N(x+.744,l-.138,c)
  if (bout) d+=grille(q(l-6.77),.993,.56,.452,c)+grille(q(l-6.142),.993,.56,.452,c)
  let vitrages=''
  if (bout) {
    const kiosque=atl?[[1.58,.886],[3.204,1.138],[4.501,.758]]:[[1.664,1.02],[3.968,.986]]
    vitrages+=kiosque.map(([v,w])=>baie(v,2.9265,w,.332)+baie(v,2.411,w-.024,.316)).join('')
    const petite=n===1||atl
    vitrages+=baie(petite?8.19:7.778,2.213,petite?.684:1.602,.719)
    vitrages+=serie(5,i=>baie(9.84+i*2.166,2.213,1.615,.719))
  } else if (bar) {
    if (!atl) d+=grille(9.22,1.012,.56,.446,c)+grille(9.852,1.012,.56,.446,c)
    const doubles=[4.55,6.717,8.884,11.051]
    for(const v of doubles)vitrages+=baie(v,2.9265,1.598,.332)+baie(v,2.411,1.574,.316)
    vitrages+=baie(13.218,2.213,1.608,.719)+baie(15.385,2.213,1.608,.719)
  } else vitrages+=serie(6,i=>baie(4.536+i*2.166,2.213,1.615,.719))
  d+=forme(vitrages,c.vitre)+acces(x,'1n',c,bar)
  return inverse?reflet(d,l):d
}

function deuxNiveaux(id,n,l,x,fin,c) {
  let d=forme(rectangle(.133,1.075,l-.266,3.173),c.caisse,c.joint)
  d+=forme(rectangle(.16,1.145,l-.32,1.625),c.bande)
  d+=trait(`M.16 2.816H${q(l-.16)}`,c.joint,.131)
  if (n===4) {
    // Le bar n'a pas d'accès à quai. Les armoires occupent le niveau bas.
    const axe=id==='oceane'?11.827:11.676
    d+=forme(serie(5,i=>baie(axe+(2.5-i)*2.046,3.485,1.55,.836))+
      baie(1.305,3.49,.659,.76)+baie(3.322,3.49,.659,.76)+baie(5.96,3.462,.486,.283),c.vitre)
    d+=trait(rectangle(5.36,2.146,1.2,1.76),c.joint,.038)
    d+=serie(5,i=>forme(rectangle(2.644+i*2.694,.583,2.642,1.38),c.bande,c.joint))
    return d+grille(5.445,1.218,2.432,.707,c)+grille(10.833,1.218,2.432,.707,c)
  }
  const sens=n<=3?-1:1, bout=n===1||fin, a=v=>q(x+sens*v)
  let vitrage=serie(bout?7:5,i=>baie(a(2.465+2.035*i),3.507,1.655,.824))+
    serie(5,i=>baie(a(2.465+2.035*i),1.813,1.658,.813))
  vitrage+=sens>0?baie(a(-2.436),3.506,.713,.755):baie(a(.439),3.507,1.605,.824)
  if (!bout) vitrage+=baie(a(12.146),3.495,.711,.742)
  d+=forme(vitrage,c.vitre)+grille(q(a(13.413)-.45),1.27,.907,.873,c)
  if (id==='oceane') d+=forme(baie(a(-1.28),2.431,.902,.446),c.masque)
  return d+acces(x,id,c)
}

function horizon(n,l,x,fin,c) {
  // Le module de raccord de 3,288 m est distinct de la caisse de 17,72 m.
  // Cotes et pas des vitrages du maillage de la 1005, y compris au Bistro.
  const debut=n===1?3.288:0
  let d=forme(rectangle(.111,.902,l-.222,3.416),c.caisse,c.joint)
  if (debut||fin) d+=trait(`M${debut||17.72} .91V4.278`,c.joint,.19)
  const motif=n%2?'M1.1 3.05H5.16L8.57 .95H4.85Z':'M6.64 .95L9.95 3.05H12.62L9.29 .95Z'
  const at=v=>debut+(n>=3?17.72-v:v)
  const dessin=forme(motif,c.bande)
  d+=`<g transform="translate(${debut} 0)">${n>=3?reflet(dessin,17.72):dessin}</g>`
  d+=forme(serie(5,i=>baie(at(2.315+i*2.142),3.36,1.791,.578))+
    baie(at(16.185),3.36,1.266,.578)+
    serie(n===3||n===4?3:4,i=>baie(at(10.883-i*2.142),1.551,1.78,.546)),c.vitre)
  d+=forme(baie(x+(n>=3?1:-1)*1.189,2.514,.861,.396),c.masque)
  return d+acces(x,'m',c)
}

function remorque({id,cars},{n,x,length:l,porte},c) {
  const m=id==='m', classique=id==='atlantique'||id==='reseau'
  const fin=n===cars, debut=n===1, distance=m?3.288:3.145
  const centre=q(porte-x), top=classique?3.21:4.02
  const a=(debut?distance:0)+(m?1.98:classique?2.08:1.75)
  const b=l-(fin?distance:0)-(m?1.98:classique?2.08:1.75)
  let d=forme(rectangle(0,.82,l,q(top-.82)),graphite.vitre)
  if (debut) d+=bogie(distance,m?1.2:1.5)
  d+=bogie(fin?l-distance:l-(m?.1:0),m?1.2:1.5)
  d+=forme(`M${q(a-.24)} 1.12L${q(a)} ${m?.19:.33}H${q(b)}L${q(b+.24)} 1.12Z`,c.jupe)
  if (m) return d+horizon(n,l,centre,fin,c)
  if (classique) return d+unNiveau(id,n,l,centre,fin,c)
  return d+deuxNiveaux(id,n,l,centre,fin,c)
}

function accesLecteur(id,n,fin) {
  if (!n||fin) return fin?'Motrice arrière M2':'Motrice avant M1'
  const info=n===4?(id==='m'?'Le Bistro':'Le Bar'):
    n===1&&['atlantique','reseau'].includes(id)||n===3&&id==='oceane'?'Première et seconde classes':
    n===3&&id==='m'?'Première et seconde classes, espace accessible':n<4?'Première classe':'Seconde classe'
  return `Voiture ${n}, ${info}`
}

// Un petit repère SVG par unité permet de mettre à l'échelle la carrosserie
// indépendamment du texte et des cibles de pointage. Aucun ID global.
export function profil(rame,selection=-1) {
  const {id,length,power,cars,caisses}=rame
  const elements=[{n:0,x:0,length:power},...caisses,{n:cars+1,x:length-power,length:power}]
  const pct=x=>Math.round(x/length*1e8)/1e6+'%'
  const boutons=elements.map(element=>{
    const {n,x,length:l}=element
    const actif=n===selection, fin=n===cars+1
    const c=actif?carmillon:graphite
    const libelle=n===0?'M1':fin?'M2':String(n).padStart(2,'0')
    const dessin=n===0||fin?motrice(id,fin,l,c):remorque(rame,element,c)
    const gauche=pct(x), largeur=pct(l), centre=pct(x+l/2)
    return `<g role="button" tabindex="0" data-position="${n}" aria-pressed="${actif}" aria-label="${accesLecteur(id,n,fin)}">
      <svg x="${gauche}" width="${largeur}" height="64%" viewBox="0 -6.25 ${l} 6.35" preserveAspectRatio="none" overflow="visible" aria-hidden="true" focusable="false" pointer-events="none">
        <g transform="scale(1 -1)">${dessin}</g>
      </svg>
      <text x="${centre}" y="90%" text-anchor="middle" fill="${c.texte}" font-size="12" font-weight="${actif?700:500}" aria-hidden="true" pointer-events="none">${libelle}</text>
      <rect x="${gauche}" width="${largeur}" height="100%" fill="transparent" pointer-events="all"/>
    </g>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" class="profil-rame" width="100%" height="58" role="group" aria-label="Composition de la rame" stroke-linejoin="round" font-family="inherit">
    <style>
      .profil-rame{display:block;min-height:44px;user-select:none;touch-action:manipulation}
      .profil-rame [data-position]{cursor:pointer}
      .profil-rame [data-position]:focus-visible{outline:2px solid #a20536;outline-offset:-2px}
      @media(hover:hover){.profil-rame [data-position]:hover text{fill:#a20536;font-weight:700}}
      @media(max-width:600px){.profil-rame{height:48px}.profil-rame text{font-size:10px}.profil-rame [data-position]>svg{height:53%;y:10%}}
    </style>
    ${boutons.join('')}
  </svg>`
}
