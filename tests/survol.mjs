// Trajectoire du changement de flanc, avec les limites d’orbite de la vitrine.
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
const base=new URL('../vitrine/',import.meta.url)
const dossier=new URL('three/',base)
registerHooks({resolve(id,context,next) {
  if(id==='three')return {url:new URL('three.module.min.js',dossier).href,shortCircuit:true}
  if(id.startsWith('three/addons/'))return {url:new URL(id.slice(13),dossier).href,shortCircuit:true}
  return next(id,context)
}})
let reduit=false
globalThis.matchMedia=()=>({matches:reduit})
const {Cadre}=await import(new URL('cadre.mjs',base))
const rames=Object.values(JSON.parse(readFileSync(new URL('collection.json',base))))
const canvas={style:{},getRootNode(){return this},addEventListener(){},removeEventListener(){}}
const vue=new Cadre(canvas,()=>{},()=>{})
let total=0,frames=0
function proche(a,b,epsilon=1e-6) {
  assert.ok(Math.abs(a-b)<epsilon,a+' != '+b)
}
function verifier(rame){
  const pos=vue.camera.position.clone(),cible=vue.centre.clone(),fov=vue.camera.fov
  for(const cote of [-1,1]){
    vue.inverser()
    if(reduit||vue.entier)assert.ok(!vue.mouvement)
    else{
      const {date,duree}=vue.mouvement
      for(let i=0;i<=120;i++){
        vue.actualiser(date+duree*i/120)
        const {x,y,z}=vue.camera.position
        assert.ok(x<-.4||x>rame.length+.4||Math.abs(z)>=2-1e-6||y>=6.8,JSON.stringify({id:rame.id,point:vue.point,i,x,y,z,pos,cible}))
        frames++
      }
    }
    const p=vue.camera.position,t=vue.centre
    proche(p.x,pos.x);proche(p.y,pos.y);proche(p.z,cote*pos.z)
    proche(t.x,cible.x);proche(t.y,cible.y);proche(t.z,cote*cible.z)
    if(!vue.entier)proche(vue.camera.fov,fov)
    total++
  }
}
for(const rame of rames) {
  vue.topologie(rame,'',[])
  for(const [w,h] of [[1440,630],[390,621]])for(const sens of [1,-1]){
    vue.format(w,h)
    for(const n of [0,rame.cars+1])for(const point of ['depart','nez','raccord','roues','toit','ensemble']){
      vue.aller(point,n,sens,0)
      if(point==='raccord')assert.equal(vue.rapproche,true)
      verifier(rame)
    }
    for(const ca of rame.caisses)for(const point of ['porte','voiture']){
      if(!ca.porte&&point==='porte')continue
      vue.aller(point,ca.n,sens,0);verifier(rame)
    }
    vue.aller('roues',0,sens,0)
    for(const z of [2,2.1,2.5,4,10,35])for(const d of [.25,2.5,6.35]){
      vue.placer(12,.6,(z-d)*sens,sens>0?0:Math.PI,0,d,28)
      verifier(rame)
    }
    for(const x of [-.6,rame.length+.6])for(const a of [-1,0,1,Math.PI])for(const z of [.2,1.9,2,4,10]){
      vue.placer(x-3*Math.sin(a),1,z*sens-3*Math.cos(a),a,0,3,28)
      verifier(rame)
    }
    reduit=true;verifier(rame);reduit=false
  }
  vue.aller('roues',0,1,0);vue.inverser()
  vue.orbite.dispatchEvent({type:'start'})
  assert.equal(vue.mouvement,null)
  vue.topologie(rame,'poste',[{eye:[0,1,0],target:[1,1,0],fov:48,portrait:70}])
  vue.aller('depart',0,1,0)
  const fov=vue.camera.fov
  vue.zoomer(1.25)
  proche(vue.camera.fov,fov/1.25);proche(vue.camera.position.distanceTo(vue.centre),.0015)
}
console.log(rames.length+' rames, '+total+' changements de flanc, '+frames+' positions, interruption et zoom intérieur OK')
