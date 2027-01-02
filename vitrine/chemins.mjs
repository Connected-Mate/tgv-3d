const depot = 'Connected-Mate/tgv-3d'
const sha = globalThis.document?.documentElement?.dataset?.revision

// Seul l’artefact Pages reçoit la révision Git de ses fichiers distants.
export const revision = /^[0-9a-f]{40}$/i.test(sha) ? sha : ''
export const github = 'https://github.com/' + depot
export const brut = revision ? 'https://raw.githubusercontent.com/' + depot + '/' + revision + '/' : ''
