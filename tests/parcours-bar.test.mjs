// node --test tests/parcours-bar.test.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {adresse,allee,cadrage,champ,chemin,marcher,position,progression,regard,relire,reperes,tour}
  from '../vitrine/parcours-bar.mjs'

const noms=['ensemble','kiosque','office','repas','detail']
const proche=(a,b,epsilon=1e-8)=>assert(Math.abs(a-b)<epsilon,`Écart entre ${a} et ${b}`)
const point=p=>[p.x,p.y,p.z]
const parametres=q=>new URLSearchParams(q)

// Volumes contrôlés sur les triangles de chaque maquette dans test_bars_anciens.py.
function libre(code,p){
  const {x,y,z,site,azimut,focale}=p
  if(code==='patrick')assert(x>=1.48&&x<=6.795&&y>=-1.05&&y<=.10)
  else assert(x>=2.92&&x<=14.98&&y>=-1.01&&y<=(x<10.72 ? .16 : -.48))
  assert(z>=1.38&&z<=1.7)
  assert(Math.abs(site)<Math.PI/2&&Math.abs(azimut)<=Math.PI)
  assert(focale>=15&&focale<=85)
}

for(const [dossier,code,longueur]of [['patrick','patrick',-5],['atlantique','argent',11.9]]){
  const route='histoire/'+dossier+'/bar/'
  const url='https://connected-mate.github.io/tgv-3d/'+route
  const html=readFileSync(new URL('../'+route+'index.html',import.meta.url),'utf8')
  const config=JSON.parse(html.match(/<script [^>]*id="parcours"[^>]*>([^<]+)<\/script>/)[1])
  const {allee:d,prises}=config
  const origine=regard(prises.ensemble)

  test(code+' — les cinq prises gardent leur point de vue du téléphone au grand écran',()=>{
    assert.equal(config.code,code)
    assert.deepEqual(Object.keys(prises),noms)
    assert.deepEqual(Object.keys(config.legendes),noms)
    for(const ratio of [390/844,3/4,1,16/9,21/9]){
      const vues=reperes(code,prises,ratio)
      for(const nom of noms){
        const p=regard(vues[nom])
        libre(code,p)
        assert.deepEqual(point(p),prises[nom][0])
        if(ratio>=16/9){
          if(nom==='detail'){
            const q=regard(prises[nom])
            proche(p.focale,code==='argent'?38.4:31.5)
            proche(p.azimut,q.azimut)
            proche(p.site,q.site-(code==='argent'?.012:.027))
            assert(p.focale<q.focale)
          }else assert.deepEqual(p,regard(prises[nom]))
        }
        assert(champ(15,ratio)<=93)
        assert(champ(15,ratio)>champ(p.focale,ratio))
        assert(champ(p.focale,ratio)>champ(85,ratio))
        assert(champ(85,ratio)>0)
      }
    }
  })

  test(code+' — les commandes du gros plan dégagent les titres et les prix',()=>{
    const limites=code==='patrick'
      ?[[4.59,1.12,1.459],[4.99,1.124,1.468],[4.587,.982,1.149]]
      :[[10.905,.818,1.737],[10.905,.818,1.22]]
    for(const [w,h,haut,bas]of [[390,844,145,615],[631,610,152,377],
      [900,660,92,501],[950,581,101,431],[844,390,69,316],[1440,900,110,742],[2800,840,115,600]]){
      const ratio=w/h
      const vues=reperes(code,prises,ratio,[haut/h,bas/h]),p=regard(vues.detail)
      libre(code,p)
      assert.deepEqual(point(p),prises.detail[0])
      assert.deepEqual(vues.ensemble,reperes(code,prises,ratio).ensemble)
      const f=h/2/Math.tan(champ(p.focale,ratio)*Math.PI/360)
      for(const [x,y,z]of limites){
        const d=(x-p.x)*Math.cos(p.azimut)+(y-p.y)*Math.sin(p.azimut)
        const ligne=h/2-f*Math.tan(Math.atan2(z-p.z,d)-p.site)
        assert(ligne>=haut&&ligne<=bas,`${w} × ${h}, ligne ${ligne}`)
      }
    }
  })

  test(code+' — chaque cran du curseur suit le passage et conserve la direction du regard',()=>{
    proche(d.fin-d.debut,longueur)
    for(let i=-1;i<=1001;i++){
      const t=i/1000,p=marcher(code,d,origine,t)
      libre(code,p)
      assert.deepEqual(point(p),allee(d,t))
      proche(progression(d,p),Math.min(1,Math.max(0,t)))
      proche(p.azimut,origine.azimut)
      proche(p.site,origine.site)
      proche(p.z,d.z)
      if(code==='patrick')proche(p.y,-.5185)
      else if(p.x<=10.40)proche(p.y,-.502)
      else if(p.x>=11.13)proche(p.y,-.684)
      else assert(p.y<-.502&&p.y>-.684)
    }
  })

  test(code+' — les trajets sont réversibles, sans recul ni tour inutile',()=>{
    // Un pivot manuel de part et d’autre de ±π ne doit pas faire faire un tour entier.
    const gauche={...origine,azimut:Math.PI-.03},droite={...origine,azimut:-Math.PI+.03}
    proche(Math.abs(chemin(code,d,gauche,droite,.5).azimut),Math.PI)
    for(const ratio of [390/844,16/9]){
      const poses=Object.values(reperes(code,prises,ratio)).map(regard)
      for(const a of poses)for(const b of poses){
        const sens=Math.sign(b.x-a.x)
        assert.equal(cadrage(chemin(code,d,a,b,-1)),cadrage(a))
        assert.equal(cadrage(chemin(code,d,a,b,2)),cadrage(b))
        let dernier=a,angle=0
        for(let i=1;i<=80;i++){
          const u=i/80,p=chemin(code,d,a,b,u),inverse=chemin(code,d,b,a,1-u)
          libre(code,p)
          assert((p.x-dernier.x)*sens>=-1e-10)
          for(const k of ['x','y','z','focale','site'])proche(p[k],inverse[k])
          proche(tour(p.azimut-inverse.azimut),0)
          angle+=Math.abs(tour(p.azimut-dernier.azimut))
          dernier=p
        }
        proche(angle,Math.abs(tour(b.azimut-a.azimut)))
      }
    }
  })

  test(code+' — le lien restitue la vue, le décor et les cadrages libres, sans paramètres périmés',()=>{
    for(const decor of ['alpes','foret','inconnu'])for(const vue of noms){
      const source=url+'?vue=absente&mode=photo&camera=0&decor='+decor+'#fichiers'
      const pose=regard(prises[vue])
      const perso=position(code,{...marcher(code,d,pose,.647),azimut:pose.azimut+3.1,focale:53.8})
      for(const photo of [true,false])for(const cible of [pose,perso]){
        const u=adresse(source,vue,cible,photo,prises)
        const etat=relire(code,u.searchParams,prises)
        assert.equal(u.hash,'')
        assert.equal(u.searchParams.get('decor'),decor==='inconnu'?null:decor)
        assert.equal(u.searchParams.get('vue'),vue==='ensemble'?null:vue)
        assert.equal(u.searchParams.has('camera'),!photo&&cible===perso)
        assert.equal(etat.vue,vue)
        assert.equal(etat.photo,photo)
        assert.equal(cadrage(etat.pose),cadrage(photo?pose:cible))
        assert.equal(adresse(u,vue,etat.pose,photo,prises).href,u.href)
      }
    }
  })

  test(code+' — une adresse invalide ne doit jamais envoyer la caméra derrière le guichet',()=>{
    for(const vue of ['constructor','__proto__','inconnue']){
      for(const camera of ['','0,0,1.5,0,0','0,0,1.5,0,0,22,0','9,0,1.5,NaN,0,22',
        '2,0,1.6,0,0,1e2','3'.repeat(112)+',0,1.6,0,0,22']){
        assert.deepEqual(relire(code,parametres({vue,camera}),prises),{vue:'ensemble',photo:false,pose:origine})
      }
    }
    for(const x of [-99,10.3,10.72,14.9,99])for(const n of [-99,99]){
      const camera=[x,n,n,n,n,n].join(',')
      const p=relire(code,parametres({camera}),prises).pose
      libre(code,p)
      proche(p.focale,n>0?85:15)
      proche(p.azimut,tour(n))
      const photo=relire(code,parametres({camera,mode:'photo',vue:'repas'}),prises)
      assert.deepEqual(photo.pose,regard(prises.repas))
    }
  })
}
