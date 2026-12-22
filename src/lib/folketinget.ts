/** Folketingets åbne data oversat til sidens sprog. */

export interface Periode {
  id: number
  kode: string
  titel: string
  startdato: string
  slutdato: string
}

export interface OdaTrin {
  id: number
  titel: string
  dato: string | null
  Afstemning?: OdaAfstemning[]
}

export interface OdaAfstemning {
  id: number
  nummer: number
  typeid: number
  vedtaget: boolean
  konklusion: string | null
}

export interface OdaAktoer {
  id: number
  typeid: number
  navn: string
}

export interface OdaSag {
  id: number
  typeid: number
  periodeid: number
  titel: string
  titelkort: string | null
  nummer: string | null
  resume: string | null
  opdateringsdato: string
  afstemningskonklusion: string | null
  paragrafnummer: number | null
  paragraf: string | null
  afgørelse: string | null
  afgørelsesdato: string | null
  afgørelsesresultatkode: string | null
  lovnummer: string | null
  lovnummerdato: string | null
  retsinformationsurl: string | null
  Sagsstatus?: { status: string }
  Periode?: Periode
  Sagstrin?: OdaTrin[]
  SagAktør?: { id: number; rolleid: number; Aktør: OdaAktoer }[]
  EmneordSag?: { Emneord: { id: number; emneord: string } }[]
}

export interface OdaDokument {
  id: number
  titel: string
  dato: string
  typeid: number
  spørgsmålsid: number | null
  spørgsmålsordlyd?: string | null
  Fil?: { filurl: string | null; titel?: string; versionsdato?: string }[]
  SagDokument?: { Sag: Pick<OdaSag, 'id' | 'nummer' | 'titelkort' | 'typeid' | 'periodeid'> }[]
  DokumentAktør?: { rolleid: number; Aktør: Pick<OdaAktoer, 'id' | 'navn'> }[]
}

/** Numrene på sagstyperne */
export const TYPE = {
  forespoergsel: 2,
  lovforslag: 3,
  almdel: 4,
  beslutningsforslag: 5,
  raadsmoede: 6,
  kommissionsforslag: 7,
  aktstykke: 8,
  vedtagelse: 9,
  p20: 10,
  redegoerelse: 11,
  statsrevisorer: 13,
} as const

export const SAGSTYPER: Record<number, string> = {
  1: 'Udvalgssag',
  2: 'Forespørgsel',
  3: 'Lovforslag',
  4: 'Udvalgsspørgsmål (alm. del)',
  5: 'Beslutningsforslag',
  6: 'Rådsmøde i EU',
  7: 'Forslag fra EU-Kommissionen',
  8: 'Aktstykke',
  9: 'Forslag til vedtagelse',
  10: '§\u00a020-spørgsmål',
  11: 'Redegørelse',
  12: 'Indkaldelse af stedfortræder',
  13: 'Sag fra Statsrevisorerne',
}

const STATUS: Record<string, string> = {
  '1. beh./Henvist til udvalg': 'Førstebehandlet, ligger i udvalg',
  '1. beh./Direkte til 2. beh.': 'Førstebehandlet',
  '1. beh. afbrudt/henvist til udvalg': 'Førstebehandlingen er afbrudt, ligger i udvalg',
  '2. beh./Henvist til udvalg': 'Andenbehandlet, ligger i udvalg',
  '2. beh. afbrudt/henvist til udvalg': 'Andenbehandlingen er afbrudt, ligger i udvalg',
  '2. beh./Direkte til 3. beh.': 'Andenbehandlet',
  '3. beh. afbrudt/henvist til udvalg': 'Tredjebehandlingen er afbrudt, ligger i udvalg',
  '3.beh./Vedtaget': 'Vedtaget',
  '3. beh./Forkastet': 'Forkastet',
  '2. beh/Vedtaget': 'Vedtaget',
  '2. beh./Forkastet': 'Forkastet',
  '2. beh./Bortfaldet': 'Bortfaldet',
  '1. (eneste) behandling/Vedtaget': 'Vedtaget',
  '1. (eneste) behandling/Forkastet': 'Forkastet',
  'Eneste behandling/Vedtaget': 'Vedtaget',
  Fremsat: 'Fremsat, ikke behandlet endnu',
  'Fremsat/henvist til udvalg': 'Fremsat, ligger i udvalg',
  Delt: 'Delt i flere forslag',
  'Besvaret, endeligt': 'Besvaret',
  'Besvaret, foreløbigt': 'Foreløbigt besvaret',
}

export function statustekst(raa: string | undefined): string {
  const z = raa?.trim() ?? ''
  return STATUS[z] ?? z
}

