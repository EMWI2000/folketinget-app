/** Finansloven paragraf for paragraf og konto for konto. Beløb er mio. kr. */
import type { Finanslov, Kontodetalje, Kontolinje } from '../data/typer'
import { aendring, beloeb, fortegn, kr, procent, saetninger, tal } from './format'
import { NAESTE, NU } from './institution'

/** To beløb pr. linje. Hvad de er, afhænger af året, se KOLONNER. */
export interface Beloebspar {
  a: number | null
  b: number | null
}

export interface Kontopost extends Beloebspar {
  id: string
  /** Kontonummeret i det valgte år */
  kode: string
  navn: string
  institution?: string
}

/** Paragraffer med statens indtægter og gæld. Resten er ministeriernes og Folketingets udgifter. */
export function erIndtaegtsparagraf(pp: string): boolean {
  return Number(pp) >= 37
}

export function lovnavn(aar: number): string {
  return aar === NAESTE ? `Finanslovforslaget for ${aar}` : `Finansloven for ${aar}`
}

/** Kontoens beløb i det valgte år. Null, når kontoen ikke findes i året. */
export function kontopost(k: Kontolinje, aar: number, foerste: number): Kontopost | null {
  const faelles = { id: k.id, navn: k.navn, institution: k.institution }
  if (aar === NAESTE) return k.forslag ? { ...faelles, kode: k.forslag[0], a: k.forslag[1], b: k.forslag[2] } : null
  const a = k.endelig[aar - foerste] ?? null
  const b = k.forbrug[aar - foerste] ?? null
  if (a == null && b == null) return null
  return { ...faelles, kode: k.andreKoder?.[aar] ?? k.kode, a, b }
}

/** Kontiene med penge på i det valgte år. Finansloven har også konti, hvor alt er nul. */
export function kontiIAar(f: Finanslov, aar: number): Kontopost[] {
  return f.konti
    .map((k) => kontopost(k, aar, f.aar[0]))
    .filter((k): k is Kontopost => k != null && !(ingen(k.a ?? 0) && ingen(k.b ?? 0)))
}

export function laegSammen(liste: Beloebspar[]): Beloebspar {
  const sum = (felt: 'a' | 'b') => {
    const med = liste.filter((x) => x[felt] != null)
    return med.length ? med.reduce((t, x) => t + x[felt]!, 0) : null
  }
  return { a: sum('a'), b: sum('b') }
}

export interface Kolonne {
  navn: string
  under?: string
  /** Tallet og en mindre linje under det */
  vis: (x: Beloebspar) => [string, string?]
}

function forskel({ a, b }: Beloebspar): [string, string?] {
  if (a == null && b == null) return ['–']
  const d = (b ?? 0) - (a ?? 0)
  const tekst = Math.abs(d) < 0.05 ? '0' : fortegn(d, Math.abs(d) < 100 ? 1 : 0)
  // Procenten siger ikke noget, når beløbet er småt, og er til at misforstå, når det er en indtægt
  const p = a != null && b != null && a >= 0.5 && b >= 0 ? aendring(a, b) : null
  return [tekst, p != null && Math.abs(p) < 1000 ? procent(p) : undefined]
}

/** Kolonnerne i tabellen for et år */
export function kolonner(aar: number): Kolonne[] {
  const a = (navn: string, under?: string): Kolonne => ({ navn, under, vis: (x) => [beloeb(x.a)] })
  const b = (navn: string, under?: string): Kolonne => ({ navn, under, vis: (x) => [beloeb(x.b)] })
  if (aar === NAESTE) return [a(`${NU}`, 'finanslov'), b(`${NAESTE}`, 'forslag'), { navn: 'Ændring', vis: forskel }]
  if (aar === NU) return [a('Bevilling')]
  return [a('Bevilling', 'endelig'), b('Forbrug'), { navn: 'Forskel', vis: forskel }]
}

/** Overskrifterne i CSV-filen for de to beløb */
export function csvBeloeb(aar: number): [string, string] {
  if (aar === NAESTE) return [`${NU} omregnet (mio. kr.)`, `Forslag ${NAESTE} (mio. kr.)`]
  if (aar === NU) return [`Finanslov ${NU} (mio. kr.)`, '']
  return [`Endelig bevilling ${aar} (mio. kr.)`, `Forbrug ${aar} (mio. kr.)`]
}

/** Kontiene grupperet efter område, fx 11.31, i nummerorden */
export function omraader(f: Finanslov, konti: Kontopost[], aar: number): { kode: string; navn: string; konti: Kontopost[] }[] {
  const grupper = new Map<string, Kontopost[]>()
  for (const k of konti) {
    const o = k.kode.slice(0, 4)
    const liste = grupper.get(o)
    if (liste) liste.push(k)
    else grupper.set(o, [k])
  }
  return [...grupper]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([kode, liste]) => ({
      kode,
      navn: f.omraader[aar][kode] ?? '',
      konti: liste.sort((a, b) => a.kode.localeCompare(b.kode)),
    }))
}

function ingen(x: number): boolean {
  return Math.abs(x) < 0.05
}

/** Negative beløb er penge, staten får ind */
function med(x: number): string {
  return x < 0 ? `en indtægt på ${kr(-x)}` : kr(x)
}

/** Hovedbudskabet om en enkelt konto */
export function fundKonto(k: Kontodetalje, linje: Kontolinje): string {
  return saetninger(budskab(k, linje))
}

function budskab(k: Kontodetalje, linje: Kontolinje): string {
  const z = k.forslag && 'f2027' in k.forslag ? k.forslag : null
  if (!k.aar.length) {
    return z ? `Kontoen er ny i finanslovforslaget for ${NAESTE}${ingen(z.f2027) ? ' og har ikke fået penge endnu' : ` med ${med(z.f2027)}`}.` : ''
  }
  const nyeste = k.aar[k.aar.length - 1]
  if (nyeste.aar < NU) {
    return `Kontoen findes ikke efter ${linje.slut}. Den endelige bevilling var ${ingen(nyeste.endelig) ? 'nul' : med(nyeste.endelig)} i ${nyeste.aar}.`
  }
  const nu = ingen(nyeste.endelig) ? `Der er ingen bevilling i ${NU}.` : `Finansloven for ${NU} har ${med(nyeste.endelig)} på kontoen.`
  if (!z) return `${nu} Den er ikke med i finanslovforslaget for ${NAESTE}.`
  if (ingen(z.f2027)) return `${nu} I finanslovforslaget for ${NAESTE} er den nul.`
  const p = z.b2026 > 0.5 && z.f2027 > 0 ? aendring(z.b2026, z.f2027) : null
  const flyttet = z.type === 'flyttet' ? ', når flyttede opgaver er regnet med' : ''
  const udvikling = p == null ? '' : p === 0 ? ', det samme som i år' : `, ${tal(Math.abs(p))} procent ${p > 0 ? 'mere' : 'mindre'}${flyttet}`
  return `${nu} Forslaget for ${NAESTE} har ${med(z.f2027)}${udvikling}.`
}

const TYPER: Record<string, string> = {
  'Driftsbev.': 'Driftsbevilling',
  'Reservationsbev.': 'Reservationsbevilling',
  'Selvejebev.': 'Selvejebevilling',
  'Anlægsbev.': 'Anlægsbevilling',
  Lovbunden: 'Lovbunden bevilling',
}

export function bevillingstype(type: string): string {
  return TYPER[type] ?? (type || 'Anden bevilling')
}
