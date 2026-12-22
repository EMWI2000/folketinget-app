/** Levende opslag i Folketingets åbne data. Alt herfra kan fejle, så siderne skal kunne undvære det. */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { TYPE, laesSoegning, nuvaerendeSamling } from '../lib/folketinget'
import type { OdaAfstemning, OdaDokument, OdaSag, Periode } from '../lib/folketinget'
import { idag } from '../lib/format'
import { enAf, hent, hentAlle, hentEn, indeholder, tael, tekst } from '../lib/oda'
import { erSpoergsmaal, fletDokumenter, fletSager, moenster, udenSvar } from '../lib/omtale'
import type { Institution, Omtale, Post } from './typer'

const MINUT = 60_000
const TIME = 60 * MINUT

/* ---------- Samlinger ---------- */

export function usePerioder() {
  return useQuery({
    queryKey: ['oda', 'perioder'],
    queryFn: async ({ signal }) =>
      (await hent<Periode>('Periode', { filter: "type eq 'samling'", orderby: 'startdato desc', top: 30 }, signal)).value,
    staleTime: 24 * TIME,
  })
}

/** Den samling, der er i gang */
export function useSamling(): Periode | undefined {
  const { data } = usePerioder()
  return data && nuvaerendeSamling(data, idag())
}

/* ---------- Nyt om én institution ---------- */

const DOKUMENTFELTER =
  'id,titel,dato,typeid,spørgsmålsid,spørgsmålsordlyd,Fil/filurl,SagDokument/Sag/id,SagDokument/Sag/nummer,SagDokument/Sag/titelkort,DokumentAktør/rolleid,DokumentAktør/Aktør/id,DokumentAktør/Aktør/navn'
const SAGFELTER =
  'id,typeid,periodeid,titel,titelkort,nummer,resume,opdateringsdato,afstemningskonklusion,paragrafnummer,Sagsstatus/status'
/** Flere numre i ét filter gør adressen for lang */
const SVAR_PR_OPSLAG = 14
const HOEJST_SVAR = 42

function dageFoer(iso: string, dage: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dage)
  return d.toISOString().slice(0, 10)
}

async function nyeDokumenter(r: Institution, siden: string, signal: AbortSignal): Promise<OdaDokument[]> {
  if (!r.soeg) return []
  const ord = r.soeg.ord.map((o) => indeholder(o, ['titel', 'spørgsmålsordlyd'])).join(' or ')
  const { value } = await hent<OdaDokument>(
    'Dokument',
    {
      filter: `dato ge datetime'${siden}' and offentlighedskode eq 'O' and ${enAf('typeid', [13, 16, 17])} and (${ord})`,
      expand: 'Fil,SagDokument/Sag,DokumentAktør/Aktør',
      select: DOKUMENTFELTER,
      orderby: 'dato desc',
      top: 100,
    },
    signal,
  )
  const m = moenster(r.soeg)
  return value.filter((d) => m.test(`${d.titel} ${d.spørgsmålsordlyd ?? ''}`))
}

/** Svar, der er kommet på spørgsmål, som stod uden svar, da tallene blev hentet */
async function nyeSvar(spoergsmaal: number[], signal: AbortSignal): Promise<OdaDokument[]> {
  const bundter: number[][] = []
  for (let i = 0; i < Math.min(spoergsmaal.length, HOEJST_SVAR); i += SVAR_PR_OPSLAG) {
    bundter.push(spoergsmaal.slice(i, i + SVAR_PR_OPSLAG))
  }
  const svar = await Promise.all(
    bundter.map((ider) =>
      hent<OdaDokument>(
        'Dokument',
        { filter: `typeid eq 17 and ${enAf('spørgsmålsid', ider)}`, expand: 'Fil', select: 'id,titel,dato,typeid,spørgsmålsid,Fil/filurl', top: 100 },
        signal,
      ),
    ),
  )
  return svar.flatMap((s) => s.value)
}

async function nyeSager(r: Institution, periode: number, signal: AbortSignal): Promise<OdaSag[]> {
  if (!r.soeg) return []
  const ord = r.soeg.ord.map((o) => indeholder(o, ['titel', 'resume'])).join(' or ')
  const typer = enAf('typeid', [TYPE.lovforslag, TYPE.beslutningsforslag, TYPE.forespoergsel])
  const { value } = await hent<OdaSag>(
    'Sag',
    { filter: `periodeid eq ${periode} and ${typer} and (${ord})`, expand: 'Sagsstatus', select: SAGFELTER, orderby: 'id desc', top: 100 },
    signal,
  )
  const m = moenster(r.soeg)
  return value.filter((s) => m.test(`${s.titel} ${s.resume ?? ''}`))
}

