// Une révolution du chariot virtuel. Même pose et même vitesse au raccord.
// La distance se mesure dans le plan des rails. Au plus près du train,
// l’amplitude se réduit pour éviter de franchir la carrosserie.
export const duree=10
const borne=(x,a,b)=>Math.max(a,Math.min(x,b))
const melange=(a,b,x)=>a+(b-a)*x
const lisse=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

export function pointDeVue(scene){
  return {
    oeil:scene.camera.position.toArray(),
    vise:scene.orbite.target.toArray(),
    fov:scene.camera.fov
  }
}

export function travelling(depart,trio,rapport,secondes){
  const [x,y,z]=depart.oeil,[vx,vy,vz]=depart.vise
  const portrait=1-lisse((rapport-.57)/.79)
  const angle=2*Math.PI*(secondes%duree)/duree
  const aller=.5-.5*Math.cos(angle),cote=Math.sin(angle)
  const rayon=Math.hypot(vx-x,z-vz)
  const azimut=Math.atan2(z-vz,vx-x)
  const souplesse=lisse((rayon-(trio?10:2.5))/(trio?8:12))
  const place=borne((trio?.656:1.518)-Math.abs(azimut),0,1.52)
  const amplitude=Math.min(place*.88,trio?melange(.218,.126,portrait):melange(.252,.129,portrait))
  const a=azimut+cote*amplitude*melange(.17,1,souplesse)
  const avance=aller*melange(.018,trio?.081:.106,souplesse)
  const r=rayon*(1-avance)
  // En passant de la face au profil, reculer le point visé pour garder
  // le bord du nez dans le cadre, y compris au format vertical.
  const suivi=borne(vx,0,9)*(.193*cote+.069*aller)
  const rail=vx+souplesse*(trio?.14*aller:-suivi)
  const h=borne(y+souplesse*((trio?-.78:-1.22)*aller+cote*(trio?.39:.51)),.26,21)
  const v=vy-aller*souplesse*melange(.09,.035,portrait)
  return {oeil:[rail-r*Math.cos(a),h,vz+r*Math.sin(a)],vise:[rail,v,vz],fov:depart.fov}
}
