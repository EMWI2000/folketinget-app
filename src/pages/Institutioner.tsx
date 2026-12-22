import { Link, useSearchParams } from 'react-router-dom'
import { Hoved } from '../components/Hoved'
import { useInstitutioner } from '../data/hooks'
import type { Institution } from '../data/typer'
import { hentFil, tilCsv } from '../lib/csv'
import { beloeb, kvartalstekst, procent, tal } from '../lib/format'
import { NYESTE_KVARTAL, aarsvaerk, institutionslink, maanedsloen, siden2020, sidste, til2027 } from '../lib/institution'
import { useFilter } from '../components/useFilter'

type Orden = 'bevilling' | 'aarsvaerk' | 'spoergsmaal' | 'siden2020' | 'til2027' | 'navn'

const ORDEN: [Orden, string][] = [
  ['bevilling', 'Bevilling'],
  ['aarsvaerk', 'Årsværk'],
  ['spoergsmaal', 'Spørgsmål'],
  ['siden2020', 'Ændring siden 2020'],
  ['til2027', 'Ændring til 2027'],
  ['navn', 'Navn'],
]

const VAERDI: Record<Exclude<Orden, 'navn'>, (r: Institution) => number> = {
  bevilling: (r) => sidste(r).endelig,
  aarsvaerk: (r) => aarsvaerk(r) ?? -Infinity,
  spoergsmaal: (r) => r.spoergsmaal,
  siden2020: (r) => siden2020(r) ?? -Infinity,
  til2027: (r) => til2027(r)?.procent ?? -Infinity,
}

function sorter(liste: Institution[], orden: Orden): Institution[] {
  if (orden === 'navn') return [...liste].sort((a, b) => a.navn.localeCompare(b.navn, 'da'))
  const vaerdi = VAERDI[orden]
  // Uendelig minus uendelig er ikke et tal, så ens værdier sammenlignes først
  return [...liste].sort((a, b) => (vaerdi(a) === vaerdi(b) ? 0 : vaerdi(b) - vaerdi(a)))
}

function hentTabel(liste: Institution[]) {
  const hoved = [
    'Kontonummer', 'Institution', 'Også kendt som', 'Ministerium', 'Bevilling 2026 (mio. kr.)', 'Udgifter 2026 (mio. kr.)',
    'Vedtaget 2020 (mio. kr.)', 'Ændring siden 2020 (pct.)', '2026 omregnet til 2027 (mio. kr.)', 'Forslag 2027 (mio. kr.)',
    'Ændring til 2027 (pct.)', `Årsværk ${kvartalstekst(NYESTE_KVARTAL)}`, 'Gennemsnitlig månedsløn (kr.)', 'Spørgsmål i Folketinget',
    'Opgaver flyttet efter',
  ]
  const raekker = liste.map((r) => {
    const z = r.forslag.type === 'nedlagt' || r.forslag.type === 'samlet' ? null : r.forslag
    return [
      r.kode, r.navn, r.alias, r.ministerium, sidste(r).endelig, sidste(r).udgifter,
      r.aar[0].aar === 2020 ? r.aar[0].vedtaget : null, siden2020(r), z?.b2026, z?.f2027,
      til2027(r)?.procent, aarsvaerk(r), maanedsloen(r), r.soeg ? r.spoergsmaal : null, r.flyttet.join(', '),
    ]
  })
  hentFil(tilCsv(hoved, raekker), 'statens-institutioner.csv')
}