async function aktstykkerFor(paragraf: string, periode: number, signal: AbortSignal): Promise<OdaSag[]> {
  return hentAlle<OdaSag>(
    'Sag',
    {
      filter: `typeid eq ${TYPE.aktstykke} and periodeid eq ${periode} and paragrafnummer eq ${Number(paragraf)}`,
      expand: 'Sagsstatus',
      select: SAGFELTER,
      orderby: 'id desc',
    },
    signal,
  )
}

export interface NytOmInstitution {
  /** Alt, der nævner institutionen, og ministeriets aktstykker, nyeste først */
  poster: Post[]
  /** Sandt, når det nyeste fra Folketinget er lagt oven i de gemte data */
  frisk: boolean
}

/** De gemte spørgsmål og sager om institutionen med det nyeste fra Folketinget lagt til */
export function useNytOmInstitution(r: Institution, omtale: Omtale): NytOmInstitution {
  const samling = useSamling()
  const paragraf = r.kode.slice(0, 2)
  const gemte = omtale.poster.filter(
    (p) => p.institutioner.includes(r.kode) || (!erSpoergsmaal(p) && p.type === 'aktstykke' && p.paragraf === paragraf),
  )
  const { data } = useQuery({
    queryKey: ['oda', 'nyt', r.kode, samling?.id],
    enabled: samling != null,
    staleTime: 10 * MINUT,
    queryFn: async ({ signal }) => {
      const ubesvarede = gemte.filter((p) => erSpoergsmaal(p) && udenSvar(p)).map((p) => (erSpoergsmaal(p) ? p.dok : 0))
      // Spørgsmål kan blive lagt ud med en dato, der ligger et par dage tilbage
      const [dokumenter, svar, sager, aktstykker] = await Promise.all([
        nyeDokumenter(r, dageFoer(omtale.hentet, 5), signal),
        nyeSvar(ubesvarede, signal),
        nyeSager(r, samling!.id, signal),
        aktstykkerFor(paragraf, samling!.id, signal),
      ])
      return { dokumenter: [...dokumenter, ...svar], sager, aktstykker }
    },
  })
  if (!data) return { poster: gemte, frisk: false }
  const medSpoergsmaal = fletDokumenter(gemte, data.dokumenter, r.kode)
  return { poster: fletSager(fletSager(medSpoergsmaal, data.sager, r.kode), data.aktstykker, null), frisk: true }
}

/* ---------- Afstemninger ---------- */

export interface Afstemning extends OdaAfstemning {
  Møde: { dato: string } | null
  Sagstrin: { id: number; sagid: number; Sag: Pick<OdaSag, 'id' | 'nummer' | 'titelkort' | 'titel' | 'typeid'> } | null
}

/** De nyeste afgørende afstemninger */
export function useSenesteAfstemninger(hvorMange: number) {
  return useQuery({
    queryKey: ['oda', 'afstemninger', hvorMange],
    queryFn: async ({ signal }) =>
      (
        await hent<Afstemning>(
          'Afstemning',
          { filter: 'typeid eq 1', orderby: 'id desc', top: hvorMange, expand: 'Møde,Sagstrin/Sag' },
          signal,
        )
      ).value,
    staleTime: 10 * MINUT,
  })
}

export interface Stemme {
  id: number
  typeid: number
  Aktør: { id: number; navn: string }
}

/** Hvordan hvert medlem stemte. Hentes først, når nogen beder om det. */
export function useStemmer(afstemning: number, hentes: boolean) {
  return useQuery({
    queryKey: ['oda', 'stemmer', afstemning],
    enabled: hentes,
    queryFn: ({ signal }) =>
      hentAlle<Stemme>('Stemme', { filter: `afstemningid eq ${afstemning}`, expand: 'Aktør', select: 'id,typeid,Aktør/id,Aktør/navn' }, signal),
    staleTime: Infinity,
  })
}

/* ---------- Sager ---------- */

// Uden select følger hele biografien med for hver person på sagen
const ENKELTSAG = [
  'id,typeid,periodeid,titel,titelkort,nummer,resume,opdateringsdato,afstemningskonklusion,paragrafnummer,paragraf',
  'afgørelse,afgørelsesdato,afgørelsesresultatkode,lovnummer,lovnummerdato,retsinformationsurl',
  'Sagsstatus/status,Periode/id,Periode/kode,Periode/titel,EmneordSag/Emneord/id,EmneordSag/Emneord/emneord',
  'Sagstrin/id,Sagstrin/titel,Sagstrin/dato,Sagstrin/Afstemning/id,Sagstrin/Afstemning/nummer,Sagstrin/Afstemning/typeid',
  'Sagstrin/Afstemning/vedtaget,Sagstrin/Afstemning/konklusion',
  'SagAktør/id,SagAktør/rolleid,SagAktør/Aktør/id,SagAktør/Aktør/typeid,SagAktør/Aktør/navn',
].join(',')

