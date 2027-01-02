import {enregistreur,mixage} from './clip.mjs'
import {pointDeVue,travelling as trajectoire} from './travelling.mjs'
import {dessin} from '../icones.mjs'
import {SceneStudio,cadrage} from './scene.mjs'
import {anciennes,mondes,lireStudio,adresseStudio,disponible,suivant,
        lienRame,rameHistorique,chronologie} from './chronologie.mjs'

const icones={
  github:'<path d="M9 19c-4.1 1.3-4.1-2.1-5.8-2.6M15 22v-3.5c0-1-.1-1.6-.7-2.2 3.2-.4 6.7-1.6 6.7-7.2 0-1.6-.5-2.9-1.5-3.9.2-.6.7-2.2-.1-4-1.4 0-3.1 1-4.3 1.8a17.1 17.1 0 0 0-6.2 0C7.6 2.2 6 1.2 4.6 1.2c-.8 1.8-.3 3.4-.1 4C3.5 6.2 3 7.5 3 9.1c0 5.6 3.5 6.8 6.7 7.2-.6.6-.7 1.2-.7 2.2V22"/>',
  cadre:'<path d="M8 3H4a1 1 0 0 0-1 1v4M16 3h4a1 1 0 0 1 1 1v4M3 16v4a1 1 0 0 0 1 1h4m13-5v4a1 1 0 0 1-1 1h-4"/>',
  fermer:'<path d="m6 6 12 12M6 18 18 6"/>',
  suivant:'<path d="m9 6 6 6-6 6"/>',
  precedent:'<path d="m15 6-6 6 6 6"/>',
  fleche:'<path d="M4 12h16m-7-7 7 7-7 7"/>'
}
const a=el=>el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||el instanceof HTMLSelectElement
function ico(n,t=20){
  if(!icones[n])return dessin(n,t)
  return `<svg aria-hidden="true" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icones[n]}</svg>`
}
const reduit=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
export async function lancer(root,echec){
  const $=s=>root.querySelector(s),tous=s=>[...root.querySelectorAll(s)]
  const aide=$('#st-aide'),charge=$('#st-wait'),raccord=$('#st-raccord')
  const boutons=tous('[data-choix]'),decors=tous('[data-monde]')
  const params=new URLSearchParams(location.search)
  let numero=0,modele='',decor='',film=false,preparation=false,depart,finToast,regard=false,enCours=null,animer
  const entree=lireStudio(params)
  let mode=entree.mode
  const frise=chronologie(root,ico,id=>choisir(id,decor,{mode:'historique',auto:true}))
  frise.montrer(mode,entree.id)
  $('#st-commande').hidden=entree.id!=='trio'
  for(const i of tous('[data-st]'))i.innerHTML=ico(i.dataset.st,['lecture','retour','fleche'].includes(i.dataset.st)?17:20)
  for(const i of tous('[data-st-src]'))i.src=i.dataset.stSrc
  const appel=fetch(new URL('../collection.json',import.meta.url)).then(r=>r.json())
  const info=await appel
  for(const id of anciennes)info[id]=rameHistorique(id,info)
  function toast(texte,ms=2450){
    const t=$('#st-toast')
    t.textContent=texte;t.hidden=!texte
    clearTimeout(finToast)
    if(texte)finToast=setTimeout(()=>{t.hidden=true},ms)
  }
  function masquer(b){
    regard=b
    root.classList.toggle('st-discret',b)
    for(const n of tous('.st-affichage'))n.inert=b
    toast('')
  }
  function differer(suite){
    if(!enCours)return
    enCours.suite=suite
    $('.st-phase').textContent=suite==='filmer'?'Préparation de la prise':suite==='tour'?'Préparation du travelling':enCours.titre
    if(suite)charge.hidden=false
  }
  function pauseChronologie(){
    frise.pause()
    // La flèche de lecture peut avoir lancé une maquette encore en transit.
    // Une pause garde à l’écran la rame que l’utilisateur regarde.
    if(enCours?.auto){numero++;charge.hidden=true;enCours=null}
  }
  function arreter(auto=false){
    if(!auto)pauseChronologie()
    differer(null)
    const enPrise=scene.prise
    if(preparation){preparation=false;numero++}
    prise.terminer();mixeur.fermer()
    const etait=film
    if(film||enPrise){
      film=false;scene.film=null;scene.orbite.enabled=true;scene.manuel=true
      if(enPrise){scene.prise=false;scene.taille();afficher()}
      scene.demande()
    }
    if(regard)masquer(false)
    return etait
  }
  function repere(){
    if(modele!=='trio'||regard)return
    const minimal=scene.w<=510
    const places=boutons.map(b=>({...scene.projection(b.dataset.choix),b})).sort((a,b)=>a.x-b.x)
    const haut=$('#st-haut').getBoundingClientRect().bottom+14
    const bas=$('#st-bas').getBoundingClientRect().top-50
    const r=places.map(p=>p.b.offsetWidth/2+5)
    let suite=-1
    for(const [i,p]of places.entries()){
      const x=Math.min(scene.w-r[i]-3,Math.max(p.x,suite+r[i],r[i]+3))
      const y=Math.min(bas,Math.max(haut,p.y+(minimal?12:19)))
      // Conserver les fractions de pixel projetées par la caméra. Arrondir au pixel
      // CSS décale les libellés de plusieurs pixels physiques sur écran dense.
      p.b.style.transform=`translate3d(${x}px,${y}px,0) translateX(-50%)`
      const ok=p.visible&&Math.abs(x-p.x)<64&&p.y<bas+57&&p.y>haut-36&&x-r[i]>suite-2&&bas>haut
      p.b.style.visibility=ok?'visible':'hidden'
      if(ok)suite=x+r[i]
    }
  }
  function changement(quoi){
    if(quoi==='image')repere()
    if(quoi==='toucher'){
      pauseChronologie()
      if(film||enCours?.suite)arreter()
      couper()
    }
    if(quoi==='perte'){arreter();echec(new Error('Le contexte WebGL a été perdu'))}
  }
  const scene=new SceneStudio($('#st-scene'),info,changement)
  const prise=enregistreur(root,scene,arreter,toast)
  const mixeur=mixage(root,scene,nom=>{
    decor=nom
    root.dataset.decor=nom
    prise.lieu(nom)
  })
  // Les gestes suivants portent sur la dernière demande, même si sa maquette
  // ou son panorama est encore en téléchargement.
  const souhaite=()=>enCours??{id:modele,monde:decor,mode}
  function afficher(changerMode=false){
    const trio=modele==='trio', r=trio?info.m:info[modele]
    root.classList.toggle('trio',trio)
    root.dataset.modele=modele;root.dataset.decor=decor
    $('#st-titre').textContent=trio?'Les trois rames':r.name
    frise.montrer(mode,modele)
    const ref=modele==='patrick'?'TGV Sud-Est':modele==='argent'?'Gris et bleu':mode==='historique'?'INOUI':''
    $('#st-ref').textContent=trio?'Choisissez une motrice':ref?ref+' · Rame '+r.number:'Rame '+r.number+' · '+r.cars+' voitures'
    $('#st-commande').hidden=!trio
    for(const b of decors)b.setAttribute('aria-pressed',String(b.dataset.monde===decor))
    for(const b of tous('[data-page-st]'))b.href=lienRame(modele,b.dataset.pageSt,decor)
    const u=adresseStudio(location.href,{mode,id:modele,monde:decor})
    // Changer de collection crée un retour navigateur. Parcourir la frise
    // garde une seule entrée, avec la rame et le décor choisis.
    if(changerMode)history.pushState(null,'',u)
    else history.replaceState(null,'',u)
  }
  function couper(){
    if(!animer)return
    animer.onfinish=null
    animer.cancel();animer=null
    raccord.hidden=true;raccord.width=1;raccord.height=1
  }
  function instantane(){
    if(!modele||reduit()||scene.perte)return false
    scene.tracer()
    raccord.width=scene.canvas.width;raccord.height=scene.canvas.height
    const ctx=raccord.getContext('2d')
    ctx.drawImage(scene.canvas,0,0)
    raccord.hidden=false
    return true
  }
  function fondre(){
    animer=raccord.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-in-out'})
    animer.onfinish=couper
  }
  async function choisir(id,monde,{initial=false,mode:cible=souhaite().mode,auto=false,navigation=false}={}){
    if(!disponible(cible,id)||!mondes.includes(monde))return
    if(!auto)pauseChronologie()
    if(id==='trio'&&monde!=='studio')id='m'
    if(mode===cible&&modele===id&&decor===monde&&!enCours){if(!film)scene.recentrer();return}
    if(enCours?.id===id&&enCours.monde===monde&&enCours.mode===cible)return
    arreter(auto)
    const n=++numero
    const titre=initial?'Ouverture du studio':modele!==id?(id==='trio'?'Les trois rames':info[id].name):({foret:'La forêt',alpes:'Les Alpes',studio:'Le studio'}[monde])
    const demande={id,monde,mode:cible,titre,suite:null,auto}
    enCours=demande
    const signal=()=>{if(numero===n)charge.hidden=false}
    const alerte=initial?0:setTimeout(signal,380)
    $('.st-phase').textContent=titre
    toast('')
    function suivi(f){
      if(numero!==n)return
      const pct=Math.min(.99,.06+.94*f)
      $('progress').value=pct;$('.st-taux').textContent=Math.round(pct*100)+' %'
    }
    suivi(0)
    try{
      await scene.preparer(id,monde,suivi)
      if(numero!==n)return
      // Un fondu garde les rails et la rame en place lors d’un changement
      // de décor. Deux nez cadrés sous des angles différents se superposeraient.
      couper()
      const garde=modele===id&&decor!==monde,photo=garde&&instantane()
      const changerMode=mode!==cible&&!initial&&!navigation
      modele=id;decor=monde;mode=cible
      scene.installer(id,monde,garde)
      afficher(changerMode)
      scene.tracer()
      root.classList.add('st-pret')
      if(photo)fondre()
      scene.demande()
    }catch(err){
      if(numero!==n)return
      frise.pause()
      if(initial)throw err
      if(navigation)afficher()
      console.warn(err)
      toast('Ce décor ou cette rame est indisponible. Réessayez dans un instant.')
      return
    }finally{
      if(alerte)clearTimeout(alerte)
      if(numero===n){charge.hidden=true;enCours=null}
      // Une réponse tardive peut finir après le retour au trio.
      if(anciennes.includes(id)&&!anciennes.includes(souhaite().id))scene.libererAnciennes()
    }
    if(demande.suite&&!document.hidden&&!aide.open&&!prise.lecture.open&&!scene.perte)
      return travelling(demande.suite==='filmer')
  }
  async function travelling(filmer=false){
    pauseChronologie()
    if(film||preparation){arreter();return}
    if(!modele)return
    if(enCours){
      const suite=filmer?'filmer':'tour'
      differer(enCours.suite===suite?null:suite)
      return
    }
    couper()
    if(filmer){
      const n=++numero
      const sujet={mode,modele,decor}
      preparation=true;scene.prise=true
      scene.orbite.enabled=false;masquer(true)
      const plusieurs=await mixeur.preparer()
      if(n!==numero||!preparation)return
      preparation=false
      if(document.hidden||scene.perte||!prise.debut(sujet)){arreter();return}
      if(plusieurs)mixeur.ouvrir()
      $('#st-prise').focus({preventScroll:true})
    }
    film=true;masquer(true);scene.orbite.enabled=false
    const origine=pointDeVue(scene)
    scene.manuel=true
    let t0
    scene.film=()=>{
      // Le navigateur peut dater le premier rendu d’avant la préparation des décors
      // sur un appareil lent. Démarrer l’horloge lors de la première image.
      const t=performance.now()
      t0??=t
      const secondes=(t-t0)/1000
      if(filmer)mixeur.avancer(secondes)
      scene.cadrer(trajectoire(origine,modele==='trio',scene.camera.aspect,secondes))
      if(filmer)prise.avancer(t)
    }
    scene.demande()
  }
  function actu(action){
    if(action==='quitter')return prise.lecture.close()
    if(action==='fermer')return aide.close()
    if(action==='aide'){pauseChronologie();differer(null);return aide.showModal()}
    if(!modele)return
    if(action==='defiler')return enCours?.auto?pauseChronologie():frise.basculer()
    if(action==='discret'){pauseChronologie();return masquer(!regard)}
    if(action==='tour'||action==='filmer')return travelling(action==='filmer')
    arreter()
    if(action==='recentrer')return scene.recentrer()
    if(action==='retour')return choisir('trio','studio',{mode:'inoui'})
    if(action==='apres'||action==='avant'){
      const id=suivant(souhaite(),action==='avant'?-1:1)
      if(id)return choisir(id,id==='trio'?'studio':souhaite().monde)
    }
  }
  root.addEventListener('click',ev=>{
    const b=ev.target.closest('button')
    if(b?.dataset.mode){
      if(!modele||souhaite().mode===b.dataset.mode)return
      return b.dataset.mode==='historique'?
        choisir('patrick',souhaite().monde,{mode:'historique'}):
        choisir('trio','studio',{mode:'inoui'})
    }
    if(b?.dataset.jalon&&modele)return choisir(b.dataset.jalon,souhaite().monde,{mode:'historique'})
    if(!b||(!b.dataset.s&&!b.dataset.choix&&!b.dataset.monde))return
    if(b.dataset.monde)choisir(souhaite().id,b.dataset.monde)
    else if(b.dataset.choix)choisir(b.dataset.choix,souhaite().monde,{mode:'inoui'})
    else actu(b.dataset.s)
  })
  const canvas=scene.canvas
  canvas.addEventListener('pointerdown',e=>{
    if(scene.prise){depart=null;return}
    depart=[e.clientX,e.clientY,performance.now(),regard]
    // Arrêter avant que les contrôles ne lisent l'événement. On peut ainsi
    // reprendre la caméra dans le même geste, y compris avec deux doigts.
    if(film)arreter()
    if(!e.isPrimary)depart=null
  },true)
  canvas.addEventListener('pointercancel',()=>{depart=null})
  canvas.addEventListener('wheel',()=>{if(film&&!scene.prise)arreter()},{capture:true,passive:true})
  canvas.addEventListener('pointerup',e=>{
    if(!e.isPrimary||!depart||Math.hypot(e.clientX-depart[0],e.clientY-depart[1])>5||performance.now()-depart[2]>610)return
    if(e.button!==0)return
    if(regard||depart[3]){arreter();return}
    if(modele==='trio'){
      const id=scene.identifier(e.clientX,e.clientY)
      if(id)choisir(id,souhaite().monde,{mode:'inoui'})
    }
  })
  root.addEventListener('keydown',e=>{if(e.key==='Escape'&&aide.open)e.stopPropagation()})
  window.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||a(e.target)||aide.open||prise.lecture.open)return
    if((e.key===' '||e.key==='Enter')&&e.target.closest?.('button,a'))return
    const touche=e.key.toLowerCase(),action=({arrowleft:'avant',arrowright:'apres',r:'recentrer',h:'discret',' ':'tour','?':'aide'})[touche]
    if(e.key==='Escape'){arreter();return}
    if(preparation)return
    if(prise.actif&&touche!==' '){
      if(['1','2','3'].includes(touche)){
        e.preventDefault();mixeur.changer(mondes[Number(touche)-1])
      }
      return
    }
    if(e.target.closest?.('[data-jalon]')&&['home','end'].includes(touche)){
      e.preventDefault()
      return choisir(touche==='home'?'patrick':'m',souhaite().monde,{mode:'historique'})
    }
    if(action){e.preventDefault();actu(action)}
    else if(['1','2','3'].includes(touche))choisir(souhaite().id,mondes[Number(touche)-1])
  })
  window.addEventListener('pageshow',()=>scene.demande())
  window.addEventListener('popstate',()=>{
    if(location.hash&&location.hash!=='#studio')return
    const cible=lireStudio(new URLSearchParams(location.search))
    arreter()
    choisir(cible.id,cible.monde,{mode:cible.mode,navigation:true})
  })
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)return scene.demande()
    pauseChronologie()
    if(preparation||enCours?.suite)arreter()
  })
  await choisir(entree.id,entree.monde,{initial:true})
  if(location.hostname==='127.0.0.1'&&params.has('regie')){
    window.regie={scene,choisir,masquer,arreter,cadrage,afficher}
  }
}
