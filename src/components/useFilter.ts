import type { SetURLSearchParams } from 'react-router-dom'

/** Valg på en liste gemmes i adressen, så de kan deles og overlever tilbageknappen */
export function useFilter(setSoegning: SetURLSearchParams) {
  /** Sætter ét valg og sletter dem, der hører til det gamle, fx sidetallet */
  const vaelg = (navn: string, vaerdi: string, nulstil: string[] = []) => {
    setSoegning(
      (foer) => {
        const ny = new URLSearchParams(foer)
        for (const n of nulstil) ny.delete(n)
        if (vaerdi) ny.set(navn, vaerdi)
        else ny.delete(navn)
        return ny
      },
      { replace: true, preventScrollReset: true },
    )
  }
  const ryd = () => setSoegning({}, { replace: true, preventScrollReset: true })
  return { vaelg, ryd }
}