export function useSag(id: number) {
  return useQuery({
    queryKey: ['oda', 'sag', id],
    enabled: Number.isInteger(id),
    queryFn: ({ signal }) =>
      hentEn<OdaSag>(
        'Sag',
        id,
        { expand: 'Sagstrin/Afstemning,Sagsstatus,Periode,EmneordSag/Emneord,SagAktør/Aktør', select: ENKELTSAG },
        signal,
      ),
    staleTime: 10 * MINUT,
  })
}

export interface Sagsdokument {
  id: number
  Dokument: { id: number; titel: string; dato: string; typeid: number; Fil: { filurl: string | null; titel: string }[] }
}

export function useSagsdokumenter(id: number) {
  return useQuery({
    queryKey: ['oda', 'sagsdokumenter', id],
    queryFn: async ({ signal }) =>
      hent<Sagsdokument>(
        'SagDokument',
        {
          filter: `sagid eq ${id}`,
          expand: 'Dokument/Fil',
          select: 'id,Dokument/id,Dokument/titel,Dokument/dato,Dokument/typeid,Dokument/Fil/filurl,Dokument/Fil/titel',
          orderby: 'Dokument/dato desc',
          top: 100,
          tael: true,
        },
        signal,
      ),
    staleTime: 10 * MINUT,
  })
}

export interface Sagssoegning {
  q: string
  emneord: string
  type: number | null
  /** Null betyder alle samlinger */
  periode: number | null
  side: number
}

export const SAGER_PR_SIDE = 20
export type Sagsraekke = Pick<
  OdaSag,
  'id' | 'typeid' | 'nummer' | 'titel' | 'titelkort' | 'opdateringsdato' | 'afstemningskonklusion' | 'Sagsstatus' | 'Periode'
>

/** Det filter, en søgning efter sager bliver til */
export function sagsfilter(s: Omit<Sagssoegning, 'side'>): string | undefined {
  const { nummer, ord } = laesSoegning(s.q)
  const dele: string[] = []
  if (s.periode != null) dele.push(`periodeid eq ${s.periode}`)
  if (s.type != null) dele.push(`typeid eq ${s.type}`)
  if (nummer) dele.push(`nummer eq ${tekst(nummer)}`)
  for (const o of ord) dele.push(indeholder(o, ['titel', 'titelkort', 'resume']))
  if (s.emneord) dele.push(`EmneordSag/any(e: e/Emneord/emneord eq ${tekst(s.emneord)})`)
  return dele.join(' and ') || undefined
}

