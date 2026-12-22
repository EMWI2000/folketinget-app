/** Lægger tekst på udklipsholderen. Giver false, hvis browseren ikke tillader det. */
export async function kopier(tekst: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(tekst)
    return true
  } catch {
    return false
  }
}
