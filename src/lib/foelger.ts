/** Det, brugeren følger. Listen ligger i browseren og bliver ikke sendt nogen steder hen. */
import { useSyncExternalStore } from 'react'
import { gemLager, laesLager } from './lager'

const NOEGLE = 'ft-watchlist'

export interface Fulgt {
  id: string
  label: string
  type: 'institution' | 'ministerium' | 'sagstype' | 'emneord' | 'fritekst'
  /** Institutionens kontonummer */
  kode?: string
  createdAt: string
}

let gemt: Fulgt[] | null = null
const lyttere = new Set<() => void>()

function laes(): Fulgt[] {
  if (!gemt) {
    const raa = laesLager<unknown>(NOEGLE, [])
    gemt = Array.isArray(raa) ? (raa as Fulgt[]).filter((x) => x && typeof x.label === 'string' && typeof x.id === 'string') : []
  }
  return gemt
}

function skriv(liste: Fulgt[]) {
  gemt = liste
  gemLager(NOEGLE, liste)
  for (const f of lyttere) f()
}

function lyt(f: () => void) {
  // Ændringer i en anden fane skal også ses her
  const andenFane = (e: StorageEvent) => {
    if (e.key !== NOEGLE) return
    gemt = null
    f()
  }
  lyttere.add(f)
  window.addEventListener('storage', andenFane)
  return () => {
    lyttere.delete(f)
    window.removeEventListener('storage', andenFane)
  }
}

export function useFulgte(): Fulgt[] {
  return useSyncExternalStore(lyt, laes)
}

export function foelg(x: Pick<Fulgt, 'label' | 'type' | 'kode'>): void {
  const ens = (y: Fulgt) => y.type === x.type && (x.kode ? y.kode === x.kode : y.label.toLowerCase() === x.label.toLowerCase())
  if (laes().some(ens)) return
  skriv([{ ...x, id: `${x.type}-${x.kode ?? x.label}-${Date.now()}`, createdAt: new Date().toISOString() }, ...laes()])
}

export function foelgIkke(id: string): void {
  skriv(laes().filter((x) => x.id !== id))
}
