import AppKit
import Darwin

private enum Projet {
    static let nom = "Collection TGV"
    static let depot = "tgv-3d"
    static let fichiers = FileManager.default
    static let node = ["/opt/homebrew/bin/node", "/usr/local/bin/node", "/opt/local/bin/node"]
        .first { fichiers.isExecutableFile(atPath: $0) }

    // Racine, dépôt voisin, raccourci de la collection ou sous-dossier de compilation.
    static func trouver() throws -> URL {
        let voisin = Bundle.main.bundleURL.deletingLastPathComponent()
        let parent = voisin.deletingLastPathComponent()
        let candidats = [
            voisin, voisin.appendingPathComponent(depot),
            voisin.appendingPathComponent("Collection 3D"),
            parent, parent.appendingPathComponent(depot), parent.deletingLastPathComponent()
        ]
        for site in candidats {
            if ["index.html", "servir.mjs", "vitrine/collection.json"].allSatisfy({
                fichiers.isReadableFile(atPath: site.appendingPathComponent($0).path)
            }) { return site.resolvingSymlinksInPath() }
        }
        throw Panne("Collection introuvable. Placez l’application à côté du fichier index.html dans le dossier \(depot).")
    }

    static func dossier(_ nom: String) throws -> URL {
        let chemin = try trouver().appendingPathComponent(nom, isDirectory: true)
        guard (try? chemin.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true else {
            throw Panne("Dossier inaccessible\n\(chemin.path)")
        }
        return chemin
    }
}

private enum Page: String, CaseIterable {
    case accueil = "/"
    case volume = "/#volume"
    case chronologie = "/?mode=historique&modele=patrick#studio"
    case histoire = "/histoire/"
    case patrick = "/histoire/patrick/"
    case atlantique = "/histoire/atlantique/"
    case photos = "/#photos"
    case fichiers = "/#fichiers"
    case film = "/#film"

    func url(_ port: UInt16) -> URL {
        URL(string: "http://127.0.0.1:\(port)\(rawValue)")!
    }
}

private struct Panne: LocalizedError {
    let texte: String
    init(_ texte: String) { self.texte = texte }
    var errorDescription: String? { texte }
}

private final class SansRedirection: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@MainActor private final class Serveur {
    private var enfant: Process?
    private var veille: FileHandle?
    private(set) var port: UInt16 = 0
    var arretImprevu: (() -> Void)?

