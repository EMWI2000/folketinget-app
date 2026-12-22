import { Link, useSearchParams } from 'react-router-dom'
import { Hoved } from '../../components/Hoved'
import { Samlingsvalg } from '../../components/Samlingsvalg'
import { Hentefejl, HenterListe } from '../../components/Tilstand'
import { useFilter } from '../../components/useFilter'
import { useMedlemmer, usePerioder, useSamling } from '../../data/folketinget'
import type { Medlem } from '../../data/folketinget'
import { useOmtale } from '../../data/hooks'
import { medlemslink } from '../../lib/folketinget'
import { antal, dato, datoLang, idag, tal } from '../../lib/format'
import { erSpoergsmaal, hyppigste } from '../../lib/omtale'

export default function Medlemmer() {
  const omtale = useOmtale()
  const perioder = usePerioder()
  const nu = useSamling()
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg } = useFilter(setSoegning)
  const periode = Number(soegning.get('samling')) || (nu?.id ?? null)
  const medlemmer = useMedlemmer(periode)
  const q = (soegning.get('q') ?? '').trim().toLowerCase()
  const parti = soegning.get('parti') ?? ''

  const spoergsmaal = new Map(hyppigste(omtale.poster.filter(erSpoergsmaal).flatMap((p) => p.spoergere)))
  const alle = medlemmer.data ?? []
  const partier = hyppigste(alle.map((m) => m.partinavn))
  const liste = alle.filter((m) => (!parti || m.partinavn === parti) && (!q || m.navn.toLowerCase().includes(q)))
  const iDag = idag()
  const sidder = (m: Medlem) => m.slutdato == null || m.slutdato.slice(0, 10) >= iDag

  return (
    <>
      <Hoved titel="Medlemmer af Folketinget" fane="Medlemmer" fund="Se, hvordan hvert medlem stemmer, og hvad medlemmet har rejst af sager og spørgsmål." />
      <section className="band sektion">
        <div>
          <div className="filtre tre">
            <label>
              Søg efter navn
              <input type="search" autoComplete="off" value={soegning.get('q') ?? ''} onChange={(e) => vaelg('q', e.target.value)} />
            </label>
            <label>
              Parti
              <select value={parti} onChange={(e) => vaelg('parti', e.target.value)}>
                <option value="">Alle</option>
                {partier.map(([navn, n]) => (
                  <option key={navn} value={navn}>
                    {navn} ({n})
                  </option>
                ))}
              </select>
            </label>
            <Samlingsvalg perioder={perioder.data} valgt={periode} vaelg={(v) => vaelg('samling', v === String(nu?.id) ? '' : v, ['parti'])} />
          </div>
          {medlemmer.isError || perioder.isError ? (
            <Hentefejl proevIgen={() => void (perioder.isError ? perioder.refetch() : medlemmer.refetch())} />
          ) : !medlemmer.data ? (
            <div className="venter">
              <HenterListe />
            </div>
          ) : (
            <>
              <p className="meta" role="status">
                {antal(liste.length, 'medlem', 'medlemmer')}
              </p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Navn</th>
                    <th scope="col" className="venstre">
                      Parti
                    </th>
                    <th scope="col">Spørgsmål om institutioner</th>
                  </tr>
                </thead>
                <tbody>
                  {liste.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <Link to={medlemslink(m.id)}>{m.navn}</Link>
                        {!sidder(m) && <small>til {dato(m.slutdato!)}</small>}
                      </td>
                      <td className="venstre">{m.partinavn}</td>
                      <td>{spoergsmaal.has(m.navn) ? tal(spoergsmaal.get(m.navn)) : '–'}</td>
                    </tr>
                  ))}
                  {!liste.length && (
                    <tr>
                      <td colSpan={3} className="tom">
                        Ingen medlemmer passer til søgningen.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <p className="under lille">
                Listen har også stedfortrædere og medlemmer, der er stoppet i løbet af samlingen. Spørgsmål er talt siden {datoLang(omtale.fra)} og
                kun dem, der nævner en af statens institutioner.
              </p>
            </>
          )}
        </div>
      </section>
    </>
  )
}
