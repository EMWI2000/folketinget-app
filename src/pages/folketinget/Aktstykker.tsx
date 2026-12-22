import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bjaelker } from '../../components/Bjaelker'
import { Hoved, NoegletalRaekke } from '../../components/Hoved'
import { Samlingsvalg } from '../../components/Samlingsvalg'
import { Hentefejl, HenterListe } from '../../components/Tilstand'
import { useFilter } from '../../components/useFilter'
import { useAktstykkefiler, useAktstykker, usePerioder, useSamling } from '../../data/folketinget'
import type { Aktstykke } from '../../data/folketinget'
import { CSV_HOVED, aktstykketitel, csvRaekke, ministerium, somPrompt } from '../../lib/aktstykker'
import { hentFil, tilCsv } from '../../lib/csv'
import { foelg, foelgIkke, useFulgte } from '../../lib/foelger'
import { afgoerelse, resume } from '../../lib/folketinget'
import { antal, dato, maaned, tal } from '../../lib/format'
import { kopier } from '../../lib/kopier'
import { hyppigste } from '../../lib/omtale'

const FOERSTE = 20
const IKKE_AFGJORT = 'Ikke afgjort'

export default function Aktstykker() {
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg } = useFilter(setSoegning)
  const [vis, setVis] = useState(FOERSTE)
  const perioder = usePerioder()
  const nu = useSamling()
  const periode = Number(soegning.get('samling')) || (nu?.id ?? null)
  const samling = perioder.data?.find((p) => p.id === periode)?.titel ?? ''
  const aktstykker = useAktstykker(periode)
  const filer = useAktstykkefiler(periode).data ?? {}

  const q = soegning.get('q') ?? ''
  const valgtMinisterium = soegning.get('ministerium') ?? ''
  const valgtStatus = soegning.get('status') ?? ''
  const alle = aktstykker.data ?? []
  const ord = q.trim().toLowerCase()
  const status = (a: Aktstykke) => afgoerelse(a) ?? IKKE_AFGJORT
  const liste = alle.filter(
    (a) =>
      (!valgtMinisterium || ministerium(a) === valgtMinisterium) &&
      (!valgtStatus || status(a) === valgtStatus) &&
      (!ord || `${a.nummer} ${a.titel} ${a.resume ?? ''} ${ministerium(a)}`.toLowerCase().includes(ord)),
  )
  const skift = (navn: string, vaerdi: string) => {
    setVis(FOERSTE)
    vaelg(navn, vaerdi)
  }
  const med = (tekst: RegExp) => alle.filter((a) => tekst.test(status(a))).length
  const vent = !aktstykker.data

  return (
    <>
      <Hoved
        titel="Aktstykker"
        fund="Når et ministerium vil bruge penge på en anden måde, end finansloven giver lov til, spørger det Folketingets Finansudvalg med et aktstykke."
      >
        <NoegletalRaekke
          liste={[
            { navn: 'Aktstykker', tal: vent ? '–' : tal(alle.length), under: samling && `i samlingen ${samling}` },
            { navn: 'Tiltrådt af alle', tal: vent ? '–' : tal(med(/enigt/)), under: 'et enigt udvalg' },
            { navn: 'Tiltrådt af et flertal', tal: vent ? '–' : tal(med(/flertal/)), under: 'nogle partier var imod' },
            { navn: 'Ikke afgjort', tal: vent ? '–' : tal(med(/^Ikke afgjort/)), under: 'ligger i Finansudvalget' },
          ]}
        />
      </Hoved>
      <section className="band sektion">
        <div className="delt">
          <div>
            <div className="filtre">
              <label>
                Søg i titler
                <input type="search" autoComplete="off" value={q} onChange={(e) => skift('q', e.target.value)} />
              </label>
              <label>
                Ministerium
                <select value={valgtMinisterium} onChange={(e) => skift('ministerium', e.target.value)}>
                  <option value="">Alle</option>
                  {[...new Set([...alle.map(ministerium), ...(valgtMinisterium ? [valgtMinisterium] : [])])]
                    .sort((a, b) => a.localeCompare(b, 'da'))
                    .map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                </select>
              </label>
              <label>
                Afgørelse
                <select value={valgtStatus} onChange={(e) => skift('status', e.target.value)}>
                  <option value="">Alle</option>
                  {hyppigste(alle.map(status)).map(([s, n]) => (
                    <option key={s} value={s}>
                      {s} ({n})
                    </option>
                  ))}
                </select>
              </label>
              <Samlingsvalg perioder={perioder.data} valgt={periode} vaelg={(v) => skift('samling', v === String(nu?.id) ? '' : v)} />
            </div>
            {aktstykker.isError || perioder.isError ? (
              <Hentefejl proevIgen={() => void (perioder.isError ? perioder.refetch() : aktstykker.refetch())} />
            ) : vent ? (
              <div className="venter">
                <HenterListe />
              </div>
            ) : (
              <>
                <div className="linje midt">
                  <p role="status">{antal(liste.length, 'aktstykke', 'aktstykker')}</p>
                  <div className="knapper">
                    {valgtMinisterium && <FoelgMinisterium navn={valgtMinisterium} />}
                    <button
                      type="button"
                      className="knap"
                      disabled={!liste.length}
                      onClick={() => hentFil(tilCsv(CSV_HOVED, liste.map((a) => csvRaekke(a, filer[a.id]))), `aktstykker-${samling}.csv`)}
                    >
                      Hent som CSV
                    </button>
                    <Kopiknap tekst={() => somPrompt(liste, samling)} aktiv={liste.length > 0} />
                  </div>
                </div>
                <ul className="liste">
                  {liste.slice(0, vis).map((a) => (
                    <Kort key={a.id} a={a} pdf={filer[a.id]} />
                  ))}
                  {!liste.length && <li className="tom">Ingen aktstykker passer til valget.</li>}
                </ul>
                {liste.length > vis && (
                  <button type="button" className="knap mt-3.5" onClick={() => setVis(vis + 40)}>
                    Vis flere ({liste.length - vis})
                  </button>
                )}
              </>
            )}
          </div>
          {alle.length > 0 && (
            <aside>
              <h2>Hvem søger</h2>
              <p className="under">Aktstykker i samlingen {samling}. Vælg et ministerium for at se dets sager.</p>
              <Bjaelker
                liste={hyppigste(alle.map(ministerium)).map(([navn, n]) => ({
                  id: navn,
                  navn: (
                    <button type="button" className="tekstknap" onClick={() => skift('ministerium', navn)}>
                      {navn}
                    </button>
                  ),
                  vaerdi: n,
                  tekst: tal(n),
                }))}
              />
              <Maaneder liste={alle} />
            </aside>
          )}
        </div>
      </section>
    </>
  )
}

