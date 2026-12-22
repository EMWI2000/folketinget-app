import type { SetURLSearchParams } from 'react-router-dom'

/**
 * Ændringer af valg på en side: siden bliver stående, tilbageknappen fører væk fra den, og valget slår igennem med det samme.
 * Uden flushSync opdaterer routeren med lav prioritet, og så mister felter bogstaver, når man skriver hurtigt.
 */
const PAA_STEDET = { replace: true, preventScrollReset: true, flushSync: true }

/** Valg på en liste gemmes i adressen, så de kan deles og overlever tilbageknappen */
export function useFilter(setSoegning: SetURLSearchParams) {
  const ret = (aendring: (ny: URLSearchParams) => void) =>
    setSoegning((foer) => {
      const ny = new URLSearchParams(foer)
      aendring(ny)
      return ny
    }, PAA_STEDET)
  /** Sætter ét valg og sletter dem, der hører til det gamle, fx sidetallet */
  const vaelg = (navn: string, vaerdi: string, nulstil: string[] = []) =>
    ret((ny) => {
      for (const n of nulstil) ny.delete(n)
      if (vaerdi) ny.set(navn, vaerdi)
      else ny.delete(navn)
    })
  /** Sætter felter, der kan have flere værdier hver */
  const vaelgFlere = (felter: Record<string, string[]>) =>
    ret((ny) => {
      for (const [navn, vaerdier] of Object.entries(felter)) {
        ny.delete(navn)
        for (const v of vaerdier) ny.append(navn, v)
      }
    })
  const ryd = () => setSoegning({}, PAA_STEDET)
  return { vaelg, vaelgFlere, ryd }
}
