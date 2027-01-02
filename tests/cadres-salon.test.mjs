// node --test tests/cadres-salon.test.mjs
// Les cadrages utilisent les commandes d'orbite de la visite, sans WebGL.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import test from 'node:test'

const base=new URL('../vitrine/',import.meta.url)
const lire=nom=>JSON.parse(readFileSync(new URL(nom+'.json',base)))
const rames=lire('collection'),vues=lire('objectifs')
const lien=registerHooks({
  resolve(id,ctx,suite){
    if(id==='three')return {url:new URL('three/three.module.min.js',base).href,shortCircuit:true}
    if(id.startsWith('three/addons/'))return {url:new URL('three/'+id.slice(13),base).href,shortCircuit:true}
    return suite(id,ctx)
  }
})
const {Cadre}=await import(new URL('cadre.mjs',base))
lien.deregister()

function cadre(rame,espace,numero,w,h){
  const support={style:{},getRootNode(){return this},addEventListener(){},removeEventListener(){}}
  const c=new Cadre(support,()=>{},()=>{})
  c.format(w,h)
  c.topologie(rames[rame],espace,vues[rame+'-'+espace])
  c.aller('siege',numero,1,0)
  return c
}

test('Un lien de visite conserve le regard et le zoom en changeant de format',()=>{
  const formats=[[390,640],[980,615],[1440,615]]
  for(const [cle,angles] of Object.entries(vues)){
    const [rame,...suite]=cle.split('-'),espace=suite.join('-')
    if(espace.startsWith('salon'))assert.ok(angles.length>=8,cle)
    for(const i of angles.keys()){
      for(const src of formats){
        const c=cadre(rame,espace,i,...src)
        c.camera.position.sub(c.centre).applyAxisAngle(c.camera.up,.17).add(c.centre)
        c.zoomer(1.09)
        const lien=c.cadrageLibre()
        for(const dst of formats){
          const d=cadre(rame,espace,i,...dst)
          const cas=[cle,i,src,dst].join(' · ')
          assert.ok(d.reprendre(lien),cas)
          assert.ok(c.camera.position.distanceTo(d.camera.position)<1e-6,cas)
          assert.ok(c.camera.quaternion.angleTo(d.camera.quaternion)<1e-6,cas)
          assert.ok(Math.abs(c.camera.fov-d.camera.fov)<1e-6,cas)
        }
      }
    }
  }
})

test('Le partage au carré reste borné aux positions prévues dans chaque salon',()=>{
  for(const cle of Object.keys(vues).filter(k=>k.includes('-salon-'))){
    const [rame,...suite]=cle.split('-'),espace=suite.join('-')
    const large=cadre(rame,espace,1,1440,615)
    const etroit=cadre(rame,espace,1,390,640)
    const libre=large.cadrageLibre()
    // Au-delà du bout du segment, puis en dehors de son axe.
    const axe=large.centre.clone().sub(etroit.centre).normalize()
    for(const direction of [axe,axe.clone().cross(large.camera.up).normalize()]){
      const hors=large.centre.clone().addScaledVector(direction,.01)
      const chaine=[...hors.toArray(),...libre.split(',').slice(3)].join(',')
      assert.equal(etroit.reprendre(chaine),false,cle)
    }
    for(const i of [0,2,5,6,7]){
      assert.equal(cadre(rame,espace,i,390,640).reprendre(libre),false,cle+' '+i)
    }
  }
})


test('Le panoramique reste à la place du voyageur et son arrêt fige le cadre',t=>{
  const precedent=globalThis.matchMedia
  t.after(()=>{
    if(precedent)globalThis.matchMedia=precedent
    else delete globalThis.matchMedia
  })
  let reduit=false
  globalThis.matchMedia=()=>({matches:reduit})
  for(const [cle,angles] of Object.entries(vues)){
    const [rame,...suite]=cle.split('-'),espace=suite.join('-')
    for(const i of angles.keys()){
      const c=cadre(rame,espace,i,1440,615)
      const oeil=c.camera.position.clone(),centre=c.centre.clone()
      const large=c.camera.fov
      c.detail(3000)
      const depart=c.mouvement.date
      let champ=large
      for(const temps of [0,260,940,1500,2250]){
        assert.ok(c.actualiser(depart+temps),cle)
        assert.ok(c.camera.fov<=champ&&c.camera.fov>=large*.94)
        assert.ok(c.centre.distanceTo(centre)<1e-8)
        if(!c.fauteuil)assert.ok(c.camera.position.distanceTo(oeil)<.00015,cle)
        champ=c.camera.fov
      }
      assert.ok(champ<large)
      c.figerDetail()
      const lien=c.cadrageLibre()
      assert.equal(c.actualiser(depart+3050),false)
      assert.equal(c.cadrageLibre(),lien)
      assert.ok(cadre(rame,espace,i,390,640).reprendre(lien),cle)
      c.detail(2800)
      assert.equal(c.actualiser(c.mouvement.date+2801),false)
      assert.equal(c.mouvement,null)
    }
  }
  reduit=true
  const c=cadre('m','salon-1',7,390,640),avant=c.cadrageLibre()
  c.detail(3000)
  assert.equal(c.mouvement,null)
  assert.equal(c.cadrageLibre(),avant)
})