const PARTIER: Record<string, string> = {
  S: 'Socialdemokratiet',
  SF: 'Socialistisk Folkeparti',
  V: 'Venstre',
  M: 'Moderaterne',
  KF: 'Det Konservative Folkeparti',
  EL: 'Enhedslisten',
  DD: 'Danmarksdemokraterne',
  RV: 'Radikale Venstre',
  ALT: 'Alternativet',
  DF: 'Dansk Folkeparti',
  LA: 'Liberal Alliance',
  BP: 'Borgernes Parti',
  IA: 'Inuit Ataqatigiit',
  N: 'Naleraq',
  SP: 'Sambandsflokkurin',
  JF: 'Javnaðarflokkurin',
  SIU: 'Siumut',
  NB: 'Nye Borgerlige',
  FG: 'Frie Grønne',
  KD: 'Kristendemokraterne',
  UFG: 'Uden for folketingsgrupperne',
}

/** "KF" bliver til "Det Konservative Folkeparti", og "Navn (UFG)" til "Navn (uden for grupperne)" */
export function partinavn(kort: string): string {
  return PARTIER[kort] ?? kort.replace(/ \(UFG\)$/, ' (uden for grupperne)')
}

/** Den samling, der er i gang. Er der ingen, vælges den nyeste, der er begyndt. */
export function nuvaerendeSamling(perioder: Periode[], idag: string): Periode | undefined {
  return perioder.find((p) => p.startdato.slice(0, 10) <= idag) ?? perioder[perioder.length - 1]
}

/** Første dag i samlingen, der er i gang, som "2026-10-06" */
export function samlingstart(p: Periode): string {
  return p.startdato.slice(0, 10)
}

const FT_MAPPE: Record<number, [mappe: string, foran: string]> = {
  2: ['forespoergsel', 'F'],
  3: ['lovforslag', 'L'],
  5: ['beslutningsforslag', 'B'],
  8: ['aktstykke', 'aktstk.'],
  10: ['spoergsmaal', 'S'],
  11: ['redegoerelse', 'R'],
}

/** Sagens side på ft.dk. Null, når adressen ikke kan regnes ud. */
export function ftlink(sag: Pick<OdaSag, 'typeid' | 'nummer' | 'Periode'>): string | null {
  const mappe = FT_MAPPE[sag.typeid]
  const m = /^([^\d]*?)\s*(\d+)\s*([A-Z]?)$/.exec(sag.nummer?.trim() ?? '')
  if (!mappe || !m || !sag.Periode) return null
  const [navn, foran] = mappe
  if (m[1].toLowerCase() !== foran.toLowerCase()) return null
  return `https://www.ft.dk/samling/${sag.Periode.kode}/${navn}/${foran}${m[2]}${m[3]}/index.htm`
}

export type Stemmevalg = 'for' | 'imod' | 'hverken'

export interface Stemmegruppe {
  valg: Stemmevalg
  antal: number
  /** Partier og enkelte medlemmer, som de står i Folketingets konklusion */
  hvem: string[]
}

export interface Udfald {
  vedtaget: boolean
  grupper: Stemmegruppe[]
}

const STEMMEMOENSTRE: [Stemmevalg, string][] = [
  ['for', 'For stemte'],
  ['imod', '(?<!eller )imod stemte'],
  ['hverken', 'hverken for eller imod stemte'],
]

/** Læser "Forslaget er vedtaget. For stemte 105 (S, V …), imod stemte 0 …" */
export function laesKonklusion(raa: string | null | undefined): Udfald | null {
  const k = (raa ?? '').replace(/\s+/g, ' ')
  const vedtaget = /er (enstemmigt )?vedtaget/.test(k) ? true : k.includes('forkastet') ? false : null
  const grupper: Stemmegruppe[] = []
  for (const [valg, ord] of STEMMEMOENSTRE) {
    const m = new RegExp(`${ord} (\\d+)(?: \\(((?:[^()]|\\([^()]*\\))*)\\))?`).exec(k)
    if (!m) return null
    const hvem = (m[2] ?? '')
      .split(/, | og /)
      .map((t) => t.trim())
      .filter(Boolean)
    grupper.push({ valg, antal: Number(m[1]), hvem })
  }
  if (vedtaget == null) return null
  return { vedtaget, grupper }
}

