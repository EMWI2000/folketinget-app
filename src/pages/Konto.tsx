import { Link, Navigate, useParams } from 'react-router-dom'
import { Bjaelker } from '../components/Bjaelker'
import { Hoved, NoegletalRaekke } from '../components/Hoved'
import { Penge } from '../components/Penge'
import { useFinanslov, useInstitutioner, useKonti } from '../data/hooks'
import type { Finanslov, Kontodetalje, Kontolinje } from '../data/typer'
import { bevillingstype, fundKonto } from '../lib/finanslov'
import { beloeb, kontonr, og, tal } from '../lib/format'
import { NAESTE, NU, institutionslink } from '../lib/institution'
import { kolonneantal } from '../lib/tabel'
import Findesikke from './Findesikke'

export default function KontoSide() {
  const { id = '' } = useParams()
  const f = useFinanslov()
  const linje = f.konti.find((k) => k.id === id)
  if (linje) return <Visning linje={linje} f={f} />
  // Et kontonummer, der ikke længere er i brug, fører til den seneste konto med det nummer
  const samme = f.konti.filter((k) => k.kode === id || k.forslag?.[0] === id).sort((a, b) => b.slut - a.slut)[0]
  return samme ? <Navigate to={`/konto/${samme.id}`} replace /> : <Findesikke />
}

function Visning({ linje, f }: { linje: Kontolinje; f: Finanslov }) {
  const k = useKonti(linje.id.slice(0, 2)).find((x) => x.id === linje.id)!
  const institution = useInstitutioner().find((r) => r.kode === linje.institution)
  const nyeste = k.aar.length ? k.aar[k.aar.length - 1] : null
  const aar = linje.forslag ? NAESTE : linje.slut
  const kode = linje.forslag?.[0] ?? linje.kode
  const pp = kode.slice(0, 2)
  const forslag = k.forslag && 'f2027' in k.forslag ? k.forslag : null
  const lukket = [...k.aar].reverse().find((a) => a.aar < NU)
  const skiftet = nummerskift(linje)
  return (
    <>
      <Hoved
        lang={k.navn.length > 40}
        titel={k.navn}
        sti={
          <>
            <Link to={`/finanslov?aar=${aar}&p=${pp}`}>{f.paragraffer[aar][pp]}</Link>
            {[' ', f.omraader[aar][kode.slice(0, 4)], kontonr(kode), k.type && bevillingstype(k.type)].filter(Boolean).join(' · ')}
          </>
        }
        fund={fundKonto(k, linje)}
        note={skiftet}
      >
        <NoegletalRaekke
          liste={[
            { navn: `Bevilling ${lukket?.aar ?? NU - 1}`, tal: beloeb(lukket?.endelig), under: 'mio. kr., endelig' },
            { navn: `Forbrug ${lukket?.aar ?? NU - 1}`, tal: beloeb(lukket?.forbrug), under: 'mio. kr.' },
            { navn: `Finanslov ${NU}`, tal: beloeb(nyeste?.aar === NU ? nyeste.endelig : null), under: 'mio. kr., vedtaget' },
            { navn: `Forslag ${NAESTE}`, tal: beloeb(forslag?.f2027), under: 'mio. kr., fra oktober 2026' },
          ]}
        />
        {institution && (
          <p className="mt-6">
            Kontoen hører til <Link to={institutionslink(institution)}>{institution.navn}</Link>.
          </p>
        )}
      </Hoved>
      <section className="band sektion">
        <div className="delt">
          <div>
            <Penge serie={k} navn={k.navn} />
          </div>
          {k.aar.length > 0 && <Arter k={k} f={f} />}
        </div>
      </section>
      {k.under.length > 0 && <Underkonti k={k} />}
    </>
  )
}

function nummerskift(linje: Kontolinje): string | undefined {
  const grupper = new Map<string, number[]>()
  for (const [aar, kode] of Object.entries(linje.andreKoder ?? {})) grupper.set(kode, [...(grupper.get(kode) ?? []), Number(aar)])
  const dele = [...grupper].map(([kode, aar]) => `${kontonr(kode)} i ${aar.length > 1 ? `${aar[0]}–${aar[aar.length - 1]}` : aar[0]}`)
  if (linje.forslag && linje.forslag[0] !== linje.kode) dele.push(`${kontonr(linje.kode)} til og med ${linje.slut}`)
  return dele.length ? `Kontoen havde et andet nummer før: ${og(dele)}.` : undefined
}

const HOEJST_ARTER = 8

/** Hvad pengene bruges på, i det seneste år med tal */
function Arter({ k, f }: { k: Kontodetalje; f: Finanslov }) {
  const aar = k.aar[k.aar.length - 1].aar
  const poster = Object.entries(k.standard)
    .map(([art, tal]) => ({ art, navn: f.standardkonti[art] ?? `Standardkonto ${art}`, v: tal[aar]?.[0] ?? 0 }))
    .filter((x) => Math.abs(x.v) >= 0.05)
  const udgifter = poster.filter((x) => x.v > 0).sort((a, b) => b.v - a.v)
  const indtaegter = poster.filter((x) => x.v < 0).sort((a, b) => a.v - b.v)
  const vis = (liste: typeof poster) =>
    liste.slice(0, HOEJST_ARTER).map((x) => ({ id: x.art, navn: x.navn, vaerdi: Math.abs(x.v), tekst: tal(Math.abs(x.v), 1) }))
  return (
    <div>
      <h2>Udgifter i {aar}</h2>
      <p className="under">{aar === NU ? 'Vedtaget finanslov' : 'Endelig bevilling'}, mio. kr.</p>
      {udgifter.length ? <Bjaelker liste={vis(udgifter)} /> : <p className="tom">Ingen udgifter.</p>}
      {indtaegter.length > 0 && (
        <>
          <h2 className="mt-9">Indtægter i {aar}</h2>
          <Bjaelker liste={vis(indtaegter)} />
        </>
      )}
    </div>
  )
}

function Underkonti({ k }: { k: Kontodetalje }) {
  const aar = [...new Set(k.under.flatMap(([, , v]) => Object.keys(v)))].sort()
  return (
    <section className="band sektion">
      <div>
        <h2>Underkonti</h2>
        <p className="under">Endelig bevilling i mio. kr. For {NU} er det den vedtagne finanslov.</p>
        <div className="rul" role="region" aria-label="Underkonti" tabIndex={0}>
          <table className="aarstabel mt-3" style={kolonneantal(aar.length)}>
            <thead>
              <tr>
                <th scope="col">Underkonto</th>
                {aar.map((y) => (
                  <th scope="col" key={y}>
                    {y}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {k.under.map(([nr, navn, v]) => (
                <tr key={nr + navn}>
                  <td>
                    {navn}
                    <small>{nr}</small>
                  </td>
                  {aar.map((y) => (
                    <td key={y}>{tal(v[y], 1)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}