test('Le déplacement dans les seize allées conserve le regard et son lien, sur les deux niveaux',()=>{
  let salons=0
  for(const [cle,angles] of Object.entries(vues)){
    const [rame,...suite]=cle.split('-'),espace=suite.join('-')
    const c=cadre(rame,espace,0,1440,615)
    if(!espace.startsWith('salon-')){
      c.marcher()
      assert.equal(c.longueurAllee,0)
      assert.ok(!c.marche)
      continue
    }
    salons++
    c.camera.position.sub(c.centre).applyAxisAngle(c.camera.up,.8).add(c.centre)
    c.camera.lookAt(c.centre)
    c.zoomer(1.37)
    const debut=c.camera.position.clone(),q=c.camera.quaternion.clone()
    const largeur=c.camera.fov
    assert.equal(c.longueurAllee,rame==='m'?7.4:10.4)
    for(let i=0;i<=Math.round(10*c.longueurAllee);i++){
      c.placerAllee(i/10)
      assert.ok(Math.abs(c.distanceAllee-i/10)<1e-8,cle)
      assert.ok(c.camera.position.distanceTo(debut.clone().setX(debut.x+i/10))<1e-8,cle)
      assert.ok(q.angleTo(c.camera.quaternion)<1e-6,cle)
      assert.equal(c.camera.fov,largeur)
      const lien=c.cadrageLibre()
      const d=cadre(rame,espace,0,390,640)
      assert.ok(d.reprendre(lien),cle+' '+lien)
      assert.ok(c.camera.position.distanceTo(d.camera.position)<1e-6,cle)
      assert.ok(c.camera.quaternion.angleTo(d.camera.quaternion)<1e-6,cle)
    }
    c.placerAllee(-2*angles[0].eye[0])
    c.placerAllee(-c.departAllee.x+1e-7)
    assert.ok(!c.cadrageLibre().includes('e-'))
    const nul=cadre(rame,espace,0,390,640)
    assert.ok(nul.reprendre(c.cadrageLibre()))
    for(const [x,y,z] of [[-.007,0,0],[1,.01,0],[2,0,.01],[c.longueurAllee+.007,0,0]]){
      const o=c.departAllee
      const faux=[o.x+x,o.y+y,o.z+z,...c.cadrageLibre().split(',').slice(3)]
      assert.equal(nul.reprendre(faux.join(',')),false,cle)
    }
    c.placerAllee(Infinity)
    c.placerAllee(200)
    assert.ok(Math.abs(c.distanceAllee-c.longueurAllee)<1e-7)
    c.placerAllee(-42)
    assert.equal(c.distanceAllee,0)
    for(let i=1;i<angles.length;i++){
      c.aller('siege',i,1,0)
      c.marcher()
      assert.equal(c.longueurAllee,0)
      assert.equal(c.marche,null)
    }
  }
  assert.equal(salons,16)
})

test('Aller-retour continu, accélération bornée et arrêt à la dernière rangée',()=>{
  for(const id of ['m','duplex']){
    for(const fps of [25,50,60,120]){
      const c=cadre(id,'salon-2',0,1440,615)
      const debut=c.camera.position.clone()
      const n=c.longueurAllee
      const attendu=Math.ceil(fps*(n/1.05+.48))
      for(const aller of [true,false]){
        c.marcher()
        let x=c.distanceAllee,v=0,t=0,enCours=true
        while(enCours){
          enCours=c.actualiser(t*1000/fps)
          const suivant=(aller?1:-1)*fps*(c.distanceAllee-x)
          assert.ok(suivant>=-1e-9&&suivant<=1.05001)
          assert.ok(Math.abs(suivant-v)*fps<3.3)
          x=c.distanceAllee
          v=suivant
          assert.ok(t++<=attendu+1)
        }
        assert.equal(t,attendu+1)
        assert.ok(Math.abs(c.distanceAllee-(aller?n:0))<1e-6)
      }
      assert.ok(c.camera.position.distanceTo(debut)<1e-7)
      c.marcher()
      c.actualiser(0)
      c.actualiser(60000)
      assert.ok(c.distanceAllee<.004)
      c.aller('siege',3,1,0)
      assert.equal(c.marche,null)
    }
  }
})
