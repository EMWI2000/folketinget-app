import { useState } from 'react'
import type { Serie } from '../data/typer'
import { NU, fundAendret, soejler } from '../lib/institution'
import type { Maal, Soejle } from '../lib/institution'
import { fortegn, tal } from '../lib/format'
import { Aarsgraf } from './Aarsgraf'

const VALG: [Maal, string][] = [
  ['bevilling', 'Bevilling'],
  ['udgifter', 'Udgifter i alt'],
]

interface Props {
  serie: Serie
  navn: string
  startMed?: Maal
}

/** Bevilling og forbrug år for år som diagram og tabel */
export function Penge({ serie, navn, startMed = 'bevilling' }: Props) {
  const [maal, setMaal] = useState<Maal>(startMed)
  const liste = soejler(serie, maal)
  const harForslag = liste.some((x) => x.slags === 'forslag')
  return (
    <>
      <div className="linje">
        <h2>Fra finanslov til forbrug</h2>
        <div className="knapper" role="group" aria-label="Vælg beløb">
          {VALG.map(([v, tekst]) => (
            <button key={v} type="button" className="knap" aria-pressed={v === maal} onClick={() => setMaal(v)}>
              {tekst}
            </button>
          ))}
        </div>
      </div>
      <p className="under">
        Mio. kr. i løbende priser.
        {harForslag &&
          ' 2027 er forslaget fra oktober 2026, ikke den vedtagne finanslov. Budgetoverslagene for 2028–2030 er i 2027-priser.'}
      </p>
      <Aarsgraf soejler={liste} beskrivelse={`Søjlediagram over ${maal === 'bevilling' ? 'bevilling' : 'udgifter'} og forbrug pr. år for ${navn}`} />
      {serie.aar.some((a) => a.aar < NU) && <p className="pointe">{fundAendret(serie)}</p>}
      <details className="mt-3.5">
        <summary>Vis tallene som tabel</summary>
        <Aarstabel soejler={liste} />
      </details>
    </>
  )
}

function bemaerkning(x: Soejle): string | null {
  if (x.slags === 'overslag') return 'overslag'
  if (x.slags === 'forslag') return 'forslag'
  return x.flyttet ? 'opgaver flyttet' : null
}

function Aarstabel({ soejler: liste }: { soejler: Soejle[] }) {
  return (
    <div className="rul">
      <table>
        <thead>
          <tr>
            <th scope="col">År</th>
            <th scope="col">Finanslov</th>
            <th scope="col">Ændret</th>
            <th scope="col">Endelig</th>
            <th scope="col">Forbrug</th>
          </tr>
        </thead>
        <tbody>
          {liste.map((x) => (
            <tr key={x.aar}>
              <td>
                {x.aar}
                {bemaerkning(x) && <small>{bemaerkning(x)}</small>}
              </td>
              <td>{tal(x.slags === 'aar' ? x.vedtaget : x.beloeb, 1)}</td>
              <td>{x.aar < NU && x.aendret != null ? fortegn(x.aendret) : '–'}</td>
              <td>{x.aar < NU ? tal(x.beloeb, 1) : '–'}</td>
              <td>{tal(x.forbrug, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
