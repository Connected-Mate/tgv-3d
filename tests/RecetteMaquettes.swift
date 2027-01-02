// macOS 13+, avec la vitrine déjà servie sur la boucle locale. Exécution sous zsh
// (set -eu; d=$(mktemp -d); trap 'rm -rf -- "$d"' EXIT
//  swiftc -j 1 -parse-as-library -module-cache-path "$d/modules" RecetteMaquettes.swift -o "$d/recette"
//  TMPDIR="$d/" "$d/recette" "http://127.0.0.1:8000/")
// Le format téléphone teste la mise en page WebKit à largeur réduite sur Mac.
// Ajouter --historique pour ne parcourir que la frise et les deux voitures-bars.
import AppKit
import WebKit

struct Echec: Error, CustomStringConvertible {
    let description: String
    init(_ texte: String) { description = texte }
}

@main @MainActor
final class RecetteMaquettes: NSObject, WKNavigationDelegate {
    private var vue: WKWebView?
    private var panneau: NSPanel?
    private var charge = false
    private var panne: Error?
    private var etape = "configuration"
    private var dossier: URL?
    private var racine: URL!
    private var partiel = false
    private var historiqueSeul = false

    static func main() {
        let args = CommandLine.arguments
        guard args.count == 2 || (args.count == 3 && ["--partiel", "--historique"].contains(args[2])),
              let port = URLComponents(string: args[1])?.port,
              (1...65535).contains(port),
              let url = URL(string: "http://127.0.0.1:\(port)/"),
              [url.absoluteString, String(url.absoluteString.dropLast())].contains(args[1])
        else {
            print("Usage · recette http://127.0.0.1:PORT/ [--partiel | --historique]")
            exit(2)
        }
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let essai = RecetteMaquettes()
        essai.racine = url
        essai.partiel = args.last == "--partiel"
        essai.historiqueSeul = args.last == "--historique"
        // Ce délai reste actif même si un appel asynchrone WebKit ne répond plus.
        DispatchQueue.main.asyncAfter(deadline: .now() + 600) {
            essai.terminer(Echec("Limite globale de 10 minutes atteinte"))
        }
        Task { @MainActor in
            do {
                try await essai.parcours()
                essai.terminer(nil)
            } catch { essai.terminer(error) }
        }
        app.run()
    }

    private func fermer() {
        vue?.navigationDelegate = nil
        vue?.stopLoading()
        panneau?.contentView = nil
        vue = nil
        panneau?.orderOut(nil)
        panneau?.close()
        panneau = nil
    }

