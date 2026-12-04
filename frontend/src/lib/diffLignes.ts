/** Comparaison ligne par ligne de deux textes (plus longue sous-suite commune), pour afficher deux fichiers côte à côte. */

export type LigneDiff =
  | { type: 'egal'; avant: string; apres: string; nAvant: number; nApres: number }
  | { type: 'modif'; avant: string; apres: string; nAvant: number; nApres: number }
  | { type: 'suppr'; avant: string; nAvant: number }
  | { type: 'ajout'; apres: string; nApres: number }

export function diffLignes(texteAvant: string, texteApres: string): LigneDiff[] {
  const a = texteAvant.replace(/\n$/, '').split('\n')
  const b = texteApres.replace(/\n$/, '').split('\n')
  const n = a.length
  const m = b.length
  // lcs[i][j] = longueur de la plus longue sous-suite commune de a[i..] et b[j..]
  const lcs = new Int32Array((n + 1) * (m + 1))
  const at = (i: number, j: number) => i * (m + 1) + j
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[at(i, j)] = a[i] === b[j] ? lcs[at(i + 1, j + 1)] + 1 : Math.max(lcs[at(i + 1, j)], lcs[at(i, j + 1)])

  const out: LigneDiff[] = []
  let suppr: { avant: string; nAvant: number }[] = []
  let ajout: { apres: string; nApres: number }[] = []
  // les suppressions et ajouts consécutifs sont appariés en lignes modifiées, face à face
  const vider = () => {
    const k = Math.min(suppr.length, ajout.length)
    for (let x = 0; x < k; x++) out.push({ type: 'modif', ...suppr[x], ...ajout[x] })
    for (const s of suppr.slice(k)) out.push({ type: 'suppr', ...s })
    for (const s of ajout.slice(k)) out.push({ type: 'ajout', ...s })
    suppr = []
    ajout = []
  }
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) {
      vider()
      out.push({ type: 'egal', avant: a[i], apres: b[j], nAvant: i + 1, nApres: j + 1 })
      i++
      j++
    } else if (j < m && (i === n || lcs[at(i, j + 1)] >= lcs[at(i + 1, j)])) {
      ajout.push({ apres: b[j], nApres: j + 1 })
      j++
    } else {
      suppr.push({ avant: a[i], nAvant: i + 1 })
      i++
    }
  }
  vider()
  return out
}

/** Découpe deux versions d'une ligne en début commun, partie modifiée et fin commune. */
export function partieModifiee(avant: string, apres: string) {
  let debut = 0
  while (debut < avant.length && debut < apres.length && avant[debut] === apres[debut]) debut++
  let fin = 0
  while (fin < avant.length - debut && fin < apres.length - debut && avant[avant.length - 1 - fin] === apres[apres.length - 1 - fin]) fin++
  return {
    debut: avant.slice(0, debut),
    avant: avant.slice(debut, avant.length - fin),
    apres: apres.slice(debut, apres.length - fin),
    fin: avant.slice(avant.length - fin),
  }
}

/** Lignes à afficher quand on ne montre que les changements : chaque changement avec `contexte` lignes autour. */
export function lignesVisibles(lignes: LigneDiff[], contexte = 3): boolean[] {
  const visible = lignes.map(() => false)
  lignes.forEach((l, k) => {
    if (l.type === 'egal') return
    for (let x = Math.max(0, k - contexte); x <= Math.min(lignes.length - 1, k + contexte); x++) visible[x] = true
  })
  return visible
}
