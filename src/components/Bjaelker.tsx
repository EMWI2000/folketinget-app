import type { ReactNode } from 'react'

export interface Bjaelke {
  id: string
  navn: ReactNode
  vaerdi: number
  tekst: string
}

/** Vandrette bjælker med navn og tal. Bjælken måles op mod den største i listen. */
export function Bjaelker({ liste }: { liste: Bjaelke[] }) {
  const stoerst = Math.max(...liste.map((x) => x.vaerdi), 0) || 1
  return (
    <ol className="bjaelker">
      {liste.map((x) => (
        <li key={x.id}>
          <span>{x.navn}</span>
          <b>{x.tekst}</b>
          <i className="bjaelke" style={{ width: `${Math.max(0.6, (x.vaerdi / stoerst) * 100)}%` }} />
        </li>
      ))}
    </ol>
  )
}