    private func terminer(_ erreur: Error?) -> Never {
        fermer()
        if let dossier {
            do { try FileManager.default.removeItem(at: dossier) }
            catch { print("Échec du nettoyage · \(error)"); exit(1) }
        }
        if let erreur { print("Échec WebKit · \(etape) · \(erreur)"); exit(1) }
        print(historiqueSeul
            ? "WebKit validé · 2 rames historiques × 2 formats · portes, voitures-bars, parcours et photos"
            : "WebKit validé · 2 rames historiques et 5 INOUI × 2 formats · portes, bars, cabines, profils, albums et fichiers")
        exit(0)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        let url = action.request.url
        let locale = url?.scheme == "http" && url?.host == "127.0.0.1" && url?.port == racine.port
        guard locale, action.targetFrame?.isMainFrame == true, !action.shouldPerformDownload else {
            panne = Echec("Navigation non autorisée")
            return .cancel
        }
        return .allow
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { charge = false }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { charge = true }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { panne = error }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { panne = error }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { panne = Echec("Processus WebKit interrompu") }

    private func parcours() async throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        dossier = dir
        let regles = #"""
        [{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},
         {"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}},
         {"trigger":{"url-filter":"^http://127[.]0[.]0[.]1:\#(racine.port!)/"},"action":{"type":"ignore-previous-rules"}}]
        """#
        guard let filtre = try await WKContentRuleListStore(url: dir).compileContentRuleList(
            forIdentifier: "local", encodedContentRuleList: regles
        ) else { throw Echec("Filtre local indisponible") }

        for (nom, largeur, hauteur) in [("bureau", 1440, 900), ("téléphone", 390, 844)] {
            etape = nom + " · chargement"
            let cadre = CGRect(x: 0, y: 0, width: largeur, height: hauteur)
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.userContentController.add(filtre)
            config.userContentController.addUserScript(WKUserScript(
                source: Self.sonde, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            let fenetre = NSPanel(contentRect: cadre, styleMask: [.borderless, .nonactivatingPanel],
                                  backing: .buffered, defer: false)
            panneau = fenetre
            defer { fermer() }
            fenetre.isReleasedWhenClosed = false
            fenetre.ignoresMouseEvents = true
            fenetre.hidesOnDeactivate = false
            fenetre.alphaValue = 0.001
            fenetre.hasShadow = false
            let web = WKWebView(frame: cadre, configuration: config)
            vue = web
            web.navigationDelegate = self
            fenetre.contentView = web
            fenetre.orderBack(nil)
            charge = false
            web.load(URLRequest(url: racine))
            try await verifier("innerWidth === \(largeur) && innerHeight === \(hauteur)")
            try await historique(nom)
            if historiqueSeul { continue }
            try await studio(nom)
            try await verifier("""
                document.querySelectorAll('#rames [data-rame]').length === 5 &&
                modele('m','depart','0.000')
                """)
            for id in ["m", "oceane", "duplex", "reseau", "atlantique"] {
                try await visiter(nom, id)
                print("OK · \(nom) · \(id)")
                fflush(stdout)
            }
        }
    }

    private func historique(_ format: String) async throws {
        etape = format + " · passage d’INOUI à la frise"
        try await verifier("""
            q('#studio.st-pret[data-mode=inoui][data-modele=trio]') &&
            cliquer('.st-modes [data-mode=historique]')
            """)
        try await verifier("""
            q('#studio.st-pret[data-mode=historique][data-modele=patrick]') &&
            param('mode')==='historique' && param('modele')==='patrick' &&
            q('[data-jalon=patrick][aria-pressed=true]') && q('#st-raccord[hidden]') &&
            Array.from(document.querySelectorAll('[data-jalon] time')).map(e=>e.textContent).join() ===
            '1981,1989,1992,1996,2016,2021,2026' && cliquer('[data-page-st=volume]')
            """)
        for id in ["patrick", "argent"] {
            etape = format + " · \(id) · accès et marchepieds"
            if id == "argent" { try await verifier("cliquer('[data-ancien=argent]')") }
            try await verifier("""
                location.hash === '#patrimoine' && param('modele') === '\(id)' &&
                q('#ph-volume[data-modele=\(id)][aria-busy=false] canvas[data-mouvement=non]') &&
                q('[data-ancien=\(id)][aria-pressed=true]') && cliquer('[data-ph=ouvrir]')
                """)
            try await verifier("""
                q('#ph-volume canvas[data-pose=porte][data-mouvement=non][data-porte="2.400"]') &&
                param('portes') === 'ouvertes' && cliquer('[data-ph=ouvrir]')
                """)
            try await verifier("q('#ph-volume canvas[data-mouvement=non][data-porte=\"0.000\"]') && !param('portes')")
            try await voitureBar(format, id)
        }
        etape = format + " · retour à la frise puis au trio"
        try await verifier("cliquer('#patrimoine .ph-retour')")
        try await verifier("""
            q('#studio.st-pret[data-mode=historique][data-modele=argent]') &&
            q('[data-jalon=argent][aria-pressed=true]') && q('#st-raccord[hidden]') &&
            cliquer('.st-modes [data-mode=inoui]')
            """)
        try await verifier("""
            q('#studio.st-pret[data-mode=inoui][data-modele=trio]') && q('#st-raccord[hidden]') &&
            !param('mode') && !param('modele')
            """)
        print("OK · \(format) · frise, Patrick et Atlantique, ouverture et fermeture, retour au trio")
        fflush(stdout)
    }

    // Événements envoyés seulement à la fenêtre de test, sans déplacer le pointeur du Mac.
    private func tourner() async throws {
        guard let web = vue, let fenetre = panneau else { throw Echec("Fenêtre WebKit introuvable") }
        for i in 0...5 {
            let type: NSEvent.EventType = i == 0 ? .leftMouseDown : i == 5 ? .leftMouseUp : .leftMouseDragged
            let dx = CGFloat(min(i, 4)) * 20
            let point = CGPoint(x: web.bounds.midX - 40 + dx, y: web.bounds.midY + dx / 4)
            guard let ev = NSEvent.mouseEvent(with: type, location: web.convert(point, to: nil),
                modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: fenetre.windowNumber,
                context: nil, eventNumber: i, clickCount: 1, pressure: i == 5 ? 0 : 1)
            else { throw Echec("Événement souris indisponible") }
            fenetre.sendEvent(ev)
            try await Task.sleep(for: .milliseconds(38))
        }
    }

    private func voitureBar(_ format: String, _ id: String) async throws {
        let prefixe = "\(format) · bar \(id) · "
        let serie = id == "patrick" ? id : "atlantique"
        let toile = "#regard canvas"
        let volume = """
            location.pathname === '/histoire/\(serie)/bar/' &&
            q('[data-periode=\(id)][aria-current=page]') && q('[data-mode=volume][aria-pressed=true]') &&
            q('#deplacement:not([hidden])') && q('#tirage[hidden]') &&
            q('#regard:not([aria-busy]) canvas:not([hidden])')?.getContext('webgl2')?.isContextLost() === false
            """
        etape = prefixe + "accès"
        if id == "patrick" {
            try await verifier("cliquer('[data-caisse=\"4\"]')")
            try await verifier("param('voiture')==='4' && cliquer('#patrimoine .ph-entree')")
        } else {
            try await verifier("cliquer('#patrimoine .ph-retour')")
            try await verifier("""
                q('#studio.st-pret[data-mode=historique][data-modele=\(id)]') &&
                q('#st-raccord[hidden]') && cliquer('[data-page-st=bord]')
                """)
        }
        try await verifier("""
            \(volume) && q('[data-vue=ensemble][aria-current=true]') &&
            Array.from(document.querySelectorAll('[data-vue]'), el=>el.dataset.vue).join() === 'ensemble,kiosque,office,repas,detail'
            """)
        let entree = try await pixels(toile)
        etape = prefixe + "guichet"
        try await verifier("cliquer('[data-vue=kiosque]')")
        try await verifier("param('vue')==='kiosque' && !param('camera') && q('[data-vue=kiosque][aria-current=true]')")
        let guichet = try await pixels(toile)
        try comparer(entree, guichet)
        etape = prefixe + "rotation"
        try await tourner()
        try await verifier("param('camera')?.split(',').length===6")
        let rotation = try await pixels(toile)
        try comparer(guichet, rotation)
        etape = prefixe + "déplacement dans l’allée"
        try await verifier("""
            (() => {
              const s=q('#avancer')
              s.value=625
              for (const e of ['input','change']) s.dispatchEvent(new Event(e,{bubbles:true}))
              return true
            })()
            """)
        try await verifier("""
            q('#avancer').valueAsNumber===625 && cranBar()===625 &&
            cliquer('[data-action=avancer]')
            """)
        try await verifier("""
            q('#avancer').valueAsNumber>625 && cranBar()===q('#avancer').valueAsNumber
            """)
        let marche = try await pixels(toile)
        try comparer(rotation, marche)
        etape = prefixe + "retour au cadrage par son URL"
        guard let web = vue, let lien = web.url,
              let cran = try await web.evaluateJavaScript("document.querySelector('#avancer').valueAsNumber") as? Int
        else { throw Echec("Coordonnées de la vue introuvables") }
        charge = false
        web.reload()
        try await verifier("""
            \(volume) && q('#avancer').valueAsNumber===\(cran) && cranBar()===\(cran) && param('vue')==='kiosque'
            """)
        let restaure = try await pixels(toile)
        let difference = ecart(marche, restaure)
        guard web.url == lien, difference < 2 else { throw Echec("Cadrage perdu · écart moyen \(difference)") }
        etape = prefixe + "tirages"
        try await verifier("cliquer('[data-mode=photo]')")
        for vue in ["kiosque", "detail"] {
            if vue == "detail" { try await verifier("cliquer('[data-vue=detail]')") }
            try await verifier("""
                param('mode')==='photo' && param('vue')==='\(vue)' && !param('camera') &&
                q('[data-mode=photo][aria-pressed=true]') && q('#regard canvas[hidden]') &&
                q('#deplacement[hidden]') && q('#tirage:not([hidden])') && q('[data-vue=\(vue)][aria-current=true]') &&
                image('#epreuve:not([hidden])', 'bar-\(vue).webp', '../../../historique/photos/\(id)/')
                """)
        }
        etape = prefixe + "retour à la voiture 4"
        try await verifier("cliquer('[data-mode=volume]')")
        try await verifier("\(volume) && param('vue')==='detail' && !param('mode') && cliquer('#retour')")
        try await verifier("""
            location.hash==='#patrimoine' && param('modele')==='\(id)' && param('voiture')==='4' &&
            q('#ph-volume[data-modele=\(id)][aria-busy=false] canvas[data-mouvement=non]') &&
            q('#patrimoine .ph-entree:not([hidden])')
            """)
        print("OK · \(format) · bar \(id) · guichet, rotation, déplacement, URL, tirages et retour")
        fflush(stdout)
    }

    private func studio(_ format: String) async throws {
        etape = format + " · sélection de la motrice"
        try await verifier("q('#studio.st-pret[data-modele=trio]') && cliquer('[data-choix=m]')")
        try await verifier("q('#studio[data-modele=m]') && param('modele')==='m' && q('#st-raccord[hidden]')")
        let filmer = try await vue?.evaluateJavaScript("document.querySelector('[data-s=filmer]').hidden === false") as? Bool == true
        // Les deux clics ont lieu durant le même tour de la boucle événementielle.
        // Le fond est encore en cours de chargement lors de la seconde commande.
        etape = format + " · forêt et mouvement"
        try await verifier("cliquer('[data-monde=foret]') && cliquer('[data-s=\(filmer ? "filmer" : "tour")]')")
        try await verifier("q('#studio.st-discret[data-modele=m][data-decor=foret]') && param('decor')==='foret'")
        if filmer {
            etape = format + " · enregistrement et lecture du travelling"
            try await verifier("q('#st-prise:not([hidden])') && cliquer('#st-auto')")
            try await verifier("""
                q('#st-clip[open] video')?.readyState >= 1 &&
                q('#st-clip video').videoWidth>0 && q('#st-clip video').videoHeight>0 &&
                q('#st-clip a[download]')?.download.startsWith('tgv-3d-m-multi.')
                """)
            try await verifier("cliquer('#st-clip [data-s=quitter]')")
        } else {
            try await vue?.evaluateJavaScript("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))")
        }
        try await verifier("q('#studio:not(.st-discret)[data-modele=m]') && !q('#st-clip[open]')")
        print("OK · \(format) · trio, forêt, \(filmer ? "trois décors en vidéo" : "travelling")")
        fflush(stdout)
        etape = format + " · passage à la maquette complète"
        try await verifier("cliquer('[data-page-st=volume]')")
    }

    private static let sonde = #"""
    (() => {
      const erreurs = []
      const noter = msg => { if (erreurs.length < 4) erreurs.push(String(msg).slice(0,200)) }
      addEventListener('error', e => noter(e.message || 'Ressource ' + e.target.tagName), true)
      addEventListener('unhandledrejection', e => noter(e.reason))
      addEventListener('webglcontextlost', () => noter('Contexte WebGL perdu'), true)
      const origine = console.error
      console.error = (...args) => { noter(args.join(' ')); origine.apply(console,args) }
      const q = s => document.querySelector(s)
      const param = k => new URL(location.href).searchParams.get(k)
      function modele(id, pose, porte) {
        const c = q('#plateau canvas')
        return !document.hidden && q('#plateau')?.dataset.modele === id &&
          q('#chargement[hidden]') && c?.dataset.pose === pose &&
          c.dataset.mouvement === 'non' && c.dataset.porte === porte &&
          Number(getComputedStyle(c).opacity) > .99 && c.width && c.height &&
          c.getContext('webgl2')?.isContextLost() === false
      }
      function image(s, nom, dossier='planches/') {
        const img = q(s)
        return img?.complete && img.naturalWidth && img.naturalHeight &&
          img.currentSrc === new URL(dossier + nom, location.href).href &&
          img.getBoundingClientRect().width > 0
      }
      function cranBar() {
        const {debut,fin} = JSON.parse(q('#parcours').textContent).allee
        const x = Number(param('camera')?.split(',')[0])
        return Math.round((x-debut)*1000/(fin-debut))
      }
      function cliquer(s) {
        const b = q(s)
        if (!b || b.disabled) return false
        b.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'})
        const r = b.getBoundingClientRect()
        if (!(r.width && r.height && b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))) return false
        b.click()
        return true
      }
      window.recette = {erreurs,q,param,modele,image,cliquer,cranBar}
    })()
    """#

    private func verifier(_ test: String) async throws {
        let limite = ContinuousClock.now + .seconds(60)
        let code = """
        (() => {
          const {erreurs,q,param,modele,image,cliquer,cranBar} = window.recette
          if (erreurs.length) return erreurs.join(' / ')
          if (q('#st-erreur:not([hidden]), #repli:not([hidden]), body.indisponible')) return '3D indisponible'
          return Boolean(\(test))
        })()
        """
        while ContinuousClock.now < limite {
            if let panne { throw panne }
            if charge, let web = vue {
                let valeur = try await web.evaluateJavaScript(code)
                if let erreur = valeur as? String { throw Echec(erreur) }
                if valeur as? Bool == true { return }
            }
            try await Task.sleep(for: .milliseconds(130))
        }
        throw Echec("Délai dépassé · \(test)")
    }

    // Le tampon WebGL est effacé après composition. Mesurer la vue composée
    // au milieu du canevas, hors légende et commandes, sans conserver d'image.
    private func pixels(_ cible: String = "#plateau canvas") async throws -> [UInt8] {
        try await Task.sleep(for: .milliseconds(350))
        try await verifier("true")
        guard let web = vue, let rect = try await web.evaluateJavaScript("""
            (()=>{const r=document.querySelector('\(cible)').getBoundingClientRect()
            return [r.x,r.y,r.width,r.height]})()
            """) as? [Double], rect.count == 4 else { throw Echec("Canevas introuvable") }
        let config = WKSnapshotConfiguration()
        let cadre = CGRect(x: rect[0], y: rect[1], width: rect[2], height: rect[3])
        config.rect = cadre.insetBy(dx: cadre.width * 0.18, dy: cadre.height * 0.27).integral
        config.snapshotWidth = 160
        let photo = try await web.takeSnapshot(configuration: config)
        guard let image = photo.cgImage(forProposedRect: nil, context: nil, hints: nil)
        else { throw Echec("Capture indisponible") }
        var niveaux = [UInt8](repeating: 0, count: 160 * 90)
        try niveaux.withUnsafeMutableBytes { p in
            guard let gris = CGContext(data: p.baseAddress, width: 160, height: 90, bitsPerComponent: 8,
                bytesPerRow: 160, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
            else { throw Echec("Lecture des pixels indisponible") }
            gris.draw(image, in: CGRect(x: 0, y: 0, width: 160, height: 90))
        }
        let tri = niveaux.sorted()
        let contraste = Int(tri[tri.count * 95 / 100]) - Int(tri[tri.count * 5 / 100])
        guard contraste > 15 else { throw Echec("Contraste insuffisant · \(contraste)") }
        return niveaux
    }

    private func ecart(_ avant: [UInt8], _ apres: [UInt8]) -> Double {
        let somme = zip(avant, apres).reduce(0) { $0 + abs(Int($1.0) - Int($1.1)) }
        return Double(somme) / Double(avant.count)
    }

    private func comparer(_ avant: [UInt8], _ apres: [UInt8]) throws {
        let ecart = ecart(avant, apres)
        guard ecart > 2 else { throw Echec("Image inchangée · écart moyen \(ecart)") }
    }

    private func visiter(_ format: String, _ id: String) async throws {
        let prefixe = "\(format) · \(id) · "
        func clic(_ s: String) async throws { try await verifier("cliquer('\(s)')") }
        etape = prefixe + "motrice"
        try await clic("#rames [data-rame=\(id)]")
        try await verifier("""
            modele('\(id)','depart','0.000') && param('rame') === '\(id)' &&
            q('#plan[data-train=\(id)]') && q('#rames [data-rame=\(id)][aria-pressed=true]')
            """)
        let motrice = try await pixels()
        etape = prefixe + "ouverture"
        try await clic("[data-action=portes]")
        try await verifier("""
            modele('\(id)','porte','2.400') && param('portes') === 'ouvertes' &&
            q('[data-action=portes][aria-pressed=true]')
            """)
        let ouverte = try await pixels()
        try comparer(motrice, ouverte)
        etape = prefixe + "fermeture"
        try await clic("[data-action=portes]")
        try await verifier("""
            modele('\(id)','porte','0.000') && !param('portes') &&
            q('[data-action=portes][aria-pressed=false]')
            """)
        try comparer(ouverte, try await pixels())
        try await clic("[data-action=reset]")
        try await verifier("modele('\(id)','depart','0.000')")

        etape = prefixe + "cabine"
        try await clic("[data-action=bord]")
        try await clic("#espaces [data-espace=poste]")
        try await verifier("""
            modele('\(id)-poste','siege','0.000') && param('espace') === 'poste' &&
            q('body.a-bord #vues [data-vue="1"][aria-pressed=true]')
            """)
        let pupitre = try await pixels()
        try comparer(motrice, pupitre)
        try await clic("#vues [data-vue=\"0\"]")
        try await verifier("""
            modele('\(id)-poste','siege','0.000') && !param('vue') &&
            q('#vues [data-vue="0"][aria-pressed=true]')
            """)
        try comparer(pupitre, try await pixels())
        try await clic("[data-action=quai]")
        try await verifier("modele('\(id)','depart','0.000') && !param('espace')")

        etape = prefixe + "profil"
        try await clic("#volume [data-action=profil]")
        try await verifier("""
            q('#profil[open] select')?.value === '\(id)' &&
            image('.pr-table:not(.pr-attente) img','\(id)-longueur.webp')
            """)
        try await clic("[data-profil=raccord]")
        try await verifier("""
            q('[data-profil=raccord][aria-pressed=true]') &&
            image('.pr-table:not(.pr-attente) img','\(id)-raccord.png')
            """)
        try await clic("[data-profil=fermer]")
        try await verifier("!q('#profil[open]')")

        etape = prefixe + "album"
        let nombre = partiel && (id == "atlantique" || id == "reseau") ? 42 : 74
        try await clic("#navigation [href=\"#photos\"]")
        try await verifier("""
            q('#photos:not([hidden]) .ph-titre select')?.value === '\(id)' &&
            document.querySelectorAll('.ph-grille .ph-vue').length === \(nombre) &&
            new Set(Array.from(document.querySelectorAll('.ph-grille .ph-vue img[data-original]'))
             .map(i=>i.dataset.original).filter(s=>s.startsWith('planches/\(id)-'))).size === \(nombre) &&
            document.querySelectorAll('.ph-grille .ph-vue img[data-original*="-bord-"]').length === 26
            """)
        try await clic("#photos [data-lieu=\"à bord\"]")
        try await clic(".ph-grille .ph-vue")
        for index in ["01", "02"] {
            if index == "02" { try await clic("[data-photo-action=apres]") }
            try await verifier("""
                q('#tirage[open] .ph-index')?.textContent.startsWith('\(index) / ') &&
                q('.ph-detail').textContent.includes('À bord') && param('photo')?.startsWith('\(id)-') &&
                image('.ph-ecran img',param('photo')+'\(format == "téléphone" ? "-tel" : "").webp')
                """)
        }
        try await clic("[data-photo-action=plus]")
        for heure in ["soir", "jour"] {
            try await clic("#tirage [data-ambiance=\(heure)]")
            try await verifier("""
                q('#tirage [data-ambiance=\(heure)]')?.getAttribute('aria-pressed') === 'true' &&
                q('#tirage [data-photo-action=reset]').textContent === '150 %' &&
                param('photo')?.startsWith('\(id)-studio-\(heure)-bord-') &&
                image('.ph-ecran img',param('photo')+'\(format == "téléphone" ? "-tel" : "").webp')
                """)
        }
        try await clic("[data-photo-action=fermer]")
        try await verifier("!q('#tirage[open]') && !param('photo')")

        etape = prefixe + "études"
        try await clic("#photos #comparer")
        for numero in [1, id == "oceane" ? 4 : 2] {
            if numero != 1 { try await clic("#etude [data-etude=apres]") }
            try await verifier("""
                param('etude') === '\(id)-\(numero)' && !param('photo') &&
                q('#etude[open] .ep-scene[aria-busy=false]') &&
                image('.ep-modele','\(id)-etude-\(numero).webp','vitrine/etudes/') &&
                image('.ep-reel','\(id)-\(numero).webp','vitrine/etudes/') &&
                q('#etude .ep-seuil').getAttribute('aria-valuenow') === '50' &&
                q('#etude .ep-source').hostname === 'commons.wikimedia.org' &&
                q('#etude .ep-droits').hostname === 'creativecommons.org'
                """)
        }
        try await clic("#etude [data-etude=plus]")
        try await clic("#etude [data-etude=photo]")
        try await verifier("""
            q('#etude [data-etude=reset]').textContent === '150 %' &&
            q('#etude .ep-seuil').getAttribute('aria-valuenow') === '100' &&
            Math.abs(q('.ep-reel').getBoundingClientRect().width - q('.ep-modele').getBoundingClientRect().width) < 1
            """)
        try await clic("#etude [data-etude=paire]")
        try await verifier("""
            q('#etude [data-etude=paire][aria-pressed=true]') &&
            !q('#etude .ep-seuil').getClientRects().length &&
            ['.ep-portion','.ep-calque'].every(s=>q(s).getBoundingClientRect().width>90 && getComputedStyle(q(s)).clipPath==='none') &&
            q('#etude [data-etude=reset]').textContent === '150 %'
            """)
        try await clic("#etude [data-etude=paire]")
        try await verifier("q('#etude [data-etude=paire][aria-pressed=false]') && q('#etude .ep-seuil').getClientRects().length>0")
        try await clic("#etude [data-etude=fermer]")
        try await verifier("!q('#etude[open]') && !param('etude')")

        etape = prefixe + "fichiers"
        try await clic("#navigation [href=\"#fichiers\"]")
        try await verifier("""
            q('#fichiers:not([hidden]) [data-choisir=\(id)][aria-pressed=true]') &&
            image('.f-ouverture img','\(id)-studio-fond-motrice.webp') &&
            q('.f-guide[download]') && q('.f-sections [data-nom="\(id)-poste.glb"]') &&
            ['vertical','paysage'].every(s => q('[data-film="'+s+'"]')?.href ===
                new URL('TGV-3D-'+s+'.mp4',q('#f-archive').href).href)
            """)
        // Contrôler les ressources locales annoncées sans télécharger les maquettes.
        let bilan = try await vue?.callAsyncJavaScript(#"""
            const fichiers = ['glb/'+id+'.glb', 'usdz/'+id+'.usdz', 'blender/'+id+'.blend']
            for (const chemin of fichiers) {
              const lien = document.querySelector('.f-ouverture a[download][href="'+chemin+'"]')
              if (!lien || lien.href !== new URL(chemin, location.href).href) return 'Lien absent · '+chemin
              const rep = await fetch(lien.href, {method:'HEAD', mode:'same-origin', redirect:'error'})
              if (!rep.ok || !(Number(rep.headers.get('Content-Length')) > 0)) return 'Fichier absent · '+chemin
            }
            return 'OK'
            """#, arguments: ["id": id], in: nil, contentWorld: .page)
        guard let message = bilan as? String, message == "OK" else { throw Echec(bilan as? String ?? "Liens illisibles") }
        etape = prefixe + "retour en 3D"
        try await clic("#navigation [href=\"#volume\"]")
        try await verifier("q('#volume:not([hidden])') && modele('\(id)','depart','0.000')")
    }
}
