// Le lanceur est le seul à garder ouvert l'autre bout du tube.
// Même un arrêt forcé du lanceur doit mettre fin à son serveur.
process.stdin.once("end", () => process.exit(0))
process.stdin.once("error", () => process.exit(1))
process.stdin.resume()
