// Le contrôle de sujet ne requiert ni WebGL ni MediaRecorder.
import assert from 'node:assert/strict'
import test from 'node:test'
import {sujetExact} from '../vitrine/studio/clip.mjs'
import {anciennes,etapes,mondes} from '../vitrine/studio/chronologie.mjs'

const trio=['duplex','m','atlantique']
function plateau(mode,modele){
  const sujet={mode,modele,decor:'studio'}
  const studio={dataset:{...sujet}}
  const liste=modele==='trio'?trio:[modele]
  // Les deux livrées de la 361 peuvent être chargées simultanément.
  const rames=new Map(etapes.map(({id})=>[id,{groupe:{visible:liste.includes(id)}}]))
  const scene={modele,liste,rames,decor:'studio'}
  return {studio,scene,verifier:()=>sujetExact(sujet,studio,scene)}
}

test('Filmer conserve le sujet lorsque seul le décor change',()=>{
  for(const {id} of etapes){
    for(const mode of ['historique','inoui']){
      const {studio,scene,verifier}=plateau(mode,id)
      const valide=mode==='historique'||!anciennes.includes(id)
      for(const monde of mondes){
        studio.dataset.decor=scene.decor=monde
        assert.equal(verifier(),valide)
      }
      scene.decor='foret'
      assert(!verifier())
    }
  }
})

test('Un chargement tardif ne peut pas substituer une rame ou en superposer deux',()=>{
  for(const choix of anciennes){
    const {studio,scene,verifier}=plateau('historique',choix)
    const autre=choix==='patrick'?'argent':'atlantique'
    assert(verifier())
    scene.rames.get(autre).groupe.visible=true
    assert(!verifier())
    scene.rames.get(choix).groupe.visible=false
    assert(!verifier())
    scene.modele=studio.dataset.modele=autre
    assert(!verifier())
  }
})

test('Le trio est réservé à INOUI. Une prise est liée à sa collection de départ',()=>{
  assert(!plateau('historique','trio').verifier())
  const {scene,verifier}=plateau('inoui','trio')
  assert(verifier())
  scene.rames.get('m').groupe.visible=false
  assert(!verifier())
  scene.rames.get('patrick').groupe.visible=true
  assert(!verifier())
  const m=plateau('historique','m')
  m.studio.dataset.mode='inoui'
  assert(!m.verifier())
})
