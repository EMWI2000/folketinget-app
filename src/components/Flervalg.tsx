import { useState } from 'react'
import { antal, tal } from '../lib/format'
import type { Mulighed } from '../lib/loen'

interface Props {
  navn: string
  /** Fx "personalegrupper" */
  flertal: string
  muligheder: Mulighed[]
  valgte: string[]
  onVaelg: (ny: string[]) => void
}

const VISES = 80
/** Valgene ligger i adressen, så der skal være en grænse */
const HOEJST_ALLE = 100

/** Et felt, der kan foldes ud, søges i og sættes flere krydser i */
export function Flervalg({ navn, flertal, muligheder, valgte, onVaelg }: Props) {
  const [q, setQ] = useState('')
  const ord = q.trim().toLowerCase()
  const passer = ord ? muligheder.filter((x) => x.navn.toLowerCase().includes(ord)) : muligheder
  const skift = (x: string) => onVaelg(valgte.includes(x) ? valgte.filter((v) => v !== x) : [...valgte, x])
  const nye = passer.filter((x) => !valgte.includes(x.navn))
  return (
    <details className="flervalg">
      <summary>
        <span>
          {navn}
          <b>{valgte.length === 0 ? 'Alle' : valgte.length === 1 ? valgte[0] : `${valgte.length} valgt`}</b>
        </span>
      </summary>
      <div>
        <input
          type="search"
          autoComplete="off"
          aria-label={`Søg i ${flertal}`}
          placeholder={`Søg i ${antal(muligheder.length, navn.toLowerCase(), flertal)}`}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <div className="knapper">
          {ord && nye.length > 0 && nye.length + valgte.length <= HOEJST_ALLE && (
            <button type="button" className="tekstknap" onClick={() => onVaelg([...valgte, ...nye.map((x) => x.navn)])}>
              Vælg {nye.length === 1 ? 'den ene' : `alle ${nye.length}`}, der passer
            </button>
          )}
          {valgte.length > 0 && (
            <button type="button" className="tekstknap" onClick={() => onVaelg([])}>
              Ryd {flertal}
            </button>
          )}
        </div>
        <ul className="krydsliste">
          {passer.slice(0, VISES).map((x) => (
            <li key={x.navn}>
              <label className="kryds">
                <input type="checkbox" checked={valgte.includes(x.navn)} onChange={() => skift(x.navn)} />
                <span>{x.navn}</span>
                <span className="meta">{tal(x.aarsvaerk)}</span>
              </label>
            </li>
          ))}
          {!passer.length && <li className="tom">Ingen {flertal} passer til søgningen.</li>}
        </ul>
        {passer.length > VISES && <p className="meta">Søg for at finde de øvrige {tal(passer.length - VISES)}.</p>}
      </div>
    </details>
  )
}
