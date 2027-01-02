// Coordonnées de la voiture en mètres. L'axe x suit le sens de numérotation
// des remorques et z se mesure depuis le plancher. La conversion en Y vertical
// se fait au moment d'appliquer la pose à la caméra.
const pi=Math.PI
const entre=(x,a,b)=>Math.max(a,Math.min(x,b))
const interieur=t=>entre(t,0,1)
const mix=(a,b,t)=>a+(b-a)*t
export const tour=x=>Math.atan2(Math.sin(x),Math.cos(x))
function souple(a,b,x){
  const t=interieur((x-a)/(b-a))
  return t*t*(3-2*t)
}

export function allee({debut,fin,virage,y,z},t){
  const x=mix(debut,fin,interieur(t))
  return [x,mix(...y,souple(...virage,x)),z]
}

export function regard([oeil,cible,focale]){
  const [x,y,z]=oeil,dx=cible[0]-x,dy=cible[1]-y,dz=cible[2]-z
  return {x,y,z,azimut:Math.atan2(dy,dx),site:Math.atan2(dz,Math.hypot(dx,dy)),focale}
}

export function progression({debut,fin},pose){
  return interieur((pose.x-debut)/(fin-debut))
}

// Une vue rapprochée est prise en se penchant par-dessus les meubles.
// À l'approche du guichet de 1989, rabattre le regard dans le passage.
// Les deux boîtes sont contrôlées directement sur les triangles des GLB.
export function position(code,p){
  const ancien=code==='patrick'
  const x=ancien?entre(p.x,1.48,6.795):entre(p.x,2.92,14.98)
  const limite=ancien?.10:mix(.16,-.48,souple(10.3,10.7,x))
  return {
    x,y:entre(p.y,ancien?-1.05:-1.01,limite),
    z:entre(p.z,1.38,1.7),azimut:tour(p.azimut),
    site:entre(p.site,-1.47,1.47),focale:entre(p.focale,15,85)
  }
}

export function chemin(code,d,depart,arrivee,temps){
  const t=interieur(temps)
  const u=t*t*t*(10+t*(-15+6*t))
  // L'œil quitte son cadrage, longe l'allée, puis rejoint la vue demandée.
  const a=progression(d,depart),b=progression(d,arrivee)
  const axe=allee(d,mix(a,b,u))
  const recadrer=souple(.25,1.25,Math.abs(arrivee.x-depart.x))
  const poids=recadrer*souple(0,.35,u)*(1-souple(.65,1,u))
  const p={}
  for(const [i,k]of ['x','y','z'].entries())p[k]=mix(mix(depart[k],arrivee[k],u),axe[i],poids)
  p.azimut=depart.azimut+tour(arrivee.azimut-depart.azimut)*u
  p.site=mix(depart.site,arrivee.site,u)
  p.focale=Math.exp(mix(Math.log(depart.focale),Math.log(arrivee.focale),u))*(1-poids*.17)
  return position(code,p)
}

export function marcher(code,d,pose,t){
  const [x,y,z]=allee(d,t)
  return position(code,{...pose,x,y,z,focale:Math.min(pose.focale,31)})
}

export function champ(focale,ratio){
  // Conserver l'angle du tirage sur ordinateur. Sur un téléphone la hauteur
  // reste bornée pour que la pièce ne s'étire pas à ses extrémités.
  const f=18/(focale*Math.max(.84,Math.min(1.54,ratio),ratio*.64))
  return Math.min(93,360/pi*Math.atan(f))
}

export function cadrage(p){
  return [p.x,p.y,p.z,p.azimut,p.site,p.focale].map(v=>+v.toFixed(5)).join(',')
}

export function relire(code,parametres,prises){
  const cle=parametres.get('vue')
  const vue=Object.hasOwn(prises,cle)?cle:'ensemble'
  let pose=regard(prises[vue])
  const photo=parametres.get('mode')==='photo'
  const brut=parametres.get('camera')
  if(!photo&&brut?.length<112&&/^-?\d+(\.\d+)?(,-?\d+(\.\d+)?){5}$/.test(brut)){
    const [x,y,z,azimut,site,focale]=brut.split(',').map(Number)
    const p={x,y,z,azimut,site,focale}
    if(Object.values(p).every(v=>Math.abs(v)<100))pose=position(code,p)
  }
  return {vue,pose,photo}
}

