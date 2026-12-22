/** Beregninger på løndata. Gennemsnit er altid vægtet med årsværk: store grupper tæller mest. */
import type { Arbejdsplads, Dimension, Loendel, Loenfil, Opdeling } from '../data/typer'

export const HOEJST_ARBEJDSPLADSER = 8

export const OPDELINGER: [Opdeling, string][] = [
  ['pkat', 'Personalegruppe'],
  ['pkat_klasse', 'Personalegruppe og klasse'],
  ['pkat_stilling', 'Personalegruppe og stilling'],
  ['pkat_loentrin', 'Personalegruppe og løntrin'],
  ['pkat_klasse_loentrin', 'Personalegruppe, klasse og løntrin'],
  ['pkat_stilling_loentrin', 'Personalegruppe, stilling og løntrin'],
  ['stilling', 'Stilling'],
]

/** Ental og flertal til overskrifter og valgfelter */
export const DIMENSIONSNAVN: Record<Dimension, [string, string]> = {
  gruppe: ['Personalegruppe', 'personalegrupper'],
  klasse: ['Klasse eller lønramme', 'klasser og lønrammer'],
  stilling: ['Stilling', 'stillinger'],
  trin: ['Løntrin', 'løntrin'],
}

export const LOENDELE: { id: Loendel; navn: string; under?: string }[] = [
  { id: 'basis', navn: 'Basisløn' },
  { id: 'pension', navn: 'Pension' },
  { id: 'centrale', navn: 'Centrale tillæg', under: 'aftalt for hele staten' },
  { id: 'lokale', navn: 'Faste lokale tillæg', under: 'aftalt på arbejdspladsen' },
  { id: 'midlertidige', navn: 'Midlertidige lokale tillæg' },
  { id: 'engangs', navn: 'Engangsvederlag' },
  { id: 'plustid', navn: 'Plustid', under: 'betaling for højere arbejdstid' },
  { id: 'andre', navn: 'Andre tillæg' },
]

/** Valgte navne pr. dimension. Uden valg er alle med. */
export type Loenvalg = Partial<Record<Dimension, string[]>>

/** Årsværk og månedsløn pr. årsværk, i alt og delt op */
export interface Loental {
  aarsvaerk: number
  loen: number
  dele: Record<Loendel, number>
}

function medtaget(fil: Loenfil, valg: Loenvalg): (raekke: number) => boolean {
  const krav = fil.dimensioner.flatMap((d) => {
    const valgte = valg[d]
    if (!valgte?.length) return []
    return [{ kolonne: fil.raekker[d]!, tilladt: new Set(valgte.map((n) => fil.navne[d]!.indexOf(n))) }]
  })
  return (raekke) => krav.every((k) => k.tilladt.has(k.kolonne[raekke]))
}

/** Lægger rækker med samme nøgle sammen. En række med nøglen null springes over. */
export function summer<N>(fil: Loenfil, valg: Loenvalg, noegle: (raekke: number) => N | null): Map<N, Loental> {
  const { raekker } = fil
  const med = medtaget(fil, valg)
  const summer = new Map<N, Loental>()
  for (let i = 0; i < raekker.enhed.length; i++) {
    const n = noegle(i)
    if (n == null || !med(i)) continue
    let s = summer.get(n)
    if (!s) summer.set(n, (s = { aarsvaerk: 0, loen: 0, dele: { basis: 0, pension: 0, centrale: 0, lokale: 0, midlertidige: 0, engangs: 0, plustid: 0, andre: 0 } }))
    const a = raekker.aarsvaerk[i]
    s.aarsvaerk += a
    s.loen += a * raekker.samlet[i]
    for (const { id } of LOENDELE) s.dele[id] += a * raekker[id][i]
  }
  for (const s of summer.values()) {
    s.loen /= s.aarsvaerk
    for (const { id } of LOENDELE) s.dele[id] /= s.aarsvaerk
  }
  return summer
}

/** Tallene for hver arbejdsplads i ét kvartal. Nøglen er arbejdspladsens nummer. */
export function prArbejdsplads(fil: Loenfil, valg: Loenvalg, kvartal: string): Map<number, Loental> {
  const p = fil.perioder.indexOf(kvartal)
  return summer(fil, valg, (i) => (fil.raekker.periode[i] === p ? fil.raekker.enhed[i] : null))
}

/** Tallene for alle arbejdspladser under ét. Undefined, når ingen passer. */
export function foralle(fil: Loenfil, valg: Loenvalg, kvartal: string): Loental | undefined {
  const p = fil.perioder.indexOf(kvartal)
  return summer(fil, valg, (i) => (fil.raekker.periode[i] === p ? 0 : null)).get(0)
}

/** Udviklingen for hver arbejdsplads: {nr: {kvartal: tal}} */
export function tidsserier(fil: Loenfil, valg: Loenvalg, arbejdspladser: number[]): Map<number, Map<string, Loental>> {
  const { enhed, periode } = fil.raekker
  const med = new Set(arbejdspladser)
  const antal = fil.perioder.length
  const ud = new Map<number, Map<string, Loental>>(arbejdspladser.map((nr) => [nr, new Map()]))
  for (const [n, s] of summer(fil, valg, (i) => (med.has(enhed[i]) ? enhed[i] * antal + periode[i] : null))) {
    ud.get(Math.floor(n / antal))!.set(fil.perioder[n % antal], s)
  }
  return ud
}

