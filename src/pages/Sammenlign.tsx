import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Hoved } from '../components/Hoved'
import { Institutionsvalg } from '../components/Institutionsvalg'
import { Linjegraf, Maerke } from '../components/Linjegraf'
import { useFilter } from '../components/useFilter'
import { useInstitutioner } from '../data/hooks'
import type { Institution } from '../data/typer'
import { hentFil, tilCsv } from '../lib/csv'
import { og, tal } from '../lib/format'
import { aksedecimaler } from '../lib/graf'
import { NAESTE, NU, institutionslink } from '../lib/institution'
import type { Maal } from '../lib/institution'
import { HOEJST, NOEGLETAL, aarspunkter, basisaar, laesValg, skrivValg, somIndeks, tilfoej, udgiftsandele } from '../lib/sammenlign'

const FORSLAG: [string, string][] = [
  ['Politi, domstole og fængsler', '112301,114102,113101'],
  ['Skattevæsenet', '093101,093102,093103,093104,093105'],
  ['Forsvarets værn', '122302,122304,122303,122401'],
  ['Universiteterne', '192201,192205,192237,192211,192217'],
  ['Natur og miljø', '272101,232101,273101'],
]

/** En valgt institution med sin faste farve */
interface Valgt {
  r: Institution
  farve: string
}

