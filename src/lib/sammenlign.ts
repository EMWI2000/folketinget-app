/** Tal, der stiller institutioner op mod hinanden */
import type { Institution } from '../data/typer'
import { beloeb, kvartalstekst, procent, tal } from './format'
import { NAESTE, NU, NYESTE_KVARTAL, aarsvaerkstekst, maanedsloen, siden2020, sidste, til2027 } from './institution'
import type { Maal } from './institution'

export const HOEJST = 5

interface MedKode {
  kode: string
}

/** Adressens valg, fx "113101,,112301". En tom plads holder farverne på de andre, når én bliver fjernet. */
export function laesValg<T extends MedKode>(tekst: string, alle: T[], hoejst = HOEJST): (T | null)[] {
  const ud: (T | null)[] = []
  for (const kode of tekst.split(',').slice(0, hoejst)) {
    const r = alle.find((x) => x.kode === kode)
    ud.push(r && !ud.includes(r) ? r : null)
  }
  while (ud.length && !ud[ud.length - 1]) ud.pop()
  return ud
}

export function skrivValg(valg: (MedKode | null)[]): string {
  return valg
    .map((r) => r?.kode ?? '')
    .join(',')
    .replace(/,+$/, '')
}

/** Lægger en institution eller arbejdsplads på den første ledige plads */
export function tilfoej<T extends MedKode>(valg: (T | null)[], r: T, hoejst = HOEJST): (T | null)[] {
  if (valg.includes(r)) return valg
  const ledig = valg.indexOf(null)
  if (ledig < 0) return valg.length < hoejst ? [...valg, r] : valg
  return valg.map((x, i) => (i === ledig ? r : x))
}

export interface Aarspunkt {
  aar: number
  v: number
  /** Opgaver er flyttet mellem året før og dette år */
  brud: boolean
}

/** Endelig bevilling i afsluttede år, finansloven for 2026 og forslaget for 2027 */
export function aarspunkter(r: Institution, maal: Maal): Aarspunkt[] {
  const udg = maal === 'udgifter'
  const ud = r.aar.map((a) => ({ aar: a.aar, v: udg ? a.udgifter : a.endelig, brud: r.flyttet.includes(a.aar - 1) }))
  const z = r.forslag
  if (z.type === 'ens' || z.type === 'flyttet' || z.type === 'ny') {
    ud.push({ aar: NAESTE, v: udg ? z.f2027Udgifter : z.f2027, brud: z.type === 'flyttet' })
  }
  return ud
}

/** Det første år, hvor alle har penge, så alle kan sættes til 100. Null, når der ikke er et sådant år. */
export function basisaar(serier: Aarspunkt[][]): number | null {
  const har = (s: Aarspunkt[], aar: number) => s.some((p) => p.aar === aar && p.v >= 1)
  return serier[0]?.map((p) => p.aar).find((aar) => aar <= NU && serier.every((s) => har(s, aar))) ?? null
}

export function somIndeks(punkter: Aarspunkt[], basis: number): Aarspunkt[] {
  const b = punkter.find((p) => p.aar === basis)!.v
  return punkter.map((p) => ({ ...p, v: (p.v / b) * 100 }))
}

const GRUPPER: [string, RegExp][] = [
  ['Løn', /^Løn$/],
  ['Køb og drift', /^(Øvrig drift|Vareforbrug|Køb hos andre statslige institutioner)$/],
  ['It', /^It$/],
  ['Husleje og leasing', /^Husleje/],
  ['Tilskud og overførsler', /^(Tilskud|Overførsler) /],
]

export interface Andel {
  navn: string
  /** Procent af institutionens udgifter, i samme rækkefølge som institutionerne */
  andele: (number | null)[]
}

/** Hvordan udgifterne i finansloven for 2026 fordeler sig */
export function udgiftsandele(liste: Institution[]): Andel[] {
  const del = (r: Institution, passer: (navn: string) => boolean) => {
    const ialt = r.udgifter.reduce((t, [, v]) => t + v, 0)
    return ialt < 0.05 ? null : (r.udgifter.reduce((t, [navn, v]) => (passer(navn) ? t + v : t), 0) / ialt) * 100
  }
  return [
    ...GRUPPER.map(([navn, m]) => ({ navn, andele: liste.map((r) => del(r, (n) => m.test(n))) })),
    { navn: 'Andet, fx afskrivninger og renter', andele: liste.map((r) => del(r, (n) => !GRUPPER.some(([, m]) => m.test(n)))) },
  ].filter((x) => x.andele.some((a) => a != null && Math.abs(a) >= 0.5))
}

export interface Noegletalslinje {
  navn: string
  under?: string
  vis: (r: Institution) => [string, string?]
}

function aarsag(r: Institution): string {
  return r.flyttet.length ? 'opgaver flyttet' : r.aar[0].aar > 2020 ? `findes fra ${r.aar[0].aar}` : ''
}

export const NOEGLETAL: Noegletalslinje[] = [
  { navn: `Bevilling ${NU}`, under: 'mio. kr., efter egne indtægter', vis: (r) => [beloeb(sidste(r).endelig)] },
  { navn: `Udgifter i alt ${NU}`, under: 'mio. kr.', vis: (r) => [beloeb(sidste(r).udgifter)] },
  {
    navn: 'Ændring siden 2020',
    under: 'vedtagne finanslove',
    vis: (r) => {
      const p = siden2020(r)
      return p == null ? ['–', aarsag(r)] : [procent(p), r.indtaegtsdaekket ? 'udgifter' : undefined]
    },
  },
  {
    navn: `Forslag ${NAESTE}`,
    under: 'mio. kr., fra oktober 2026',
    vis: (r) => ('f2027' in r.forslag && r.forslag.type !== 'samlet' ? [beloeb(r.forslag.f2027)] : ['–', r.forslag.type === 'nedlagt' ? 'nedlagt' : 'lagt sammen']),
  },
  {
    navn: `Ændring til ${NAESTE}`,
    under: 'med de samme opgaver i begge år',
    vis: (r) => {
      const p = til2027(r)?.procent
      return p == null ? ['–'] : [procent(p), r.indtaegtsdaekket ? 'udgifter' : undefined]
    },
  },
  {
    navn: 'Forbrug 2025',
    under: 'mio. kr., efter egne indtægter',
    vis: (r) => [beloeb(r.aar.find((a) => a.aar === 2025)?.forbrug)],
  },
  {
    navn: 'Årsværk',
    under: kvartalstekst(NYESTE_KVARTAL),
    vis: (r) => {
      const x = aarsvaerkstekst(r)
      return [x.tal, x.under]
    },
  },
  { navn: 'Månedsløn', under: 'kr. i gennemsnit med pension og tillæg', vis: (r) => [tal(maanedsloen(r))] },
  { navn: 'Spørgsmål i Folketinget', under: 'siden 7. oktober 2025', vis: (r) => (r.soeg ? [tal(r.spoergsmaal)] : ['–', 'kan ikke søges frem']) },
]
