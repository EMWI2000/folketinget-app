/** Opslag i Folketingets åbne data (OData). Tjenesten giver højst 100 rækker ad gangen og højst to niveauer i expand. */
const API = 'https://oda.ft.dk/api/'
const SIDE = 100
const TIDSGRAENSE = 25_000

export interface Opslag {
  filter?: string
  select?: string
  expand?: string
  orderby?: string
  top?: number
  skip?: number
  /** Tæl alle rækker, der passer, også dem ud over de hentede */
  tael?: boolean
}

export interface Svar<T> {
  value: T[]
  antal: number | null
}

export class OdaFejl extends Error {
  readonly status: number
  constructor(status: number, entitet: string) {
    super(`Folketingets data svarede ${status} på ${entitet}`)
    this.status = status
  }
}

/** Tekst i et filter. Et enkelt anførselstegn skrives dobbelt. */
export function tekst(s: string): string {
  return `'${s.replace(/'/g, "''")}'`
}

/** "(felt eq 1 or felt eq 2)" */
export function enAf(felt: string, vaerdier: (number | string)[]): string {
  return `(${vaerdier.map((v) => `${felt} eq ${typeof v === 'number' ? v : tekst(v)}`).join(' or ')})`
}

/** "(substringof('ord',titel) or substringof('ord',resume))" */
export function indeholder(ord: string, felter: string[]): string {
  return `(${felter.map((f) => `substringof(${tekst(ord)},${f})`).join(' or ')})`
}

function adresse(entitet: string, o: Opslag): string {
  const dele: [string, string | number | undefined][] = [
    ['$filter', o.filter],
    ['$select', o.select],
    ['$expand', o.expand],
    ['$orderby', o.orderby],
    ['$top', o.top],
    ['$skip', o.skip || undefined],
    ['$inlinecount', o.tael ? 'allpages' : undefined],
  ]
  const q = dele.filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${encodeURIComponent(v!)}`)
  return `${API}${encodeURI(entitet)}${q.length ? `?${q.join('&')}` : ''}`
}

async function kald(entitet: string, o: Opslag, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const stop = new AbortController()
  const ur = setTimeout(() => stop.abort(new Error('Folketingets data svarede ikke i tide')), TIDSGRAENSE)
  const afbryd = () => stop.abort(signal?.reason)
  signal?.addEventListener('abort', afbryd, { once: true })
  if (signal?.aborted) afbryd()
  try {
    const svar = await fetch(adresse(entitet, o), { signal: stop.signal, headers: { Accept: 'application/json' } })
    if (!svar.ok) throw new OdaFejl(svar.status, entitet)
    return (await svar.json()) as Record<string, unknown>
  } finally {
    clearTimeout(ur)
    signal?.removeEventListener('abort', afbryd)
  }
}

/** Én side rækker, højst 100 */
export async function hent<T>(entitet: string, o: Opslag, signal?: AbortSignal): Promise<Svar<T>> {
  const d = await kald(entitet, o, signal)
  const antal = d['odata.count']
  return { value: (d.value as T[]) ?? [], antal: antal == null ? null : Number(antal) }
}

/** Alle rækker, der passer. Siderne efter den første hentes på én gang. */
export async function hentAlle<T>(entitet: string, o: Opslag, signal?: AbortSignal, hoejst = 2000): Promise<T[]> {
  const foerste = await hent<T>(entitet, { ...o, top: SIDE, tael: true }, signal)
  const ialt = Math.min(foerste.antal ?? 0, hoejst)
  const resten: Promise<Svar<T>>[] = []
  for (let skip = SIDE; skip < ialt; skip += SIDE) resten.push(hent<T>(entitet, { ...o, top: SIDE, skip, tael: true }, signal))
  return [foerste, ...(await Promise.all(resten))].flatMap((s) => s.value)
}

/** Én række ud fra dens nummer. Null, når den ikke findes. */
export async function hentEn<T>(entitet: string, id: number, o: Pick<Opslag, 'expand' | 'select'>, signal?: AbortSignal): Promise<T | null> {
  const { value } = await hent<T>(entitet, { ...o, filter: `id eq ${id}`, top: 1 }, signal)
  return value[0] ?? null
}

/** Antallet af rækker, der passer, uden at hente dem */
export async function tael(entitet: string, filter: string, signal?: AbortSignal): Promise<number> {
  const { antal } = await hent(entitet, { filter, select: 'id', top: 1, tael: true }, signal)
  return antal ?? 0
}
