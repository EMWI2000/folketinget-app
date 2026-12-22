/** Formaterne i public/data. Filerne laves af programmerne i data/. Beløb er mio. kr. */

export interface Aar {
  aar: number
  konti: string[]
  /** Endelig bevilling efter årets ændringer. For 2026 er det den vedtagne finanslov. */
  endelig: number
  udgifter: number
  indtaegter: number
  forbrug?: number
  forbrugUdgifter?: number
  forbrugIndtaegter?: number
  vedtaget?: number
  vedtagetUdgifter?: number
  /** Beløbet, som finansloven gentager det to år senere, regnet om til den nye kontoplan */
  omregnet?: number
  /** Forskellen på det omregnede og det oprindelige beløb. 0 betyder, at tallene er ens. */
  afvigelse?: number
  /** Endelig bevilling minus vedtaget finanslov. Findes kun, når opgaverne er de samme. */
  aendret?: number
}

/** [år, bevilling, udgifter] */
export type Overslag = [number, number, number]

export type Forslag =
  | { type: 'nedlagt' }
  | { type: 'samlet'; konti: string[]; navn: string; sammenMed: string[]; b2026: number; f2027: number }
  | {
      type: 'ens' | 'flyttet' | 'ny'
      konti: string[]
      b2026: number
      b2026Udgifter: number
      f2027: number
      f2027Udgifter: number
      overslag: Overslag[]
    }

/** Det, diagrammet og teksterne skal bruge. Både institutioner og konti har det. */
export interface Serie {
  aar: Aar[]
  flyttet: number[]
  forslag?: Forslag
}

export interface Soegning {
  ord: string[]
  moenster: string
  versaler: boolean
}

export interface Institution extends Serie {
  kode: string
  navn: string
  alias: string
  note: string
  ministerium: string
  ministerium2026: string
  forslag: Forslag
  /** [udgiftstype, beløb i finansloven for 2026] */
  udgifter: [string, number][]
  /** [kontonummer, navn, beløb]: konti i samme område, som ikke er regnet med */
  andreKonti: [string, string, number][]
  /** Dækker næsten alle udgifter med egne indtægter */
  indtaegtsdaekket: boolean
  /** [kvartal, årsværk, gennemsnitlig månedsløn] */
  loen: [string, number, number][]
  /** [personalegruppe, årsværk, gennemsnitlig månedsløn] i det nyeste kvartal */
  grupper: [string, number, number][]
  departement: boolean
  spoergsmaal: number
  soeg: Soegning | null
}

export interface Kontolinje {
  id: string
  navn: string
  kode: string
  /** Sidste år, kontoen findes */
  slut: number
  /** Endelig bevilling 2020–2026 */
  endelig: (number | null)[]
  /** Forbrug 2020–2025 */
  forbrug: (number | null)[]
  andreKoder?: Record<string, string>
  /** [kontonummer i forslaget, 2026 omregnet, 2027] */
  forslag?: [string, number, number]
  institution?: string
}

export interface Finanslov {
  aar: number[]
  hovedtal: { udgifter: number; indtaegter: number; overskud: number }
  standardkonti: Record<string, string>
  indtaegtskonti: string[]
  paragraffer: Record<string, Record<string, string>>
  omraader: Record<string, Record<string, string>>
  /** 2020–2026: [endelig bevilling, forbrug]. 2027: [2026 omregnet, 2027] */
  summer: Record<string, Record<string, [number, number | null]>>
  konti: Kontolinje[]
}

export interface Kontodetalje extends Serie {
  id: string
  navn: string
  type: string
  /** [nummer, navn, {år: endelig bevilling}] */
  under: [string, string, Record<string, number>][]
  /** {standardkonto: {år: [bevilling, forbrug]}}, udgifter er positive og indtægter negative */
  standard: Record<string, Record<string, [number, number | null]>>
}

interface Afstemning {
  ens: number
  ialt: number
}

/** Hvor godt kilderne passer sammen, talt op af data/byg.py */
export interface Kontrol {
  /** Institutionernes bevilling mod det beløb, finansloven gentager to år senere */
  institutionsaar: Afstemning & { flyttet: number }
  /** Bevillingen for 2025 i finanslovsfilen mod statsregnskabet, alle konti */
  bevilling2025: Afstemning
  /** Konti i finansloven for 2026, der er genfundet i forslaget for 2027 */
  genfundet2027: Afstemning
}

export type Opdeling = 'pkat' | 'pkat_klasse' | 'pkat_stilling' | 'pkat_loentrin' | 'pkat_klasse_loentrin' | 'pkat_stilling_loentrin' | 'stilling'
export type Dimension = 'gruppe' | 'klasse' | 'stilling' | 'trin'
export type Loendel = 'basis' | 'pension' | 'centrale' | 'lokale' | 'midlertidige' | 'engangs' | 'plustid' | 'andre'

export interface Arbejdsplads {
  /** Pladsen på listen, som rækkerne henviser til */
  nr: number
  kode: string
  navn: string
  ministerium: string
  type: 'Departement' | 'Styrelse' | 'Andet'
  /** Har en institutionsside med samme kode */
  side: boolean
  konti: string[]
}

/** Én opdeling af løndata. Rækkerne ligger som én liste pr. kolonne, fordi det fylder mindst. Løn er kr. om måneden pr. årsværk. */
export interface Loenfil {
  /** Fx "2026 K1", ældste først */
  perioder: string[]
  dimensioner: Dimension[]
  navne: Partial<Record<Dimension, string[]>>
  enheder: Arbejdsplads[]
  /** {kvartal: [årsværk, månedsløn]} for alle i den groveste opdeling, som har flest med */
  ialt: Record<string, [number, number]>
  /** Det samme for det nyeste kvartal pr. type */
  typer: Record<Arbejdsplads['type'], [number, number]>
  /** {kvartal: årsværk pr. arbejdsplads} i den groveste opdeling */
  daekning: Record<string, number[]>
  raekker: Record<'enhed' | 'periode' | 'aarsvaerk' | 'samlet' | Loendel, number[]> & Partial<Record<Dimension, number[]>>
}

export type Svarstatus = 'ubesvaret' | 'besvaret' | 'samraad' | 'mundtligt' | 'trukket' | 'afventer'

export interface Spoergsmaal {
  type: 'spoergsmaal'
  dok: number
  /** Datoen for svaret, eller for spørgsmålet, når der ikke er svaret */
  dato: string
  stillet: string
  emne: string
  svar: Svarstatus
  spoergere: string[]
  nr: string
  url: string | null
  institutioner: string[]
}

export interface Stemmetal {
  vedtaget: boolean
  dato: string
  for: number
  imod: number
  hverken: number
}

export interface Sagspost {
  type: 'lovforslag' | 'beslutningsforslag' | 'forespoergsel' | 'aktstykke'
  dato: string
  emne: string
  status: string
  nr: string
  /** Sagens nummer i Folketingets åbne data */
  sag: number
  institutioner: string[]
  paragraf?: string
  afstemning?: Stemmetal
}

export type Post = Spoergsmaal | Sagspost

export interface Omtale {
  hentet: string
  fra: string
  /** {navn: [aktørnummer, parti]} */
  medlemmer: Record<string, [number | null, string]>
  poster: Post[]
}