/** Udviklingen for alle under ét: {kvartal: tal} */
export function tidsserieForAlle(fil: Loenfil, valg: Loenvalg): Map<string, Loental> {
  return new Map([...summer(fil, valg, (i) => fil.raekker.periode[i])].map(([p, s]) => [fil.perioder[p], s]))
}

export interface Gruppelinje {
  id: string
  navn: string
  /** De dimensioner, der ikke er i navnet */
  under: string
  /** Navnet i hver dimension, så linjen kan bruges som filter */
  valg: Loenvalg
  ialt: number
  /** {arbejdspladsens nummer: tal}. Når ingen er valgt, ligger tallene for alle under ét på -1. */
  tal: Map<number, Loental>
}

/** Grupperne i den valgte opdeling, størst først. En dimension med ét valg er ens på alle linjer og nævnes ikke. */
export function grupper(fil: Loenfil, valg: Loenvalg, kvartal: string, arbejdspladser: number[], under?: Set<number>): Gruppelinje[] {
  const { raekker, dimensioner } = fil
  const p = fil.perioder.indexOf(kvartal)
  const med = arbejdspladser.length ? new Set(arbejdspladser) : under
  const samlede = arbejdspladser.length > 0
  const summeret = summer(fil, valg, (i) => {
    if (raekker.periode[i] !== p || (med && !med.has(raekker.enhed[i]))) return null
    return `${samlede ? raekker.enhed[i] : -1}|${dimensioner.map((d) => raekker[d]![i]).join('|')}`
  })
  const linjer = new Map<string, Gruppelinje>()
  for (const [noegle, s] of summeret) {
    const [enhed, ...numre] = noegle.split('|')
    const id = numre.join('|')
    let linje = linjer.get(id)
    if (!linje) {
      const navne = dimensioner.map((d, j) => ({ d, navn: fil.navne[d]![Number(numre[j])] }))
      const forskellige = navne.filter(({ d }) => valg[d]?.length !== 1)
      const synlige = forskellige.length ? forskellige : navne.slice(-1)
      const [foerste, ...resten] = synlige.map((x) => x.navn)
      // Den fineste dimension er navnet, og personalegruppen står under det
      const medGruppe = synlige.length > 1 && synlige[0].d === 'gruppe'
      linje = {
        id,
        navn: medGruppe ? resten.join(', ') : synlige.map((x) => x.navn).join(', '),
        under: medGruppe ? foerste : '',
        valg: Object.fromEntries(navne.map(({ d, navn }) => [d, [navn]])),
        ialt: 0,
        tal: new Map(),
      }
      linjer.set(id, linje)
    }
    linje.ialt += s.aarsvaerk
    linje.tal.set(Number(enhed), s)
  }
  return [...linjer.values()].sort((a, b) => b.ialt - a.ialt)
}

export interface Mulighed {
  navn: string
  aarsvaerk: number
}

/** Det, der kan vælges i én dimension, når valgene i de andre er taget med. Størst først. */
export function muligheder(fil: Loenfil, valg: Loenvalg, kvartal: string, dimension: Dimension): Mulighed[] {
  const p = fil.perioder.indexOf(kvartal)
  const kolonne = fil.raekker[dimension]!
  const navne = fil.navne[dimension]!
  const fundet = summer(fil, { ...valg, [dimension]: [] }, (i) => (fil.raekker.periode[i] === p ? kolonne[i] : null))
  const ud = [...fundet].map(([n, s]) => ({ navn: navne[n], aarsvaerk: s.aarsvaerk }))
  for (const navn of valg[dimension] ?? []) if (!ud.some((x) => x.navn === navn)) ud.push({ navn, aarsvaerk: 0 })
  return ud.sort((a, b) => b.aarsvaerk - a.aarsvaerk)
}

/** Hvor stor en del af årsværkene opdelingen mangler, i procent. Null, når det ikke kan måles. */
export function mangler(fil: Loenfil, kvartal: string): number | null {
  const ialt = fil.ialt[kvartal]
  if (!ialt) return null
  return Math.max(0, (1 - (foralle(fil, {}, kvartal)?.aarsvaerk ?? 0) / ialt[0]) * 100)
}

/** Kvartalet som et tal, så afstanden mellem dem er rigtig på en akse: "2024 K3" bliver til 8098 */
export function kvartalsnummer(kvartal: string): number {
  const [aar, k] = kvartal.split(' K')
  return Number(aar) * 4 + Number(k) - 1
}

export type Omraade = { slags: 'alle' } | { slags: 'type'; type: Arbejdsplads['type'] } | { slags: 'ministerium'; navn: string }

/** Valget over listen, fx "type:Departement" eller "Skatteministeriet" */
export function laesOmraade(tekst: string): Omraade {
  if (!tekst) return { slags: 'alle' }
  return tekst.startsWith('type:') ? { slags: 'type', type: tekst.slice(5) as Arbejdsplads['type'] } : { slags: 'ministerium', navn: tekst }
}

export function iOmraade(a: Arbejdsplads, o: Omraade): boolean {
  return o.slags === 'alle' || (o.slags === 'type' ? a.type === o.type : a.ministerium === o.navn)
}
