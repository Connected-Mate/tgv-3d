// Le studio présente tous les véhicules dans le repère longitudinal de la rame.
// Replacer le poli de chaque roue dans son repère propre après la fusion des pièces.
import * as T from 'three'
import {essieux} from '../assise.mjs'

export function calerEssieux(groupe,fiche){
  const axes=essieux(fiche)
  if(groupe.userData.roulage)return groupe
  for(const o of groupe.children){
    const m=o.material
    if(!/^(Jante|Disque$|Frette$)/.test(m?.name))continue
    const p=o.geometry.attributes.position
    const centres=new Float32Array(p.count)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)
      const centre=axes.find(a=>Math.abs(x-a)<.5)
      if(!Number.isFinite(centre))throw new Error('Repère d’essieu absent en '+x)
      centres[i]=centre
    }
    o.geometry.setAttribute('axeEssieu',new T.BufferAttribute(centres,1))
    const initial=m.onBeforeCompile,cle=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>cle+'-essieu-studio'
    m.onBeforeCompile=function(code,r){
      initial.call(this,code,r)
      code.vertexShader='attribute float axeEssieu;\n'+code.vertexShader.replace(
        'pointBandage=position;','pointBandage=position-vec3(axeEssieu,.452,0.);')
    }
  }
  groupe.userData.roulage=true
  return groupe
}
