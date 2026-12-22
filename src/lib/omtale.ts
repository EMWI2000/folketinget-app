/** Spørgsmål og sager, der nævner institutionerne, og fletning af det nyeste fra Folketinget. */
import type { Institution, Post, Sagspost, Soegning, Spoergsmaal, Stemmetal, Svarstatus } from '../data/typer'
import { TYPE, emne, laesKonklusion, statustekst } from './folketinget'
import type { OdaDokument, OdaSag } from './folketinget'
import { antal, dato } from './format'

export const POSTTYPER: Record<Post['type'], string> = {
  spoergsmaal: 'Spørgsmål',
  lovforslag: 'Lovforslag',
  beslutningsforslag: 'Beslutningsforslag',
  forespoergsel: 'Forespørgsel',
  aktstykke: 'Aktstykke',
}

const SAGSTYPE_TIL_POST: Record<number, Sagspost['type']> = {
  [TYPE.lovforslag]: 'lovforslag',
  [TYPE.beslutningsforslag]: 'beslutningsforslag',
  [TYPE.forespoergsel]: 'forespoergsel',
  [TYPE.aktstykke]: 'aktstykke',
}

export const SVARTEKST: Record<Svarstatus, string> = {
  ubesvaret: 'Ikke besvaret',
  besvaret: 'Besvaret',
  samraad: 'Besvares mundtligt i samråd',
  mundtligt: 'Besvaret mundtligt',
  trukket: 'Trukket tilbage',
  afventer: 'Afventer svar',
}

export function erSpoergsmaal(p: Post): p is Spoergsmaal {
  return p.type === 'spoergsmaal'
}

/** Spørgsmål, som ministeren ikke har svaret på */
export function udenSvar(p: Post): boolean {
  return erSpoergsmaal(p) && (p.svar === 'ubesvaret' || p.svar === 'afventer')
}

export function svartekst(p: Spoergsmaal): string {
  return p.svar === 'besvaret' ? `Besvaret ${dato(p.dato)}` : SVARTEKST[p.svar]
}

export function udfaldstekst(v: Stemmetal): string {
  return `${v.vedtaget ? 'Vedtaget' : 'Forkastet'} ${dato(v.dato)} med ${antal(v.for, 'stemme', 'stemmer')} for og ${v.imod} imod`
}

export function moenster(s: Soegning): RegExp {
  return new RegExp(s.moenster, s.versaler ? '' : 'i')
}

/** De institutioner, en tekst nævner */
export function naevnte(tekst: string, institutioner: Institution[]): Institution[] {
  return institutioner.filter((r) => r.soeg && moenster(r.soeg).test(tekst))
}

/** Tæller op og giver de hyppigste først */
export function hyppigste<T>(liste: T[], hoejst = Infinity): [T, number][] {
  const optalt = new Map<T, number>()
  for (const x of liste) optalt.set(x, (optalt.get(x) ?? 0) + 1)
  return [...optalt].sort((a, b) => b[1] - a[1]).slice(0, hoejst)
}

const SPOERGERROLLER = [12, 6, 3]

function spoergere(d: OdaDokument): string[] {
  for (const rolle of SPOERGERROLLER) {
    const navne = (d.DokumentAktør ?? []).filter((a) => a.rolleid === rolle && !/minister/i.test(a.Aktør.navn)).map((a) => a.Aktør.navn)
    if (!navne.length) continue
    const personer = [...new Set(navne)].filter((n) => !/udvalg/i.test(n))
    return personer.length ? personer.slice(0, 2) : ['Udvalget']
  }
  return []
}

const SVAR = 17
const SPOERGSMAALSTYPER = [13, 16]

/**
 * Lægger nye spørgsmål og svar oven i de gemte. Et svar er sit eget dokument og peger på spørgsmålet
 * med spørgsmålsid, så det finder det spørgsmål, der allerede er på listen.
 */
