import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import test from 'node:test'
import {profil} from '../vitrine/silhouettes.mjs'

const base=new URL('../vitrine/',import.meta.url)
const rames=JSON.parse(readFileSync(new URL('collection.json',base)))
const hooks=registerHooks({
  resolve(id,ctx,suite){
    if(id==='three')return suite(new URL('three/three.module.min.js',base).href,ctx)
    if(id.startsWith('three/addons/'))return suite(new URL(id.replace('three/addons/','three/'),base).href,ctx)
    return suite(id,ctx)
  }
})
const {Cadre}=await import(new URL('cadre.mjs',base))
hooks.deregister()

// Centres des baies dans le repère du profil, en mètres à partir de la voiture 3.
const bar={
  atlantique:{porte:97.165,grandes:[3.315,5.482],doubles:[7.649,9.816,11.983,14.15]},
  reseau:{porte:84.325,grandes:[13.218,15.385],doubles:[4.55,6.717,8.884,11.051]}
}
test('La voiture-bar des rames à un niveau présente ses grandes baies du côté des dix sièges',()=>{
  for(const [id,attendu] of Object.entries(bar)){
    const rame=rames[id],c=rame.caisses[3]
    assert.equal(c.porte,attendu.porte,id)
    const dessin=profil(rame,4).split('data-position="4"')[1].split('</svg>')[0]
    assert.match(dessin,/aria-pressed="true" aria-label="Voiture 4, Le Bar"/)
    // Dans le tracé arrondi, le premier segment horizontal est centré sur la baie.
    const inverse=dessin.includes('scale(-1 1)')
    const baies=[...dessin.matchAll(/M([\d.]+) [\d.]+h([\d.]+)q/g)]
    const centres=largeur=>baies.filter(m=>+m[2]===largeur).map(m=>{
      const x=+m[1]+largeur/2
      return Number((inverse?c.length-x:x).toFixed(3))
    }).sort((a,b)=>a-b)
    assert.deepEqual(centres(1.408),attendu.grandes,id)
    assert.deepEqual(centres(1.398),attendu.doubles,id+' haut')
    assert.deepEqual(centres(1.374),attendu.doubles,id+' bas')
    const axe=c.porte-c.x
    assert.deepEqual(centres(.979),[Number(axe.toFixed(3))],id+' accès')
    assert.deepEqual(centres(.265),[Number((axe+(id==='atlantique'?.074:-.074)).toFixed(3))],id+' vitre de porte')
  }
})

test('Le lien du bar retrouve la bonne porte sur les deux flancs en changeant de format',()=>{
  function ouvrir(id,cote,w,h){
    const support={style:{},getRootNode(){return this},addEventListener(){},removeEventListener(){}}
    const vue=new Cadre(support,()=>{},()=>{})
    vue.format(w,h)
    vue.topologie(rames[id],'',[])
    vue.aller('porte',4,cote,0)
    return vue
  }
  for(const [id,{porte}] of Object.entries(bar))for(const cote of [-1,1]){
    const large=ouvrir(id,cote,1440,615),mobile=ouvrir(id,cote,390,640)
    const sens=id==='atlantique'?-1:1
    for(const vue of [large,mobile]){
      assert.equal(vue.cote,cote)
      assert.ok(Math.abs(vue.centre.x-(porte+sens*.38))<.001,id)
    }
    const lien=large.cadrageLibre()
    assert.ok(mobile.reprendre(lien))
    assert.equal(mobile.cadrageLibre(),lien)
  }
})
