/** Browserens lager. Det kan være slået fra eller fyldt, så siden skal virke uden. */
export function laesLager<T>(noegle: string, standard: T): T {
  try {
    const raa = localStorage.getItem(noegle)
    return raa == null ? standard : (JSON.parse(raa) as T)
  } catch {
    return standard
  }
}

export function gemLager(noegle: string, vaerdi: unknown): void {
  try {
    localStorage.setItem(noegle, JSON.stringify(vaerdi))
  } catch {
    // Uden lager husker siden ikke valget til næste besøg
  }
}
