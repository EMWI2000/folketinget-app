import type { CSSProperties } from 'react'

/** Antallet af kolonner til stilarket, som gør en bred tabel bred nok til dem */
export function kolonneantal(antal: number): CSSProperties {
  return { '--kolonner': antal } as CSSProperties
}
