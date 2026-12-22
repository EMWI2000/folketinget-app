/** Beregninger og tekster om en institutions eller en kontos penge. */
import type { Aar, Forslag, Institution, Serie } from '../data/typer'
import { adressetekst, aendring, fortegn, kontonr, kr, kvartalstekst, og, saetninger, tal, talord } from './format'

/** Året for den nyeste vedtagne finanslov i data */
export const NU = 2026
/** Året for finanslovforslaget */
export const NAESTE = 2027
/** Lovforslaget til finanslov for 2027. De vedtagne tal ligger endnu ikke i data. */
export const FINANSLOV_2027 = { sag: 106037, nr: 'L 73', vedtaget: '2026-12-17' }

export type Maal = 'bevilling' | 'udgifter'

export function sidste(r: Serie): Aar {
  return r.aar[r.aar.length - 1]
}

export function institutionslink(r: Pick<Institution, 'kode' | 'navn'>): string {
  return `/institution/${r.kode}-${adressetekst(r.navn)}`
}

/** Det første og det nyeste kvartal i løntallene. Testen i data.test.ts holder øje med, at de passer til data. */
export const FOERSTE_KVARTAL = '2024 K1'
export const NYESTE_KVARTAL = '2026 K3'

function loental(r: Institution, kvartal: string) {
  return r.loen.find(([periode]) => periode === kvartal)
}

/** Årsværk i det nyeste kvartal. Null, når Lønoverblik ikke har tal for institutionen. */
export function aarsvaerk(r: Institution): number | null {
  return loental(r, NYESTE_KVARTAL)?.[1] ?? null
}

/** Gennemsnitlig månedsløn i det nyeste kvartal. Null, når Lønoverblik ikke har tal for institutionen. */
export function maanedsloen(r: Institution): number | null {
  return loental(r, NYESTE_KVARTAL)?.[2] ?? null
}

/** Årsværk med en forklaring på, hvad tallet er, eller hvorfor det mangler */
export function aarsvaerkstekst(r: Institution): { tal: string; under: string } {
  const nu = aarsvaerk(r)
  if (nu != null) {
    const foer = loental(r, FOERSTE_KVARTAL)
    return { tal: tal(nu), under: foer ? `${fortegn(nu - foer[1], 0)} siden ${kvartalstekst(FOERSTE_KVARTAL)}` : kvartalstekst(NYESTE_KVARTAL) }
  }
  const sidst = r.loen[r.loen.length - 1]
  return { tal: '–', under: sidst ? `sidste tal er ${tal(sidst[1])} i ${kvartalstekst(sidst[0])}` : 'findes ikke i kilden' }
}

/** Hvad der vides om løn og ansatte, når det nyeste kvartal mangler */
export function udenLoental(r: Institution): string {
  const sidst = r.loen[r.loen.length - 1]
  const loen = r.udgifter.find(([navn]) => navn === 'Løn')
  return [
    `Lønoverblik, som tallene om ansatte kommer fra, har ingen tal for ${r.navn}${sidst ? ` i ${kvartalstekst(NYESTE_KVARTAL)}` : ''}.`,
    sidst && `I ${kvartalstekst(sidst[0])} var der ${tal(sidst[1])} årsværk med en månedsløn på ${tal(sidst[2])} kr. i gennemsnit.`,
    loen && loen[1] > 0 && `Finansloven sætter ${kr(loen[1])} af til løn i 2026.`,
  ]
    .filter(Boolean)
    .join(' ')
}

/** Udviklingen fra den vedtagne finanslov for 2020 til 2026 i procent. Null, når opgaverne ikke er de samme. */
export function siden2020(r: Institution): number | null {
  const foerste = r.aar[0]
  const nu = sidste(r)
  if (foerste.aar !== 2020 || r.flyttet.length) return null
  if (r.indtaegtsdaekket) {
    const v = foerste.vedtagetUdgifter
    return v != null && v > 0 ? aendring(v, nu.udgifter) : null
  }
  const v = foerste.vedtaget
  return v != null && v > 0 && nu.endelig > 0 ? aendring(v, nu.endelig) : null
}

export interface Naeste {
  fra: number
  til: number
  procent: number | null
}

/** Udviklingen fra 2026 til forslaget for 2027 med de samme opgaver i begge år */
export function til2027(r: Institution): Naeste | null {
  const z = r.forslag
  if (z.type === 'nedlagt' || z.type === 'samlet') return null
  const fra = r.indtaegtsdaekket ? z.b2026Udgifter : z.b2026
  const til = r.indtaegtsdaekket ? z.f2027Udgifter : z.f2027
  return { fra, til, procent: fra > 0 && til >= 0 ? aendring(fra, til) : null }
}

function ingen(x: number): boolean {
  return Math.abs(x) < 0.05
}

