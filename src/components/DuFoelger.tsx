import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Institution, Omtale } from '../data/typer'
import { foelg, foelgIkke, useFulgte } from '../lib/foelger'
import type { Fulgt } from '../lib/foelger'
import { antal, dato } from '../lib/format'
import { institutionslink } from '../lib/institution'

function adresse(x: Fulgt, r: Institution | undefined): string {
  const soeg = encodeURIComponent(x.label)
  if (r) return institutionslink(r)
  if (x.type === 'ministerium') return `/folketinget/aktstykker?ministerium=${soeg}`
  if (x.type === 'emneord') return `/folketinget/sager?emneord=${soeg}`
  return `/folketinget/sager?q=${soeg}`
}

/** Genveje til de institutioner og ord, brugeren følger */
export function DuFoelger({ institutioner, omtale }: { institutioner: Institution[]; omtale: Omtale }) {
  const fulgte = useFulgte()
  const [ord, setOrd] = useState('')
  const nyt = (r: Institution) => {
    const poster = omtale.poster.filter((p) => p.institutioner.includes(r.kode))
    return poster.length ? `${antal(poster.length, 'sag', 'sager og spørgsmål')}, senest ${dato(poster[0].dato)}` : 'Ikke nævnt endnu'
  }
  return (
    <section className="mb-9" aria-labelledby="du-foelger">
      <h2 id="du-foelger">Du følger</h2>
      {fulgte.length > 0 ? (
        <ul className="liste">
          {fulgte.map((x) => {
            const r = institutioner.find((i) => i.kode === x.kode)
            return (
              <li key={x.id} className="linje midt" style={{ flexWrap: 'nowrap', marginBottom: 0 }}>
                <div>
                  <p>
                    <Link to={adresse(x, r)}>{x.label}</Link>
                  </p>
                  <p className="meta">{r ? nyt(r) : x.type === 'ministerium' ? 'Aktstykker' : 'Søg i alle sager'}</p>
                </div>
                <button type="button" className="tekstknap meta" onClick={() => foelgIkke(x.id)} aria-label={`Følg ikke ${x.label} længere`}>
                  Fjern
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="under">Tryk på Følg på en institutions side, eller skriv et ord her. Listen gemmes kun i din browser.</p>
      )}
      <form
        className="mt-3 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!ord.trim()) return
          foelg({ type: 'fritekst', label: ord.trim() })
          setOrd('')
        }}
      >
        <label className="flex-1">
          Følg et ord
          <input value={ord} onChange={(e) => setOrd(e.target.value)} autoComplete="off" />
        </label>
        <button type="submit" className="knap" disabled={!ord.trim()}>
          Følg
        </button>
      </form>
    </section>
  )
}

/** Knap på institutionens side */
export function Foelgknap({ r }: { r: Institution }) {
  const fulgt = useFulgte().find((x) => x.type === 'institution' && x.kode === r.kode)
  return (
    <button
      type="button"
      className="knap"
      aria-pressed={fulgt != null}
      onClick={() => (fulgt ? foelgIkke(fulgt.id) : foelg({ type: 'institution', label: r.navn, kode: r.kode }))}
    >
      {fulgt ? 'Du følger' : 'Følg'}
    </button>
  )
}