    func verifier(_ page: Page) async throws {
        let config = URLSessionConfiguration.ephemeral
        config.connectionProxyDictionary = [:]
        config.timeoutIntervalForResource = 4
        let session = URLSession(configuration: config, delegate: SansRedirection(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let adresse = page.url(port)
        // Les réglages du studio restent côté navigateur. Chaque fiche a son propre index.
        let site = try Projet.trouver()
        let index = adresse.pathComponents.dropFirst().reduce(site) {
            $0.appendingPathComponent($1, isDirectory: true)
        }.appendingPathComponent("index.html")
        let (donnees, reponse) = try await session.data(from: adresse)
        guard (reponse as? HTTPURLResponse)?.statusCode == 200,
              !donnees.isEmpty, donnees == (try Data(contentsOf: index)),
              enfant?.isRunning == true else {
            throw Panne("Le serveur n’a pas renvoyé la page attendue pour \(page.rawValue).")
        }
    }

    func demarrer() async throws {
        if enfant?.isRunning == true { return }
        let site = try Projet.trouver()
        guard let node = Projet.node else {
            throw Panne("Node.js est introuvable. Installez une version LTS récente avec Homebrew ou l’installeur de Node.js.")
        }
        guard let module = Bundle.main.url(forResource: "veille", withExtension: "mjs"),
              let reference = Bundle.main.url(forResource: "servir", withExtension: "mjs") else {
            throw Panne("Le lanceur est incomplet. Reconstruisez l’application.")
        }
        // Un script trouvé à côté de l’application doit correspondre au serveur signé avec elle.
        guard try Data(contentsOf: reference) == Data(contentsOf: site.appendingPathComponent("servir.mjs")) else {
            throw Panne("Le fichier servir.mjs a changé. Vérifiez le serveur puis reconstruisez l’application depuis le dépôt.")
        }
        let entree = Pipe(), sortie = Pipe()
        let processus = Process()
        processus.executableURL = URL(fileURLWithPath: node)
        processus.arguments = ["servir.mjs"]
        processus.currentDirectoryURL = site
        processus.environment = ["PORT": "0", "NODE_OPTIONS": "--import=\(module.absoluteString)"]
        processus.standardInput = entree
        processus.standardOutput = sortie
        processus.standardError = FileHandle.nullDevice
        try processus.run()
        enfant = processus
        veille = entree.fileHandleForWriting
        do {
            let lecture = sortie.fileHandleForReading
            var attente = pollfd(fd: lecture.fileDescriptor, events: Int16(POLLIN), revents: 0)
            let limite = ProcessInfo.processInfo.systemUptime + 10
            var annonce = Data()
            while processus.isRunning && ProcessInfo.processInfo.systemUptime < limite {
                if poll(&attente, 1, 0) > 0 {
                    let bloc = lecture.availableData
                    guard !bloc.isEmpty, annonce.count + bloc.count < 128 else { break }
                    annonce.append(bloc)
                    if annonce.contains(10) {
                        let adresse = String(decoding: annonce, as: UTF8.self).trimmingCharacters(in: .newlines)
                        guard let valeur = URL(string: adresse)?.port, let numero = UInt16(exactly: valeur),
                              numero > 0, adresse == Page.accueil.url(numero).absoluteString else { break }
                        port = numero
                        try await verifier(.accueil)
                        processus.terminationHandler = { [weak self] termine in
                            DispatchQueue.main.async {
                                guard let self, self.enfant === termine else { return }
                                self.arreter()
                                self.arretImprevu?()
                            }
                        }
                        return
                    }
                }
                try await Task.sleep(nanoseconds: 40_000_000)
            }
            throw Panne("Le serveur local n’a pas pu démarrer dans \(site.path). Vérifiez votre installation de Node.js.")
        } catch {
            arreter()
            throw error
        }
    }

    func arreter() {
        guard let processus = enfant else { return }
        enfant = nil
        processus.terminationHandler = nil
        try? veille?.close()
        veille = nil
        for _ in 0..<30 where processus.isRunning { usleep(10_000) }
        if processus.isRunning { processus.terminate() }
        processus.waitUntilExit()
    }

    func controler() async throws {
        defer { arreter() }
        try await demarrer()
        let processus = enfant
        try await demarrer()
        guard processus === enfant, port > 0 else { throw Panne("Serveur en double.") }
        for nom in ["blender", "usdz", "glb", "historique"] { _ = try Projet.dossier(nom) }
        for page in Page.allCases {
            try await verifier(page)
            print("HTTP 200 · \(page.url(port))")
        }
        arreter()
        guard processus?.isRunning == false, processus?.terminationStatus == 0 else {
            throw Panne("Le serveur ne s’est pas fermé proprement.")
        }
        print("Démarrage unique et arrêt du serveur vérifiés.")
    }
}

@MainActor private final class Menu: NSObject, NSApplicationDelegate {
    private let serveur = Serveur()
    private var icone: NSStatusItem!
    private var etat: NSMenuItem!
    private var ouvertureEnCours = false
    private var signaux: [DispatchSourceSignal] = []

    func applicationDidFinishLaunching(_ notification: Notification) {
        icone = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        icone.button?.image = NSImage(systemSymbolName: "tram.fill", accessibilityDescription: Projet.nom)
        icone.button?.toolTip = Projet.nom
        let menu = NSMenu(title: Projet.nom)
        menu.autoenablesItems = false
        let titre = menu.addItem(withTitle: Projet.nom, action: nil, keyEquivalent: "")
        titre.isEnabled = false
        etat = menu.addItem(withTitle: "Démarrage…", action: nil, keyEquivalent: "")
        etat.isEnabled = false
        func ajouter(_ nom: String, _ dessin: String, _ action: Selector, _ touche: String = "") {
            let item = menu.addItem(withTitle: nom, action: action, keyEquivalent: touche)
            item.target = self
            item.image = NSImage(systemSymbolName: dessin, accessibilityDescription: nil)
        }
        menu.addItem(.separator())
        ajouter("Ouvrir le studio", "house", #selector(accueil), "o")
        ajouter("Explorer les cinq TGV INOUI", "cube", #selector(volume), "3")
        ajouter("Historique · de Patrick au TGV M", "clock.arrow.circlepath", #selector(chronologie), "y")
        ajouter("Fiches de Patrick et de l’Atlantique", "book", #selector(histoire))
        ajouter("Voir les photos", "photo.on.rectangle", #selector(photos), "p")
        ajouter("Télécharger les modèles et les vidéos", "arrow.down.circle", #selector(fichiers), "f")
        ajouter("Voir le film", "film", #selector(film), "v")
        menu.addItem(.separator())
        menu.addItem(withTitle: "Dans le Finder", action: nil, keyEquivalent: "").isEnabled = false
        ajouter("Blender", "folder", #selector(blender), "b")
        ajouter("USDZ", "folder", #selector(usdz), "u")
        ajouter("GLB", "folder", #selector(glb), "g")
        ajouter("Modèles historiques", "folder", #selector(archives))
        menu.addItem(.separator())
        ajouter("Arrêter le serveur et quitter", "power", #selector(quitter), "q")
        icone.menu = menu
        serveur.arretImprevu = { [weak self] in self?.etat.title = "Serveur arrêté · ouvrir la collection pour relancer" }
        for numero in [SIGTERM, SIGINT, SIGHUP] {
            signal(numero, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: numero, queue: .main)
            source.setEventHandler { [weak self] in self?.quitter() }
            source.resume()
            signaux.append(source)
        }
        accueil()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if icone != nil { accueil() }
        return true
    }

    func applicationWillTerminate(_ notification: Notification) { serveur.arreter() }

    private func signaler(_ erreur: Error) {
        NSApp.activate(ignoringOtherApps: true)
        let alerte = NSAlert()
        alerte.messageText = Projet.nom
        alerte.informativeText = erreur.localizedDescription
        alerte.addButton(withTitle: "Fermer")
        alerte.runModal()
    }

    private func ouvrir(_ page: Page) {
        guard !ouvertureEnCours else { return }
        ouvertureEnCours = true
        etat.title = "Ouverture…"
        Task {
            defer { ouvertureEnCours = false }
            do {
                try await serveur.demarrer()
                etat.title = "En ligne sur ce Mac · 127.0.0.1:\(serveur.port)"
                let url = page.url(serveur.port)
                if !NSWorkspace.shared.open(url) {
                    signaler(Panne("Impossible d’ouvrir le navigateur.\n\(url.absoluteString)"))
                }
            } catch {
                etat.title = "Serveur arrêté · ouvrir la collection pour relancer"
                signaler(error)
            }
        }
    }

    @objc private func accueil() { ouvrir(.accueil) }
    @objc private func volume() { ouvrir(.volume) }
    @objc private func chronologie() { ouvrir(.chronologie) }
    @objc private func histoire() { ouvrir(.histoire) }
    @objc private func photos() { ouvrir(.photos) }
    @objc private func fichiers() { ouvrir(.fichiers) }
    @objc private func film() { ouvrir(.film) }
    @objc private func quitter() { NSApp.terminate(nil) }
    @objc private func blender() { afficher("blender") }
    @objc private func usdz() { afficher("usdz") }
    @objc private func glb() { afficher("glb") }
    @objc private func archives() { afficher("historique") }

    private func afficher(_ nom: String) {
        do {
            let dossier = try Projet.dossier(nom)
            if !NSWorkspace.shared.open(dossier) { throw Panne("Dossier inaccessible\n\(dossier.path)") }
        } catch { signaler(error) }
    }
}

@main private enum Lanceur {
    @MainActor static func main() {
        if CommandLine.arguments.contains("--controle") {
            Task {
                let serveur = Serveur()
                do { try await serveur.controler(); exit(0) }
                catch { fputs("\(error.localizedDescription)\n", stderr); exit(1) }
            }
            dispatchMain()
        }
        let app = NSApplication.shared
        let menu = Menu()
        app.delegate = menu
        withExtendedLifetime(menu) { app.run() }
    }
}