export function fletDokumenter(poster: Post[], dokumenter: OdaDokument[], kode: string): Post[] {
  const spm = new Map<number, Spoergsmaal>()
  for (const p of poster) if (erSpoergsmaal(p)) spm.set(p.dok, p)
  const url = (d: OdaDokument) => d.Fil?.find((f) => f.filurl)?.filurl ?? null
  const nr = (d: OdaDokument) => {
    const sag = d.SagDokument?.[0]?.Sag
    return sag?.nummer || sag?.titelkort || ''
  }
  for (const d of dokumenter.filter((x) => SPOERGSMAALSTYPER.includes(x.typeid))) {
    const dag = d.dato.slice(0, 10)
    const foer = spm.get(d.id)
    if (foer) {
      if (!foer.institutioner.includes(kode)) spm.set(d.id, { ...foer, institutioner: [...foer.institutioner, kode] })
      continue
    }
    spm.set(d.id, {
      type: 'spoergsmaal', dok: d.id, dato: dag, stillet: dag, emne: emne(d.titel),
      svar: /^(minister)?samråd/i.test(d.titel) ? 'samraad' : 'afventer',
      spoergere: spoergere(d), nr: nr(d), url: url(d), institutioner: [kode],
    })
  }
  for (const d of dokumenter.filter((x) => x.typeid === SVAR)) {
    const dag = d.dato.slice(0, 10)
    const id = d.spørgsmålsid ?? d.id
    const foer = spm.get(id)
    if (foer) {
      if (foer.svar !== 'besvaret' || dag > foer.dato) spm.set(id, { ...foer, svar: 'besvaret', dato: dag, url: url(d) ?? foer.url })
    } else {
      spm.set(id, {
        type: 'spoergsmaal', dok: id, dato: dag, stillet: dag, emne: emne(d.titel), svar: 'besvaret',
        spoergere: spoergere(d), nr: nr(d), url: url(d), institutioner: [kode],
      })
    }
  }
  return nyesteFoerst([...spm.values(), ...poster.filter((p) => !erSpoergsmaal(p))])
}

export function sagspost(s: OdaSag, institutioner: string[]): Sagspost {
  const type = SAGSTYPE_TIL_POST[s.typeid]
  const udfald = laesKonklusion(s.afstemningskonklusion)
  const stemmer = (v: 'for' | 'imod' | 'hverken') => udfald!.grupper.find((g) => g.valg === v)!.antal
  return {
    type, dato: s.opdateringsdato.slice(0, 10), emne: emne(s.titelkort || s.titel), status: statustekst(s.Sagsstatus?.status),
    nr: s.nummer ?? '', sag: s.id, institutioner,
    ...(type === 'aktstykke' && s.paragrafnummer != null ? { paragraf: String(s.paragrafnummer).padStart(2, '0') } : {}),
    ...(udfald ? { afstemning: { vedtaget: udfald.vedtaget, dato: s.opdateringsdato.slice(0, 10), for: stemmer('for'), imod: stemmer('imod'), hverken: stemmer('hverken') } } : {}),
  }
}

/** Opdaterer de gemte sager med den nyeste status og lægger nye til */
export function fletSager(poster: Post[], sager: OdaSag[], kode: string | null): Post[] {
  const efterSag = new Map<number, Sagspost>()
  for (const p of poster) if (!erSpoergsmaal(p)) efterSag.set(p.sag, p)
  for (const s of sager) {
    const foer = efterSag.get(s.id)
    const institutioner = new Set(foer?.institutioner)
    if (kode) institutioner.add(kode)
    const ny = sagspost(s, [...institutioner])
    // Datoen for afstemningen er kendt fra de gemte data, men ikke her
    if (foer?.afstemning && ny.afstemning) ny.afstemning.dato = foer.afstemning.dato
    efterSag.set(s.id, ny)
  }
  return nyesteFoerst([...poster.filter(erSpoergsmaal), ...efterSag.values()])
}

export function nyesteFoerst(poster: Post[]): Post[] {
  return [...poster].sort((a, b) => b.dato.localeCompare(a.dato) || b.nr.localeCompare(a.nr, 'da', { numeric: true }))
}
