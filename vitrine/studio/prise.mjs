const types=['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp8','video/webm']

function compatible(type){
  return globalThis.MediaRecorder?.isTypeSupported?.(type)
}

export function format(canvas){
  return typeof canvas?.captureStream==='function' ? types.find(compatible)||'' : ''
}

export function filmer(canvas,mime=format(canvas)){
  if(!mime||canvas.width<2||canvas.height<2)throw new Error('Capture vidéo indisponible.')
  const flux=canvas.captureStream(30)
  const liberer=()=>flux.getTracks().forEach(piste=>piste.stop())
  const piste=flux.getVideoTracks()[0]
  if(!piste){liberer();throw new Error('Aucune piste vidéo.')}
  // Certains navigateurs annoncent un codec que leur encodeur refuse au démarrage.
  const videoBitsPerSecond=Math.min(16e6,Math.max(4e6,canvas.width*canvas.height*5))
  let prise,erreur
  for(const type of new Set([mime,...types])){
    try{
      if(!compatible(type))continue
      const candidat=new MediaRecorder(flux,{mimeType:type,videoBitsPerSecond})
      candidat.start()
      prise=candidat
      break
    }catch(e){erreur=e}
  }
  if(!prise){liberer();throw erreur||new Error('Aucun format vidéo compatible.')}

  let arreter
  const fini=new Promise((resolve,reject)=>{
    const morceaux=[]
    let demande=false,termine=false,delai
    function terminer(err){
      if(termine)return
      termine=true
      clearTimeout(delai)
      canvas.removeEventListener('webglcontextlost',interrompre)
      piste.removeEventListener('ended',interrompre)
      prise.ondataavailable=prise.onstop=prise.onerror=null
      liberer()
      if(err)return reject(err)
      if(!morceaux.length)return reject(new Error('La prise est vide.'))
      try{
        const type=morceaux[0].type||prise.mimeType
        const extension=type.startsWith('video/mp4')?'mp4':'webm'
        resolve({blob:new Blob(morceaux,{type}),extension})
      }catch(e){reject(e)}
    }
    function interrompre(){terminer(new Error('La capture vidéo a été interrompue.'))}
    canvas.addEventListener('webglcontextlost',interrompre)
    piste.addEventListener('ended',interrompre)
    prise.ondataavailable=e=>{if(e.data?.size)morceaux.push(e.data)}
    prise.onerror=e=>terminer(e.error||new Error('Échec de l’encodage vidéo.'))
    prise.onstop=()=>demande?terminer():interrompre()
    arreter=()=>{
      if(demande||termine)return
      demande=true
      // Attendre le dernier dataavailable avant de libérer la piste.
      delai=setTimeout(interrompre,10000)
      try{prise.stop()}catch(e){terminer(e)}
    }
  })
  return {arreter,fini}
}
