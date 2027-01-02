import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {depuisTirage,tirageProche} from '../vitrine/correspondances.mjs'

const lire=nom=>JSON.parse(readFileSync(new URL('../vitrine/'+nom+'.json',import.meta.url)))
const rames=lire('collection'),vues=lire('objectifs')

test('Les 130 tirages à bord retrouvent leur cadrage et leur étage dans la visite',()=>{
  let n=0
  for(const rame of Object.values(rames)){
    for(const photo of rame.images.filter(p=>p.region==='à bord')){
      const [espace,vue]=depuisTirage(rame,photo.cle)
      assert.ok(vues[rame.id+'-'+espace][vue],photo.file)
      if(photo.cle==='bord-carre'||photo.cle==='bord-table')
        assert.equal(espace.includes('bas'),rame.decks===2,photo.file)
      if(rame.id==='m'&&photo.cle==='bord-pause')assert.equal(vue,7)
      if(rame.id==='m'&&photo.cle==='bord-bar')assert.equal(vue,6)
      assert.equal(tirageProche(rame,espace,vue,photo.amb==='soir'),photo)
      n++
    }
  }
  assert.equal(n,130)
})

test('Sans WebGL les 231 cadrages gardent la rame, la classe, le niveau et la lumière',()=>{
  let n=0
  for(const [id,angles] of Object.entries(vues)){
    const [nom,...reste]=id.split('-'),rame=rames[nom],espace=reste.join('-')
    for(const i of angles.keys())for(const soir of [true,false]){
      const photo=tirageProche(rame,espace,i,soir)
      assert.ok(rame.images.includes(photo),id)
      assert.equal(photo.amb,soir?'soir':'jour')
      assert.equal(depuisTirage(rame,photo.cle)[0],espace.replace('fauteuil','salon'))
      n++
    }
  }
  assert.equal(n,462)
  assert.equal(tirageProche(rames.m,'',0,false),null)
})