/** Søgningen er null, indtil det er kendt, hvilken samling der er i gang */
export function useSager(soegning: Sagssoegning | null) {
  const s = soegning ?? { q: '', emneord: '', type: null, periode: null, side: 1 }
  return useQuery({
    queryKey: ['oda', 'sager', s],
    enabled: soegning != null,
    queryFn: ({ signal }) =>
      hent<Sagsraekke>(
        'Sag',
        {
          filter: sagsfilter(s),
          expand: 'Sagsstatus,Periode',
          select: 'id,typeid,nummer,titel,titelkort,opdateringsdato,afstemningskonklusion,Sagsstatus/status,Periode/id,Periode/kode,Periode/titel',
          orderby: 'opdateringsdato desc,id desc',
          top: SAGER_PR_SIDE,
          skip: (s.side - 1) * SAGER_PR_SIDE,
          tael: true,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
    staleTime: 5 * MINUT,
  })
}

/* ---------- Aktstykker ---------- */

export type Aktstykke = Pick<
  OdaSag,
  | 'id'
  | 'typeid'
  | 'nummer'
  | 'titel'
  | 'titelkort'
  | 'resume'
  | 'opdateringsdato'
  | 'paragraf'
  | 'paragrafnummer'
  | 'afgørelsesdato'
  | 'afgørelsesresultatkode'
  | 'Sagsstatus'
>

export function useAktstykker(periode: number | null) {
  return useQuery({
    queryKey: ['oda', 'aktstykker', periode],
    enabled: periode != null,
    queryFn: ({ signal }) =>
      hentAlle<Aktstykke>(
        'Sag',
        {
          filter: `typeid eq ${TYPE.aktstykke} and periodeid eq ${periode}`,
          expand: 'Sagsstatus',
          select:
            'id,typeid,nummer,titel,titelkort,resume,opdateringsdato,paragraf,paragrafnummer,afgørelsesdato,afgørelsesresultatkode,Sagsstatus/status',
          orderby: 'id desc',
        },
        signal,
      ),
    staleTime: 10 * MINUT,
  })
}

/** Aktstykkernes PDF-filer: {sagens nummer: adresse}. Det afgjorte aktstykke går forud for det anmeldte. */
export function useAktstykkefiler(periode: number | null) {
  return useQuery({
    queryKey: ['oda', 'aktstykkefiler', periode],
    enabled: periode != null,
    queryFn: async ({ signal }) => {
      const raekker = await hentAlle<{ sagid: number; Dokument: { Fil: { filurl: string | null }[] } }>(
        'SagDokument',
        {
          filter: `Sag/typeid eq ${TYPE.aktstykke} and Sag/periodeid eq ${periode} and Dokument/typeid eq 4`,
          expand: 'Dokument/Fil',
          select: 'sagid,Dokument/Fil/filurl',
          orderby: 'id',
        },
        signal,
      )
      const filer: Record<number, string> = {}
      for (const r of raekker) {
        const url = r.Dokument.Fil.find((f) => f.filurl)?.filurl
        if (url && (!filer[r.sagid] || /afgjort/.test(url))) filer[r.sagid] = url
      }
      return filer
    },
    staleTime: 10 * MINUT,
  })
}

/* ---------- Tal for en samling ---------- */

export interface Samlingstal {
  sager: Record<number, number>
  afstemninger: number
  /** {status: antal} for samlingens lovforslag */
  lovforslag: [string, number][]
}

const TALTE_TYPER = [
  TYPE.lovforslag,
  TYPE.beslutningsforslag,
  TYPE.forespoergsel,
  TYPE.p20,
  TYPE.aktstykke,
  TYPE.redegoerelse,
  TYPE.vedtagelse,
  TYPE.kommissionsforslag,
  TYPE.raadsmoede,
]

export function useSamlingstal(periode: number | null) {
  return useQuery({
    queryKey: ['oda', 'samlingstal', periode],
    enabled: periode != null,
    queryFn: async ({ signal }): Promise<Samlingstal> => {
      const [antal, afstemninger, lovforslag] = await Promise.all([
        Promise.all(TALTE_TYPER.map((t) => tael('Sag', `periodeid eq ${periode} and typeid eq ${t}`, signal))),
        tael('Afstemning', `Møde/periodeid eq ${periode}`, signal),
        hentAlle<{ id: number; Sagsstatus: { status: string } | null }>(
          'Sag',
          { filter: `periodeid eq ${periode} and typeid eq ${TYPE.lovforslag}`, expand: 'Sagsstatus', select: 'id,Sagsstatus/status' },
          signal,
        ),
      ])
      const status = new Map<string, number>()
      for (const s of lovforslag) {
        const navn = s.Sagsstatus?.status ?? 'Ukendt'
        status.set(navn, (status.get(navn) ?? 0) + 1)
      }
      return {
        sager: Object.fromEntries(TALTE_TYPER.map((t, i) => [t, antal[i]])),
        afstemninger,
        lovforslag: [...status].sort((a, b) => b[1] - a[1]),
      }
    },
    staleTime: 30 * MINUT,
  })
}

/* ---------- Medlemmer ---------- */

export interface Medlem {
  id: number
  navn: string
  parti: string
  partinavn: string
  /** Sat, når medlemmet er trådt ud af gruppen */
  slutdato: string | null
}

interface Medlemskab {
  id: number
  startdato: string | null
  slutdato: string | null
  FraAktør: { id: number; navn: string }
  TilAktør: { id: number; navn: string; gruppenavnkort: string | null }
}

const FOLKETINGSGRUPPE = 4
const ROLLE_MEDLEM = 15

/** Alle, der har siddet i en folketingsgruppe i samlingen, med deres nyeste gruppe */
export function useMedlemmer(periode: number | null) {
  return useQuery({
    queryKey: ['oda', 'medlemmer', periode],
    enabled: periode != null,
    queryFn: async ({ signal }): Promise<Medlem[]> => {
      const raekker = await hentAlle<Medlemskab>(
        'AktørAktør',
        {
          filter: `rolleid eq ${ROLLE_MEDLEM} and TilAktør/typeid eq ${FOLKETINGSGRUPPE} and TilAktør/periodeid eq ${periode}`,
          expand: 'FraAktør,TilAktør',
          select: 'id,startdato,slutdato,FraAktør/id,FraAktør/navn,TilAktør/id,TilAktør/navn,TilAktør/gruppenavnkort',
          orderby: 'id',
        },
        signal,
      )
      const nyeste = new Map<number, Medlemskab>()
      for (const r of raekker) {
        const foer = nyeste.get(r.FraAktør.id)
        if (!foer || rang(r) >= rang(foer)) nyeste.set(r.FraAktør.id, r)
      }
      return [...nyeste.values()]
        .map((r) => {
          const udenfor = r.TilAktør.navn.startsWith('Uden for folketingsgrupperne')
          return {
            id: r.FraAktør.id,
            navn: r.FraAktør.navn,
            parti: udenfor ? 'UFG' : (r.TilAktør.gruppenavnkort ?? ''),
            partinavn: udenfor ? 'Uden for folketingsgrupperne' : r.TilAktør.navn,
            slutdato: r.slutdato,
          }
        })
        .sort((a, b) => a.navn.localeCompare(b.navn, 'da'))
    },
    staleTime: 6 * TIME,
  })
}

/** Et medlemskab uden slutdato er det nuværende. Ellers gælder det, der sluttede sidst. */
function rang(m: Medlemskab): string {
  return m.slutdato ?? '9999'
}

export interface Medlemsprofil {
  id: number
  navn: string
  biografi: string | null
}

export function useMedlemsprofil(id: number) {
  return useQuery({
    queryKey: ['oda', 'medlem', id],
    queryFn: ({ signal }) => hentEn<Medlemsprofil>('Aktør', id, { select: 'id,navn,biografi' }, signal),
    staleTime: TIME,
  })
}

export interface MedlemsStemme {
  id: number
  typeid: number
  Afstemning: OdaAfstemning & { Sagstrin: { sagid: number; dato: string | null } | null }
}

export interface MedlemsAfstemning {
  id: number
  stemme: number
  vedtaget: boolean
  typeid: number
  dato: string | null
  sag: Pick<OdaSag, 'id' | 'nummer' | 'titel' | 'titelkort'> | null
}

/** Medlemmets nyeste stemmer. Sagernes titler hentes for sig, fordi tjenesten kun kan slå to led op ad gangen. */
export function useMedlemsStemmer(id: number, hvorMange: number) {
  return useQuery({
    queryKey: ['oda', 'medlemsstemmer', id, hvorMange],
    queryFn: async ({ signal }) => {
      const { value, antal } = await hent<MedlemsStemme>(
        'Stemme',
        { filter: `aktørid eq ${id}`, expand: 'Afstemning/Sagstrin', orderby: 'id desc', top: hvorMange, tael: true },
        signal,
      )
      const numre = [...new Set(value.map((s) => s.Afstemning.Sagstrin?.sagid).filter((n): n is number => n != null))]
      const sager = numre.length
        ? (
            await hent<NonNullable<MedlemsAfstemning['sag']>>(
              'Sag',
              { filter: enAf('id', numre), select: 'id,nummer,titel,titelkort', top: 100 },
              signal,
            )
          ).value
        : []
      const stemmer = value.map((s): MedlemsAfstemning => ({
        id: s.id,
        stemme: s.typeid,
        vedtaget: s.Afstemning.vedtaget,
        typeid: s.Afstemning.typeid,
        dato: s.Afstemning.Sagstrin?.dato ?? null,
        sag: sager.find((x) => x.id === s.Afstemning.Sagstrin?.sagid) ?? null,
      }))
      return { stemmer, antal: antal ?? stemmer.length }
    },
    placeholderData: keepPreviousData,
    staleTime: 10 * MINUT,
  })
}

export interface Medlemssag {
  id: number
  rolleid: number
  Sag: Pick<OdaSag, 'id' | 'typeid' | 'nummer' | 'titel' | 'titelkort' | 'opdateringsdato' | 'Sagsstatus'>
}

/** Sager, som medlemmet selv har rejst: forslag, forespørgsler og § 20-spørgsmål */
export function useMedlemssager(id: number, hvorMange: number) {
  return useQuery({
    queryKey: ['oda', 'medlemssager', id, hvorMange],
    queryFn: ({ signal }) =>
      hent<Medlemssag>(
        'SagAktør',
        {
          filter: `aktørid eq ${id} and ${enAf('rolleid', [16, 19, 10, 15])}`,
          expand: 'Sag/Sagsstatus',
          orderby: 'id desc',
          top: hvorMange,
          tael: true,
        },
        signal,
      ),
    placeholderData: keepPreviousData,
    staleTime: 10 * MINUT,
  })
}