export function adresse(url,vue,pose,photo,prises){
  const u=new URL(url)
  const decor=u.searchParams.get('decor')
  u.search='';u.hash=''
  if(['alpes','foret'].includes(decor))u.searchParams.set('decor',decor)
  if(vue!=='ensemble')u.searchParams.set('vue',vue)
  if(photo)u.searchParams.set('mode','photo')
  else if(cadrage(pose)!==cadrage(regard(prises[vue])))u.searchParams.set('camera',cadrage(pose))
  return u
}
// En portrait, décaler le point visé pour que le guichet entre dans le cadre.
// La position physique de l’œil reste celle du tirage.
const portrait={
  patrick:{ensemble:[-.068,-.054,22.2],kiosque:[-.114,-.049,25],office:[-.016,-.070,21],
    repas:[.061,-.044,33],detail:[.006,-.025,23.2]},
  argent:{ensemble:[-.018,-.119,23.1],kiosque:[-.024,-.064,31],office:[.152,-.102,22],
    repas:[.055,-.113,31],detail:[.087,-.049,43]}
}
// En gros plan, garder les titres et les prix lisibles dans l’espace
// réellement libre entre les commandes. Les points sont les extrémités
// des couvertures de presse et de la feuille, en mètres dans la voiture.
const imprimes={
  patrick:[[4.57,1.121,1.464],[5.035,1.130,1.475],[4.543,.978,1.13]],
  argent:[[10.905,.814,1.742],[10.905,.814,1.201]]
}
function encadrer(code,oeil,b,site,focale,ratio,[haut,bas]){
  const [x,y,z]=oeil
  const pentes=imprimes[code].map(([u,v,w])=>Math.atan2(w-z,(u-x)*Math.cos(b)+(v-y)*Math.sin(b)))
  const hautPage=Math.max(...pentes),basPage=Math.min(...pentes)
  const bornes=f=>{
    const d=Math.tan(champ(f,ratio)*pi/360)
    return [hautPage-Math.atan((1-2*haut)*d),basPage+Math.atan((2*bas-1)*d)]
  }
  let [a,c]=bornes(focale)
  if(a>c){
    // Première solution qui conserve les marges, sans déplacer l’œil.
    let f=15,g=focale
    for(let i=0;i<15;i++){
      const m=(f+g)/2,[inf,sup]=bornes(m)
      if(inf>sup)g=m
      else f=m
    }
    focale=f
    const limites=bornes(f)
    a=limites[0]
    c=limites[1]
  }
  return [a<=c?entre(site,a,c):(a+c)/2,focale]
}

export function reperes(code,prises,ratio,libre){
  const u=1-souple(.52,1.21,ratio)
  // Les titres de presse et les prix de 1989 restent entre les deux
  // rangées de commandes. Les photos gardent leur optique d’origine.
  return Object.fromEntries(Object.entries(prises).map(([v,p])=>{
    const {x,y,z,site,azimut,focale}=regard(p)
    const [a,e,f]=portrait[code][v]
    const detail=v==='detail',presse=code==='patrick'&&detail
    if(!u&&!detail)return [v,p]
    const b=azimut+a*u
    const vertical=site+mix(presse?-.027:detail?-.012:0,e,u)
    const large=presse?31.5:detail?38.4:focale
    const etroit=presse?entre(f*ratio/.462,17,30):f
    const angle=mix(large,etroit,u)
    const [visee,lentille]=detail&&libre
      ?encadrer(code,p[0],b,vertical,angle,ratio,libre)
      :[vertical,angle]
    return [v,[p[0],[x+Math.cos(b),y+Math.sin(b),z+Math.tan(visee)],lentille]]
  }))
}