export default function Institutioner() {
  const alle = useInstitutioner()
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg } = useFilter(setSoegning)
  const q = soegning.get('q') ?? ''
  const ministerium = soegning.get('ministerium') ?? ''
  const orden = ORDEN.find(([v]) => v === soegning.get('sorter'))?.[0] ?? 'bevilling'

  const ministerier = [...new Set(alle.map((r) => r.ministerium))]
  const ord = q.trim().toLowerCase()
  const fundne = alle.filter(
    (r) => (!ministerium || r.ministerium === ministerium) && (!ord || `${r.navn} ${r.alias} ${r.ministerium}`.toLowerCase().includes(ord)),
  )
  const liste = sorter(fundne, orden)
  const stoerst = Math.max(...alle.map((r) => sidste(r).endelig))
  const medSpoergsmaal = alle.filter((r) => r.spoergsmaal).length
  const medLoen = alle.filter((r) => aarsvaerk(r) != null)
  const kanFoelges = alle.filter((r) => siden2020(r) != null).length

  return (
    <>
      <Hoved
        titel={`${alle.length} institutioner i staten`}
        fane="Statens institutioner"
        fund={
          <>
            Se, hvad de får på finansloven, hvad de bruger, og hvad Folketinget spørger om. {medSpoergsmaal} af dem er nævnt i
            spørgsmål siden 7. oktober 2025. De {medLoen.length}, der er løntal for, har{' '}
            {tal(medLoen.reduce((t, r) => t + aarsvaerk(r)!, 0))} årsværk tilsammen.
          </>
        }
      />
      <section className="band sektion">
        <div>
          <div className="filtre tre">
            <label>
              Søg efter navn
              <input type="search" autoComplete="off" value={q} onChange={(e) => vaelg('q', e.target.value)} />
            </label>
            <label>
              Ministerium
              <select value={ministerium} onChange={(e) => vaelg('ministerium', e.target.value)}>
                <option value="">Alle</option>
                {ministerier.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label>
              Sortér efter
              <select value={orden} onChange={(e) => vaelg('sorter', e.target.value === 'bevilling' ? '' : e.target.value)}>
                {ORDEN.map(([v, tekst]) => (
                  <option key={v} value={v}>
                    {tekst}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="linje midt">
            <p className="meta" role="status">
              {liste.length === alle.length ? `Alle ${alle.length} institutioner` : `${liste.length} af ${alle.length} institutioner`}
            </p>
            <button type="button" className="knap" onClick={() => hentTabel(liste)} disabled={!liste.length}>
              Hent som CSV
            </button>
          </div>
          <table className="oversigt">
            <thead>
              <tr>
                <th scope="col">Institution</th>
                <th scope="col">
                  Bevilling 2026<small>siden 2020</small>
                </th>
                <th scope="col">
                  Forslag 2027<small>siden 2026</small>
                </th>
                <th scope="col">Års&shy;værk</th>
                <th scope="col">Spørgs&shy;mål</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((r) => (
                <Raekke key={r.kode} r={r} stoerst={stoerst} />
              ))}
              {!liste.length && (
                <tr>
                  <td colSpan={5} className="tom">
                    Ingen institutioner passer til søgningen.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="under lille">
            Mio. kr. i løbende priser. Ændringen siden 2020 er regnet fra den vedtagne finanslov og vises kun for de {kanFoelges}{' '}
            institutioner, der har haft de samme opgaver. 2027 er finanslovforslaget fra oktober 2026. Hvor opgaver er flyttet, er 2026
            regnet om, før ændringen er beregnet. Nogle spring er store, fordi en aftale kom efter finansloven for 2026, fx politiets.
          </p>
        </div>
      </section>
    </>
  )
}

function Raekke({ r, stoerst }: { r: Institution; stoerst: number }) {
  const nu = sidste(r)
  return (
    <tr>
      <td>
        <Link to={institutionslink(r)}>{r.navn}</Link>
        <small>
          {r.alias && r.alias.length < 24 && `${r.alias} · `}
          {r.ministerium}
        </small>
        <i className="bjaelke" style={{ width: `${Math.max(0, (nu.endelig / stoerst) * 100)}%` }} />
      </td>
      <td>
        {beloeb(nu.endelig)}
        <small>{udvikling2020(r)}</small>
      </td>
      <td>
        {til2027(r) && 'f2027' in r.forslag ? beloeb(r.forslag.f2027) : '–'}
        <small>{udvikling2027(r)}</small>
      </td>
      <td>{tal(aarsvaerk(r))}</td>
      <td>{r.soeg ? tal(r.spoergsmaal) : '–'}</td>
    </tr>
  )
}

function udvikling2020(r: Institution): string {
  const p = siden2020(r)
  if (p != null) return `${procent(p)}${r.indtaegtsdaekket ? ' udgifter' : ''}`
  if (r.flyttet.length) return 'opgaver flyttet'
  return r.aar[0].aar > 2020 ? `findes fra ${r.aar[0].aar}` : '–'
}

function udvikling2027(r: Institution): string {
  const x = til2027(r)
  if (!x) return r.forslag.type === 'nedlagt' ? 'nedlagt' : 'lagt sammen'
  if (x.procent == null) return '–'
  return `${procent(x.procent)}${r.indtaegtsdaekket ? ' udgifter' : r.forslag.type === 'flyttet' ? ', omregnet' : ''}`
}