/** Gør en titel til et emne: "REU alm. del - svar på spm. 200 om opfølgning, fra justitsministeren" bliver til "Opfølgning" */
export function emne(titel: string): string {
  const t = titel
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^Aktstykke om /, '')
    .replace(/^[A-ZÆØÅ0-9]{2,5} alm\. del - /, '')
    .replace(/^(foreløbigt |endeligt |supplerende )?svar på /i, '')
    .replace(/^((MFU|Samråds|Spm\.\/MFU|Ministersamråds)[- ]?)?\s*(spm\.?|spørgsmål)( nr\.)?(\s+[A-ZÆØÅ]{0,3}\s?\d+)?[,:]?\s*/i, '')
    .replace(/^(om|:)[,:]?\s+/i, '')
    .replace(/,?\s*(til|fra) (den |det )?[a-zæøå,\- ]*(minister(en)?|udvalget)( og [a-zæøå,\- ]*ministeren)?\.?$/, '')
    .trim()
    .replace(/(?<!m\.v|mv|m\.m|mm|m\.fl|mfl|kr)\.$/, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export interface Trin {
  dato: string
  tekst: string
}

const VIGTIGE_TRIN =
  /^(Fremsættelse|Anmeldelse|Fremme|1\. behandling|Fortsættelse|Betænkning|Tillægsbetænkning|2\. |3\. behandling|Forhandling|Beretning|Tilbagetagelse|Aktstykke|Afgørelse|Afgjort|Spørgsmål|Svar|Besvar)/
const TRINNAVN: Record<string, string> = {
  'Fortsættelse [afstemning]': 'Afstemning',
  '2. (sidste) behandling': '2. og sidste behandling',
  'Anmeldelse (i salen)': 'Anmeldelse',
}

/** De trin i sagens forløb, der siger noget, i rækkefølge og uden gentagelser */
export function forloeb(trin: OdaTrin[]): Trin[] {
  const ud: Trin[] = []
  const medDato = trin.filter((t): t is OdaTrin & { dato: string } => t.dato != null)
  for (const t of medDato.sort((a, b) => a.dato.localeCompare(b.dato) || a.id - b.id)) {
    const navn = t.titel.replace(/\s+/g, ' ').replace(/^[ ,]+|[ ,]+$/g, '')
    if (!VIGTIGE_TRIN.test(navn) || navn.length >= 60) continue
    const nyt = { dato: t.dato.slice(0, 10), tekst: TRINNAVN[navn] ?? navn }
    if (!ud.some((x) => x.dato === nyt.dato && x.tekst === nyt.tekst)) ud.push(nyt)
  }
  return ud
}

export const ROLLER: Record<number, string> = {
  2: 'Ordfører for forslagsstillerne',
  4: 'Sendt af',
  5: 'Medspørger',
  6: 'Ministerium',
  10: 'Spørger',
  11: 'Henvist til',
  14: 'Minister',
  15: 'Forespørger',
  16: 'Forslagsstiller',
  17: 'Stillet til',
  19: 'Fremsat af',
  23: 'Besvaret af',
}

/** Resuméet, renset for mellemrum og for den faste tekst, der ikke er et resumé */
export function resume(raa: string | null | undefined): string {
  const t = (raa ?? '').replace(/[ \t]+/g, ' ').trim()
  return /^Emneord påført\.?$/i.test(t) ? '' : t
}

const AFGOERELSER: Record<string, string> = {
  TU: 'Tiltrådt af et enigt udvalg',
  TF: 'Tiltrådt af et flertal',
  TE: 'Taget til efterretning',
  IK: 'Ikke tiltrådt',
}

/** Finansudvalgets svar på et aktstykke. Null, så længe det ikke er afgjort. */
export function afgoerelse(s: Pick<OdaSag, 'afgørelsesresultatkode' | 'Sagsstatus'>): string | null {
  const kode = s.afgørelsesresultatkode?.trim()
  if (kode) return AFGOERELSER[kode] ?? s.Sagsstatus?.status ?? kode
  const status = s.Sagsstatus?.status
  return !status || status === 'Ikke afgjort' || status === 'Anmeldt' ? null : status
}

/** Samler ord og fjerner tegn, der forstyrrer en søgning. "L 73" og "l73" bliver til et sagsnummer. */
export function laesSoegning(q: string): { nummer: string | null; ord: string[] } {
  const renset = q.trim().replace(/\s+/g, ' ')
  const m = /^(L|B|F|S|US|V|R|Aktstk\.?|Aktstykke)\s?(\d{1,5})\s?([A-Z])?$/i.exec(renset)
  if (m) {
    const foran = /^akt/i.test(m[1]) ? 'Aktstk.' : m[1].toUpperCase()
    return { nummer: `${foran} ${m[2]}${m[3] ? ` ${m[3].toUpperCase()}` : ''}`, ord: [] }
  }
  return { nummer: null, ord: renset.split(' ').filter((o) => o.length > 1).slice(0, 6) }
}

export function medlemslink(id: number): string {
  return `/folketinget/medlem/${id}`
}

export interface Profil {
  parti: string
  partikort: string
  /** "Folketingsmedlem for Venstre i Østjyllands Storkreds fra 13. november 2007." */
  valgt: string[]
  minister: string[]
}

/** Uddrag af medlemmets biografi. Kun det, der handler om det politiske hverv. */
export function laesBiografi(xml: string | null): Profil | null {
  if (!xml) return null
  const dok = new DOMParser().parseFromString(xml, 'text/xml')
  if (dok.querySelector('parsererror')) return null
  const tekst = (sti: string) => dok.querySelector(sti)?.textContent?.trim() ?? ''
  const liste = (sti: string) =>
    [...dok.querySelectorAll(sti)].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)
  return {
    parti: tekst('party'),
    partikort: tekst('partyShortname'),
    valgt: liste('constituencies > constituency'),
    minister: liste('ministers > minister'),
  }
}