/** Én søjle i diagrammet over årene */
export interface Soejle {
  aar: number
  slags: 'aar' | 'forslag' | 'overslag'
  /** Endelig bevilling, forslag eller overslag */
  beloeb: number
  /** Null, når det vedtagne og det ændrede ikke kan skilles ad */
  vedtaget: number | null
  aendret: number | null
  forbrug: number | null
  /** Beløbet regnet om til de opgaver, institutionen fik bagefter. Kun for år med flyttede opgaver. */
  omregnet: number | null
  flyttet: boolean
}

function harOverslag(z: Forslag | undefined): z is Extract<Forslag, { overslag: unknown }> {
  return z != null && 'overslag' in z
}

export function soejler(r: Serie, maal: Maal): Soejle[] {
  const udg = maal === 'udgifter'
  const z = harOverslag(r.forslag) ? r.forslag : undefined
  const ud: Soejle[] = r.aar.map((a) => {
    const nyeste = a.aar === NU
    const omregnet2027 = nyeste && z?.type === 'flyttet'
    const beloeb = udg ? a.udgifter : a.endelig
    const vedtaget = nyeste ? beloeb : udg ? (a.vedtagetUdgifter ?? a.vedtaget) : a.vedtaget
    const kanDeles = nyeste || (a.aendret != null && vedtaget != null)
    const forbrug = udg ? (a.forbrugUdgifter ?? a.forbrug) : a.forbrug
    let omregnet: number | null = null
    if (omregnet2027) omregnet = udg ? z.b2026Udgifter : z.b2026
    else if (!udg && r.flyttet.includes(a.aar)) omregnet = a.omregnet ?? null
    return {
      aar: a.aar,
      slags: 'aar',
      beloeb,
      vedtaget: kanDeles ? (vedtaget ?? null) : null,
      aendret: kanDeles && vedtaget != null ? beloeb - vedtaget : null,
      forbrug: forbrug ?? null,
      omregnet,
      flyttet: omregnet2027 || r.flyttet.includes(a.aar),
    }
  })
  if (z) {
    const tom = { vedtaget: null, aendret: null, forbrug: null, omregnet: null, flyttet: false }
    ud.push({ ...tom, aar: NAESTE, slags: 'forslag', beloeb: udg ? z.f2027Udgifter : z.f2027 })
    for (const [aar, netto, udgifter] of z.overslag) ud.push({ ...tom, aar, slags: 'overslag', beloeb: udg ? udgifter : netto })
  }
  return ud
}

function sammenlignet(p: number): string {
  return p === 0 ? 'det samme som' : `${tal(Math.abs(p))} procent ${p > 0 ? 'mere' : 'mindre'} end`
}

/** Hovedbudskabet om institutionens penge i 2026 */
export function fund(r: Institution): string {
  return saetninger(budskab(r))
}

function budskab(r: Institution): string {
  const nu = sidste(r)
  const p = siden2020(r)
  if (ingen(nu.endelig) && ingen(nu.udgifter)) {
    const foer = r.aar.filter((a) => a.aar < NU && a.endelig > 0).pop()
    return `Får ingen penge i finansloven for 2026.${foer ? ` I ${foer.aar} var bevillingen ${kr(foer.endelig)}.` : ''}`
  }
  if (r.indtaegtsdaekket) {
    const udvikling = p == null ? '' : `, ${sammenlignet(p)} i finansloven for 2020`
    return `Dækker næsten alle udgifter med egne indtægter. Udgifterne er ${kr(nu.udgifter)} i 2026${udvikling}.`
  }
  if (r.flyttet.length) {
    return `Får ${kr(nu.endelig)} i 2026. Opgaver er flyttet til eller fra institutionen undervejs, så udviklingen kan ikke læses direkte af tallene.`
  }
  if (p == null) {
    const fra = r.aar[0].aar
    return `Får ${kr(nu.endelig)} i 2026.${fra > 2020 ? ` Kontoen findes først fra ${fra}.` : ''}`
  }
  return `Får ${kr(nu.endelig)} i 2026, ${sammenlignet(p)} i finansloven for 2020.`
}

/** Hvad forslaget for 2027 betyder for institutionen */
export function fundNaeste(r: Institution): string {
  return saetninger(budskabNaeste(r))
}

function budskabNaeste(r: Institution): string {
  const z = r.forslag
  if (z.type === 'nedlagt') return ''
  if (z.type === 'samlet') return `Den samlede enhed får ${kr(z.f2027)} i finanslovforslaget for 2027.`
  const x = til2027(r)!
  if (ingen(x.til)) return `Der er ${ingen(x.fra) ? 'heller ikke' : 'ingen'} penge til institutionen i finanslovforslaget for 2027.`
  const flyttet = z.type === 'flyttet' ? ', når flyttede opgaver er regnet med i begge år' : ''
  const udvikling = x.procent == null ? '' : `, ${sammenlignet(x.procent)} i 2026${flyttet}`
  return r.indtaegtsdaekket
    ? `I finanslovforslaget for 2027 er de ${kr(x.til)}${udvikling}.`
    : `Finanslovforslaget for 2027 giver ${kr(x.til)}${udvikling}.`
}