export default function Sammenlign() {
  const alle = useInstitutioner()
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg } = useFilter(setSoegning)
  const pladser = laesValg(soegning.get('i') ?? '', alle)
  const valgte = pladser.flatMap((r, i): Valgt[] => (r ? [{ r, farve: `var(--serie-${i + 1})` }] : []))
  const saet = (ny: (Institution | null)[]) => vaelg('i', skrivValg(ny))

  return (
    <>
      <Hoved
        titel="Sammenlign institutioner"
        fane={valgte.length ? `${og(valgte.map(({ r }) => r.navn))}, sammenligning` : 'Sammenlign'}
        fund={`Stil op til ${['nul', 'én', 'to', 'tre', 'fire', 'fem'][HOEJST]} institutioner op mod hinanden, og se bevilling, ansatte, løn og udvikling.`}
      />
      <section className="band sektion">
        <div>
          <label className="skift mb-4">
            {valgte.length ? 'Tilføj en institution' : 'Vælg den første institution'}
            <select
              value=""
              disabled={valgte.length >= HOEJST}
              onChange={(e) => saet(tilfoej(pladser, alle.find((r) => r.kode === e.target.value)!))}
            >
              <option value="">{valgte.length >= HOEJST ? `Der kan være ${HOEJST} ad gangen` : 'Vælg …'}</option>
              <Institutionsvalg institutioner={alle.filter((r) => !pladser.includes(r))} />
            </select>
          </label>
          {valgte.length > 0 ? (
            <ul className="valgte" aria-label="Valgte institutioner">
              {valgte.map(({ r, farve }) => (
                <li key={r.kode}>
                  <button type="button" className="knap" onClick={() => saet(pladser.map((x) => (x === r ? null : x)))}>
                    <Maerke farve={farve} />
                    {r.navn}
                    <span aria-hidden="true">×</span>
                    <span className="sr-only">, fjern</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <>
              <h2 className="mt-9">Eller begynd med en af disse</h2>
              <div className="knapper mt-3">
                {FORSLAG.map(([navn, koder]) => (
                  <button key={navn} type="button" className="knap" onClick={() => vaelg('i', koder)}>
                    {navn}
                  </button>
                ))}
              </div>
            </>
          )}
          {valgte.length > 0 && <Noegletal valgte={valgte} />}
        </div>
      </section>
      {valgte.length > 0 && (
        <>
          <Udvikling valgte={valgte} />
          <Fordeling valgte={valgte} />
        </>
      )}
    </>
  )
}

function Hovedraekke({ valgte }: { valgte: Valgt[] }) {
  return (
    <thead>
      <tr>
        <th>
          <span className="sr-only">Tal</span>
        </th>
        {valgte.map(({ r, farve }) => (
          <th key={r.kode} scope="col">
            <Maerke farve={farve} />
            <Link to={institutionslink(r)}>{r.navn}</Link>
          </th>
        ))}
      </tr>
    </thead>
  )
}

const tabelbredde = (antal: number) => ({ minWidth: 170 + antal * 118 })

function Noegletal({ valgte }: { valgte: Valgt[] }) {
  return (
    <>
      <div className="linje mt-9">
        <h2>Nøgletal</h2>
        <button type="button" className="knap" onClick={() => hentTabel(valgte.map(({ r }) => r))}>
          Hent tallene som CSV
        </button>
      </div>
      <div className="rul">
        <table className="modhinanden" style={tabelbredde(valgte.length)}>
          <Hovedraekke valgte={valgte} />
          <tbody>
            {NOEGLETAL.map((n) => (
              <tr key={n.navn}>
                <th scope="row">
                  {n.navn}
                  {n.under && <small>{n.under}</small>}
                </th>
                {valgte.map(({ r }) => {
                  const [stort, lille] = n.vis(r)
                  return (
                    <td key={r.kode}>
                      {stort}
                      {lille && <small>{lille}</small>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

const MAAL: [Maal, string][] = [
  ['bevilling', 'Bevilling'],
  ['udgifter', 'Udgifter i alt'],
]

function Udvikling({ valgte }: { valgte: Valgt[] }) {
  const daekket = valgte.filter(({ r }) => r.indtaegtsdaekket)
  const [maal, setMaal] = useState<Maal>(daekket.length ? 'udgifter' : 'bevilling')
  const [indeks, setIndeks] = useState(valgte.length > 1)
  const serier = valgte.map(({ r, farve }) => ({ r, farve, punkter: aarspunkter(r, maal) }))
  const basis = basisaar(serier.map((s) => s.punkter))
  const somIndekstal = indeks && basis != null
  const aar = [2020, 2021, 2022, 2023, 2024, 2025, NU, NAESTE]
  const brud = valgte.filter(({ r }) => r.flyttet.length || r.forslag.type === 'flyttet').map(({ r }) => r.navn)
  const vis = (v: number) => tal(v, somIndekstal ? 0 : 1)
  return (
    <section className="band sektion">
      <div>
        <div className="linje">
          <h2>Udvikling siden 2020</h2>
          <div className="knapper">
            <div className="knapper" role="group" aria-label="Vælg beløb">
              {MAAL.map(([v, navn]) => (
                <button key={v} type="button" className="knap" aria-pressed={v === maal} onClick={() => setMaal(v)}>
                  {navn}
                </button>
              ))}
            </div>
            <button type="button" className="knap" aria-pressed={somIndekstal} disabled={basis == null} onClick={() => setIndeks(!indeks)}>
              Indeks
            </button>
          </div>
        </div>
        <p className="under">
          {somIndekstal ? `Indeks, ${basis} er 100. ` : 'Mio. kr. i løbende priser. '}
          Til og med 2025 er det den endelige bevilling, 2026 er den vedtagne finanslov, og 2027 er forslaget fra oktober 2026.
        </p>
        <Linjegraf
          key={`${maal}${somIndekstal}`}
          serier={serier.map(({ r, farve, punkter }) => ({
            id: r.kode,
            navn: r.navn,
            farve,
            punkter: (somIndekstal ? somIndeks(punkter, basis) : punkter).map((p) => ({ x: p.aar, y: p.v, stiplet: p.brud })),
          }))}
          positioner={aar.map((y) => ({ x: y, navn: String(y), titel: `${y}${y === NAESTE ? ', forslag' : y === NU ? ', finanslov' : ''}${somIndekstal ? ', indeks' : ', mio. kr.'}` }))}
          vis={vis}
          visAkse={(v, trin) => tal(v, aksedecimaler(trin))}
          beskrivelse={`Linjediagram over ${maal === 'bevilling' ? 'bevilling' : 'udgifter i alt'} pr. år for ${og(valgte.map(({ r }) => r.navn))}`}
          fraNul={!somIndekstal}
        />
        {brud.length > 0 && (
          <p className="under lille">
            Prikkede stykker viser, at opgaver er flyttet mellem de to år, så tallene ikke kan sammenlignes direkte. Det gælder {og(brud)}.
          </p>
        )}
        {maal === 'bevilling' && daekket.length > 0 && (
          <p className="under lille">
            {og(daekket.map(({ r }) => r.navn))} dækker næsten alle udgifter med egne indtægter. Vælg Udgifter i alt for at se udviklingen.
          </p>
        )}
        <details className="mt-3.5">
          <summary>Vis tallene som tabel</summary>
          <div className="rul">
            <table className="modhinanden" style={tabelbredde(valgte.length)}>
              <Hovedraekke valgte={valgte} />
              <tbody>
                {aar.map((y) => (
                  <tr key={y}>
                    <th scope="row">
                      {y}
                      {y >= NU && <small>{y === NAESTE ? 'forslag' : 'finanslov'}</small>}
                    </th>
                    {serier.map(({ r, punkter }) => {
                      const p = (somIndekstal ? somIndeks(punkter, basis) : punkter).find((x) => x.aar === y)
                      return (
                        <td key={r.kode}>
                          {p ? vis(p.v) : '–'}
                          {p?.brud && <small>opgaver flyttet</small>}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
  )
}

function Fordeling({ valgte }: { valgte: Valgt[] }) {
  const andele = udgiftsandele(valgte.map(({ r }) => r))
  if (!andele.length) return null
  return (
    <section className="band sektion">
      <div>
        <h2>Hvad pengene bruges på</h2>
        <p className="under">Procent af udgifterne i finansloven for {NU}</p>
        <div className="rul mt-3">
          <table className="modhinanden" style={tabelbredde(valgte.length)}>
            <Hovedraekke valgte={valgte} />
            <tbody>
              {andele.map((x) => (
                <tr key={x.navn}>
                  <th scope="row">{x.navn}</th>
                  {x.andele.map((a, i) => (
                    <td key={valgte[i].r.kode}>
                      {a == null ? '–' : `${tal(a)} %`}
                      <i className="bjaelke" style={{ width: `${Math.max(0, Math.min(100, a ?? 0))}%`, background: valgte[i].farve }} />
                    </td>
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

function hentTabel(liste: Institution[]) {
  const hoved = ['Kontonummer', 'Institution', 'År', 'Slags', 'Bevilling (mio. kr.)', 'Udgifter i alt (mio. kr.)', 'Forbrug (mio. kr.)', 'Opgaver flyttet bagefter']
  const raekker = liste.flatMap((r) => {
    const flyttet = (aar: number) => (r.flyttet.includes(aar) || (aar === NU && r.forslag.type === 'flyttet') ? 'ja' : '')
    const ud = r.aar.map((a) => [
      r.kode, r.navn, a.aar, a.aar === NU ? 'Vedtaget finanslov' : 'Endelig bevilling', a.endelig, a.udgifter, a.forbrug, flyttet(a.aar),
    ])
    const z = r.forslag
    if ('f2027' in z && z.type !== 'samlet') ud.push([r.kode, r.navn, NAESTE, 'Forslag', z.f2027, z.f2027Udgifter, undefined, ''])
    return ud
  })
  hentFil(tilCsv(hoved, raekker), 'sammenligning.csv')
}