function Kort({ a, pdf }: { a: Aktstykke; pdf: string | undefined }) {
  const tekst = resume(a.resume)
  return (
    <li>
      <p className="meta">{[a.nummer, ministerium(a)].join(' · ')}</p>
      <p className="emne">
        <Link to={`/sag/${a.id}`}>{aktstykketitel(a)}</Link>
      </p>
      {tekst && <p className="meta">{tekst.length > 220 ? `${tekst.slice(0, 220).trimEnd()} …` : tekst}</p>}
      <p className="meta">
        {afgoerelse(a) ? `${afgoerelse(a)}${a.afgørelsesdato ? ` ${dato(a.afgørelsesdato)}` : ''}` : `Ikke afgjort, opdateret ${dato(a.opdateringsdato)}`}
        {pdf && (
          <>
            {' · '}
            <a href={pdf} target="_blank" rel="noopener">
              Læs aktstykket (PDF)
            </a>
          </>
        )}
      </p>
    </li>
  )
}

function FoelgMinisterium({ navn }: { navn: string }) {
  const fulgt = useFulgte().find((x) => x.type === 'ministerium' && x.label === navn)
  return (
    <button
      type="button"
      className="knap"
      aria-pressed={fulgt != null}
      onClick={() => (fulgt ? foelgIkke(fulgt.id) : foelg({ type: 'ministerium', label: navn }))}
    >
      {fulgt ? 'Du følger ministeriet' : 'Følg ministeriet'}
    </button>
  )
}

function Kopiknap({ tekst, aktiv }: { tekst: () => string; aktiv: boolean }) {
  const [besked, setBesked] = useState('')
  return (
    <button
      type="button"
      className="knap"
      disabled={!aktiv}
      onClick={async () => {
        setBesked((await kopier(tekst())) ? 'Kopieret' : 'Kunne ikke kopiere')
        setTimeout(() => setBesked(''), 2500)
      }}
    >
      <span aria-live="polite">{besked || 'Kopiér til ChatGPT'}</span>
    </button>
  )
}

/** Hvor mange aktstykker Finansudvalget har afgjort måned for måned */
function Maaneder({ liste }: { liste: Aktstykke[] }) {
  // Tidligere fortrolige aktstykker lægges frem år efter, at de blev afgjort, så de tælles ikke med
  const afgjort = liste.filter((a) => a.afgørelsesdato && !/fortrolig/i.test(a.titel)).map((a) => a.afgørelsesdato!.slice(0, 7))
  const maaneder = hyppigste(afgjort).sort((a, b) => a[0].localeCompare(b[0]))
  if (maaneder.length < 2) return null
  return (
    <>
      <h2 className="mt-9">Afgjort pr. måned</h2>
      <Bjaelker
        liste={maaneder.map(([m, n]) => ({ id: m, navn: `${maaned(Number(m.slice(5)))} ${m.slice(0, 4)}`, vaerdi: n, tekst: tal(n) }))}
      />
    </>
  )
}
