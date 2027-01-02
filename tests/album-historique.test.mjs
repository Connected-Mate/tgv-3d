import assert from 'node:assert/strict'
import test from 'node:test'
import {tiragesHistoriques,cadrerTirage} from '../vitrine/album-historique.mjs'

const repos={zoom:1,x:0,y:0}
const codes=['avant','face','cabine','profil','raccord','porte','bar','nuit']
const proche=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} et ${b} diffèrent`)

test('Chaque album ne présente que les huit tirages de la rame choisie',()=>{
  for(const id of ['patrick','argent']){
    const vues=tiragesHistoriques(id)
    assert.deepEqual(vues.map(v=>v.code),codes)
    for(const {code,apercu,original,titre,description} of vues){
      assert.equal(apercu,new URL(`../vitrine/memoire/${id}/${code}.webp`,import.meta.url).href)
      assert.equal(original,new URL(`../historique/photos/${id}/${code}.webp`,import.meta.url).href)
      assert.ok(titre&&description)
    }
  }
  for(const id of ['m','atlantique','duplex','reseau','oceane','../patrick',''])assert.throws(()=>tiragesHistoriques(id),RangeError)
})

test('Le cadre au repos laisse voir tout le tirage sur chaque format',()=>{
  for(const [l,h] of [[320,410],[393,652],[640,225],[1280,720],[1710,721],[3840,2160]]){
    const vue=cadrerTirage(l,h,repos,1)
    proche(vue.largeur/vue.hauteur,16/9)
    assert.ok(vue.largeur<=l&&vue.hauteur<=h)
    assert.ok(vue.largeur===l||vue.hauteur===h)
    proche(vue.x,0);proche(vue.y,0)
    for(const sens of [-1,1]){
      const bord=cadrerTirage(l,h,vue,12,0,0,sens*1e5,sens*1e5)
      assert.equal(bord.zoom,8)
      proche(bord.x*sens,(8*vue.largeur-l)/2)
      proche(bord.y*sens,(8*vue.hauteur-h)/2)
      const retour=cadrerTirage(l,h,bord,.125,31,-16)
      assert.equal(retour.zoom,1)
      proche(retour.x,0);proche(retour.y,0)
    }
  }
})

test('La molette conserve le détail sous le pointeur et le pincement suit les doigts',()=>{
  const p={x:200,y:-70}
  const a=cadrerTirage(960,540,repos,2,p.x,p.y)
  proche((p.x-a.x)/a.zoom,p.x)
  proche((p.y-a.y)/a.zoom,p.y)
  const b=cadrerTirage(960,540,a,3.8,p.x,p.y,19,-37)
  proche((p.x+19-b.x)/b.zoom,p.x)
  proche((p.y-37-b.y)/b.zoom,p.y)
})

test('En portrait, le glissement vertical attend que le zoom remplisse la hauteur',()=>{
  const a=cadrerTirage(360,650,repos,2,0,0,200,200)
  proche(a.y,0);proche(a.x,180)
  const b=cadrerTirage(360,650,a,4,0,0,0,280)
  proche(b.y,80)
})