const AARSAG = ' Det sker med aktstykker og den årlige lov om tillægsbevilling.'

/** Beløbene er rundet af til 0,1 mio. kr., så mindre ændringer end dette kan være afrunding */
export const AFRUNDING = 0.15

/** Hvor meget bevillingen er blevet ændret, efter at finansloven var vedtaget */
export function fundAendret(r: Serie): string {
  const aar = r.aar.filter((a): a is Aar & { aendret: number } => a.aar < NU && a.aendret != null)
  if (!aar.length) return 'Ændringen i årets løb kan ikke opgøres, fordi kontoen eller opgaverne er lavet om.'
  const op = aar.filter((a) => a.aendret > AFRUNDING)
  const ned = aar.filter((a) => a.aendret < -AFRUNDING)
  const sum = aar.reduce((t, a) => t + a.aendret, 0)
  const flereAar = aar.length > 1
  if (!op.length && !ned.length) {
    if (aar.some((a) => !ingen(a.aendret))) {
      return `Bevillingen er højst ændret med 0,1 mio. kr. i årets løb i ${flereAar ? `de ${talord(aar.length)} år, der kan opgøres` : aar[0].aar}.`
    }
    return `Bevillingen er ikke ændret i årets løb i ${flereAar ? `nogen af de ${talord(aar.length)} år, der kan opgøres` : aar[0].aar}.`
  }
  const m = aar.reduce((x, a) => (Math.abs(a.aendret) > Math.abs(x.aendret) ? a : x))
  const stoerst = ` Mest i ${m.aar}: ${fortegn(m.aendret, Math.abs(m.aendret) < 100 ? 1 : 0)} mio. kr.`
  const naar = !flereAar ? `${aar[0].aar}` : aar.length === 6 ? 'alle seks år' : `alle de ${talord(aar.length)} år, der kan opgøres`
  if (op.length === aar.length || ned.length === aar.length) {
    return `Folketinget har ${op.length ? 'hævet' : 'sænket'} bevillingen i årets løb i ${naar}, i alt ${kr(Math.abs(sum))}${flereAar ? stoerst : ''}${AARSAG}`
  }
  const enAar = (n: number) => (n === 1 ? 'ét' : talord(n))
  if (!op.length || !ned.length) {
    const n = op.length || ned.length
    return `Folketinget har ${op.length ? 'hævet' : 'sænket'} bevillingen i årets løb i ${enAar(n)} af de ${talord(aar.length)} år, der kan opgøres, i alt ${kr(Math.abs(sum))}${n > 1 ? stoerst : ''}${AARSAG}`
  }
  return `I årets løb har Folketinget hævet bevillingen i ${enAar(op.length)} år og sænket den i ${enAar(ned.length)}.${stoerst}${AARSAG}`
}

export interface Kontoperiode {
  fra: number
  til: number
  konti: string[]
}

/** Hvilke konti institutionen har haft, og hvornår */
export function kontoperioder(r: Institution): Kontoperiode[] {
  const ud: Kontoperiode[] = []
  const tilfoej = (aar: number, konti: string[]) => {
    const foer = ud[ud.length - 1]
    if (foer && foer.konti.join() === konti.join()) foer.til = aar
    else ud.push({ fra: aar, til: aar, konti })
  }
  for (const a of r.aar) tilfoej(a.aar, a.konti)
  if (r.forslag.type !== 'nedlagt' && r.forslag.konti.join() !== ud[ud.length - 1].konti.join()) tilfoej(NAESTE, r.forslag.konti)
  return ud
}

/** Hvor godt tallene passer med finanslovens egen gentagelse af dem to år senere */
export function kontroltekst(r: Institution): string {
  const kontrol = r.aar.filter((a) => a.afvigelse != null)
  if (!kontrol.length) return 'Institutionen er for ny til at blive kontrolleret.'
  const ens = kontrol.filter((a) => Math.abs(a.afvigelse!) < 0.05)
  if (ens.length === kontrol.length) {
    return `Her er tallene ens på kronen i ${kontrol.length > 1 ? `alle ${talord(kontrol.length)} år` : 'det ene år'}, der kan kontrolleres.`
  }
  const start = `Her er de ens i ${talord(ens.length)} af ${talord(kontrol.length)} år.`
  if (!r.flyttet.length) {
    return `${start} Forskellen i ${kontrol.length - ens.length === 1 ? 'det sidste år' : 'de øvrige'} er under 1 procent.`
  }
  const omregnet = r.aar.filter((a) => r.flyttet.includes(a.aar) && a.omregnet != null).map((a) => `${a.aar}-beløbet til ${tal(a.omregnet, 1)}`)
  return `${start} Opgaver er flyttet efter ${og(r.flyttet)}. Finansloven har senere omregnet ${og(omregnet)} mio. kr.`
}

export function kontonumre(konti: string[]): string {
  return og(konti.map(kontonr))
}
