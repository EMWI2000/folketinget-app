import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bjaelker } from '../components/Bjaelker'
import { Flervalg } from '../components/Flervalg'
import { Hoved } from '../components/Hoved'
import { Linjegraf, Maerke } from '../components/Linjegraf'
import { Hentefejl, Henter } from '../components/Tilstand'
import { useFilter } from '../components/useFilter'
import { useLoen } from '../data/hooks'
import type { Arbejdsplads, Dimension, Loenfil, Opdeling } from '../data/typer'
import { hentFil, tilCsv } from '../lib/csv'
import { aendring, antal, kontonr, kvartalstekst, og, procent, tal } from '../lib/format'
import { institutionslink } from '../lib/institution'
import {
  DIMENSIONSNAVN, HOEJST_ARBEJDSPLADSER, LOENDELE, OPDELINGER, foralle, grupper, iOmraade, kvartalsnummer, laesOmraade, mangler, muligheder,
  prArbejdsplads, tidsserieForAlle, tidsserier,
} from '../lib/loen'
import type { Gruppelinje, Loental, Loenvalg } from '../lib/loen'
import { laesValg, skrivValg, tilfoej } from '../lib/sammenlign'
import { kolonneantal } from '../lib/tabel'

const FORSLAG: [string, string][] = [
  ['Fem departementer', '071101,091101,111101,201101,161101'],
  ['Skattevæsenet', '093101,093102,093103,093104,093105'],
  ['Politi, domstole og fængsler', '112301,114102,113101'],
  ['Forsvarets værn', '122302,122304,122303,122401'],
  ['Universiteterne', '192201,192205,192237,192211,192217'],
]

export default function Loendata() {
  const [soegning] = useSearchParams()
  const opdeling = OPDELINGER.find(([id]) => id === soegning.get('opdeling'))?.[0] ?? 'pkat'
  const { data, error, isPlaceholderData, refetch } = useLoen(opdeling)
  if (data) return <Side fil={data} opdeling={opdeling} henter={isPlaceholderData} />
  if (!error) return <Henter />
  return (
    <>
      <Hoved titel="Løn i staten" fane="Løn" />
      <section className="band sektion">
        <Hentefejl proevIgen={() => void refetch()}>Løntallene kunne ikke hentes.</Hentefejl>
      </section>
    </>
  )
}

/** En valgt arbejdsplads med sin faste farve */
interface Valgt {
  a: Arbejdsplads
  farve: string
}

/** Det udsnit af tallene, hele siden viser */
interface Udsnit {
  fil: Loenfil
  valg: Loenvalg
  kvartal: string
}

function Side({ fil, opdeling, henter }: { fil: Loenfil; opdeling: Opdeling; henter: boolean }) {
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg, vaelgFlere } = useFilter(setSoegning)
  const nyeste = fil.perioder[fil.perioder.length - 1]
  const oensket = soegning.get('kvartal') ?? ''
  const kvartal = fil.perioder.includes(oensket) ? oensket : nyeste
  const valg: Loenvalg = Object.fromEntries(fil.dimensioner.map((d) => [d, soegning.getAll(d).filter((n) => fil.navne[d]!.includes(n))]))
  const udsnit = { fil, valg, kvartal }
  const pladser = laesValg(soegning.get('i') ?? '', fil.enheder, HOEJST_ARBEJDSPLADSER)
  const valgte = pladser.flatMap((a, i): Valgt[] => (a ? [{ a, farve: `var(--serie-${i + 1})` }] : []))
  const saetPladser = (ny: (Arbejdsplads | null)[]) => vaelg('i', skrivValg(ny))
  const saetValg = (nyt: Loenvalg) => vaelgFlere(Object.fromEntries(fil.dimensioner.map((d) => [d, nyt[d] ?? []])))

  const mangel = mangler(fil, kvartal)
  const [ialt, snit] = fil.ialt[nyesteGrove(fil)]
  return (
    <>
      <Hoved
        titel="Løn i staten"
        fane="Løn"
        fund={`Månedslønnen er ${tal(snit)} kr. i gennemsnit, når pension og tillæg er regnet med. I departementerne er den ${tal(fil.typer.Departement[1])} kr.`}
        note={`Tallene er fra Lønoverblik for ${kvartalstekst(nyesteGrove(fil))} og dækker ${tal(ialt)} årsværk. Frie grundskoler, efterskoler, Folkekirken og nogle af DSB’s ansatte er med i kilden.`}
      />
      <section className="band sektion">
        <div>
          <div className="loenvalg">
            <label>
              Opdelt efter
              <select value={opdeling} onChange={(e) => vaelg('opdeling', e.target.value === 'pkat' ? '' : e.target.value)}>
                {OPDELINGER.map(([id, navn]) => (
                  <option key={id} value={id}>
                    {navn}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Kvartal
              <select value={kvartal} onChange={(e) => vaelg('kvartal', e.target.value === nyeste ? '' : e.target.value)}>
                {[...fil.perioder].reverse().map((p) => (
                  <option key={p} value={p}>
                    {kvartalstekst(p)}
                  </option>
                ))}
              </select>
            </label>
            {fil.dimensioner.map((d) => (
              <Flervalg
                key={d}
                navn={DIMENSIONSNAVN[d][0]}
                flertal={DIMENSIONSNAVN[d][1]}
                muligheder={muligheder(fil, valg, kvartal, d)}
                valgte={valg[d]!}
                onVaelg={(ny) => saetValg({ ...valg, [d]: ny })}
              />
            ))}
          </div>
          <Valgtefiltre fil={fil} valg={valg} onVaelg={saetValg} />
          <p className="under lille" role="status">
            {henter
              ? 'Henter den nye opdeling …'
              : mangel == null
                ? 'Kun den fineste opdeling har tal for 2025. Små grupper er udeladt, så årsværkene kan ikke lægges sammen til hele staten.'
                : mangel < 0.05
                  ? 'Grupper med under tre årsværk er udeladt i kilden. Vælg en finere opdeling for at se stillinger, klasser eller løntrin.'
                  : `Grupper med under tre årsværk er udeladt i kilden. I denne opdeling mangler der ${tal(mangel, 1)} procent af årsværkene.`}
          </p>
        </div>
      </section>
      <section className="band sektion">
        <div className="delt loen">
          <Liste
            {...udsnit}
            pladser={pladser}
            onSkift={(a) => saetPladser(pladser.includes(a) ? pladser.map((x) => (x === a ? null : x)) : tilfoej(pladser, a, HOEJST_ARBEJDSPLADSER))}
            omraade={soegning.get('omraade') ?? ''}
            orden={soegning.get('sorter') ?? ''}
            vaelg={vaelg}
          />
          <div>
            {valgte.length > 0 ? (
              <Sammenligning
                {...udsnit}
                valgte={valgte}
                onFjern={(a) => saetPladser(pladser.map((x) => (x === a ? null : x)))}
                onKvartal={(p) => vaelg('kvartal', p === nyeste ? '' : p)}
              />
            ) : (
              <Ingenvalgt {...udsnit} omraade={soegning.get('omraade') ?? ''} onVaelg={saetValg} onForslag={(koder) => vaelg('i', koder)} />
            )}
          </div>
        </div>
      </section>
      <Metode fil={fil} opdeling={opdeling} />
    </>
  )
}

/** Det nyeste kvartal i den groveste opdeling, som er målestok for de andre */
function nyesteGrove(fil: Loenfil): string {
  return Object.keys(fil.ialt).sort().pop()!
}

const VIS_FILTRE = 12

function Valgtefiltre({ fil, valg, onVaelg }: { fil: Loenfil; valg: Loenvalg; onVaelg: (ny: Loenvalg) => void }) {
  const alle = fil.dimensioner.flatMap((d) => valg[d]!.map((navn) => ({ d, navn })))
  if (!alle.length) return null
  return (
    <ul className="valgte mt-4" aria-label="Valgte filtre">
      {alle.slice(0, VIS_FILTRE).map(({ d, navn }) => (
        <li key={`${d}${navn}`}>
          <button type="button" className="knap" onClick={() => onVaelg({ ...valg, [d]: valg[d]!.filter((x) => x !== navn) })}>
            {navn}
            <span aria-hidden="true">×</span>
            <span className="sr-only">, fjern</span>
          </button>
        </li>
      ))}
      {alle.length > 1 && (
        <li>
          <button type="button" className="knap" onClick={() => onVaelg({})}>
            Ryd alle {alle.length > VIS_FILTRE && alle.length}
          </button>
        </li>
      )}
    </ul>
  )
}

const ORDEN: [string, string][] = [
  ['', 'Årsværk'],
  ['loen', 'Månedsløn'],
  ['navn', 'Navn'],
]

interface Listeprops extends Udsnit {
  pladser: (Arbejdsplads | null)[]
  onSkift: (a: Arbejdsplads) => void
  omraade: string
  orden: string
  vaelg: (navn: string, vaerdi: string) => void
}

/** Alle arbejdspladser med tal i udsnittet. Et kryds lægger dem op mod hinanden. */
function Liste({ fil, valg, kvartal, pladser, onSkift, omraade, orden, vaelg }: Listeprops) {
  const [q, setQ] = useState('')
  const tallene = prArbejdsplads(fil, valg, kvartal)
  const ord = q.trim().toLowerCase()
  const o = laesOmraade(omraade)
  const linjer = fil.enheder
    .filter((a) => tallene.has(a.nr) && iOmraade(a, o) && (!ord || `${a.navn} ${a.ministerium}`.toLowerCase().includes(ord)))
    .map((a) => ({ a, x: tallene.get(a.nr)! }))
    .sort((m, n) => (orden === 'navn' ? m.a.navn.localeCompare(n.a.navn, 'da') : orden === 'loen' ? n.x.loen - m.x.loen : n.x.aarsvaerk - m.x.aarsvaerk))
  const fuldt = pladser.filter(Boolean).length >= HOEJST_ARBEJDSPLADSER
  const ministerier = [...new Set(fil.enheder.map((a) => a.ministerium))]
  return (
    <div className="arbejdspladser">
      <h2>Arbejdspladser</h2>
      <div className="filtre to">
        <label>
          Vis
          <select value={omraade} onChange={(e) => vaelg('omraade', e.target.value)}>
            <option value="">Alle</option>
            <option value="type:Departement">Departementer</option>
            <option value="type:Styrelse">Styrelser</option>
            <optgroup label="Ministerier">
              {ministerier.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </optgroup>
          </select>
        </label>
        <label>
          Sortér efter
          <select value={orden} onChange={(e) => vaelg('sorter', e.target.value)}>
            {ORDEN.map(([id, navn]) => (
              <option key={id} value={id}>
                {navn}
              </option>
            ))}
          </select>
        </label>
        <label className="hele">
          Søg efter navn
          <input type="search" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
      </div>
      <p className="meta" role="status">
        {antal(linjer.length, 'arbejdsplads', 'arbejdspladser')}. {fuldt ? `Der kan sammenlignes ${HOEJST_ARBEJDSPLADSER} ad gangen.` : 'Sæt kryds for at sammenligne.'}
      </p>
      <ul className="krydsliste" tabIndex={0} aria-label="Arbejdspladser med årsværk og månedsløn">
        {linjer.map(({ a, x }) => {
          const plads = pladser.indexOf(a)
          return (
            <li key={a.kode}>
              <label className="kryds">
                <input
                  type="checkbox"
                  checked={plads >= 0}
                  disabled={fuldt && plads < 0}
                  onChange={() => onSkift(a)}
                  style={plads >= 0 ? { accentColor: `var(--serie-${plads + 1})` } : undefined}
                />
                <span>
                  {a.navn}
                  <small>{tal(x.aarsvaerk)} årsværk</small>
                </span>
                <b>{tal(x.loen)} kr.</b>
              </label>
            </li>
          )
        })}
        {!linjer.length && <li className="tom">Ingen arbejdspladser har tal for det valgte.</li>}
      </ul>
      <p className="mt-3.5">
        <button type="button" className="knap" disabled={!linjer.length} onClick={() => hentListe(linjer, kvartal)}>
          Hent listen som CSV
        </button>
      </p>
    </div>
  )
}

/** Det valgte udsnit i ord, fx "1. kvartal 2026, Jurister/økonomer (46)" */
function udsnitstekst({ fil, valg, kvartal }: Udsnit): string {
  const filtre = fil.dimensioner.flatMap((d) => {
    const valgte = valg[d]!
    if (!valgte.length) return []
    return valgte.length <= 3 ? [og(valgte)] : [`${valgte.length} ${DIMENSIONSNAVN[d][1]}`]
  })
  return [kvartalstekst(kvartal), ...filtre].join(', ')
}

const FOERSTE_GRUPPER = 12

interface Ingenprops extends Udsnit {
  omraade: string
  onVaelg: (ny: Loenvalg) => void
  onForslag: (koder: string) => void
}

/** Før nogen er valgt: de største grupper og udviklingen for alle under ét */
function Ingenvalgt({ fil, valg, kvartal, omraade, onVaelg, onForslag }: Ingenprops) {
  const o = laesOmraade(omraade)
  const under = o.slags === 'alle' ? undefined : new Set(fil.enheder.filter((a) => iOmraade(a, o)).map((a) => a.nr))
  const linjer = grupper(fil, valg, kvartal, [], under)
  const hvor = o.slags === 'alle' ? 'alle arbejdspladser' : o.slags === 'type' ? (o.type === 'Styrelse' ? 'styrelserne' : 'departementerne') : o.navn
  return (
    <>
      <h2>Sammenlign op til otte</h2>
      <p className="under">Sæt kryds ved arbejdspladserne på listen, eller begynd med en af disse.</p>
      <div className="knapper mt-3">
        {FORSLAG.map(([navn, koder]) => (
          <button key={navn} type="button" className="knap" onClick={() => onForslag(koder)}>
            {navn}
          </button>
        ))}
      </div>
      {linjer.length > 1 && (
        <>
          <h2 className="mt-11">{linjer[0].navn} er den største gruppe</h2>
          <p className="under">
            Årsværk og månedsløn i {hvor}, {udsnitstekst({ fil, valg, kvartal })}. Vælg en gruppe for kun at se den.
          </p>
          <Bjaelker
            liste={linjer.slice(0, FOERSTE_GRUPPER).map((x) => ({
              id: x.id,
              navn: (
                <>
                  <button type="button" className="tekstknap" onClick={() => onVaelg(x.valg)}>
                    {x.navn}
                  </button>{' '}
                  <small>
                    {x.under && `${x.under} · `}
                    {tal(x.tal.get(-1)!.loen)} kr.
                  </small>
                </>
              ),
              vaerdi: x.ialt,
              tekst: tal(x.ialt),
            }))}
          />
          {linjer.length > FOERSTE_GRUPPER && <p className="under lille">Der er {tal(linjer.length - FOERSTE_GRUPPER)} grupper til.</p>}
        </>
      )}
      <Udvikling fil={fil} valg={valg} valgte={[]} />
    </>
  )
}

function Hovedraekke({ valgte, medAlle }: { valgte: Valgt[]; medAlle?: boolean }) {
  return (
    <thead>
      <tr>
        <th>
          <span className="sr-only">Tal</span>
        </th>
        {valgte.map(({ a, farve }) => (
          <th key={a.kode} scope="col">
            <Maerke farve={farve} />
            {a.side ? <Link to={institutionslink(a)}>{a.navn}</Link> : a.navn}
          </th>
        ))}
        {medAlle && (
          <th scope="col">
            <Maerke farve="var(--graa)" />
            Alle
          </th>
        )}
      </tr>
    </thead>
  )
}

interface Sammenligningsprops extends Udsnit {
  valgte: Valgt[]
  onFjern: (a: Arbejdsplads) => void
  onKvartal: (kvartal: string) => void
}

function Sammenligning({ fil, valg, kvartal, valgte, onFjern, onKvartal }: Sammenligningsprops) {
  const tallene = prArbejdsplads(fil, valg, kvartal)
  const alle = foralle(fil, valg, kvartal)
  const spalter = [
    ...valgte.map(({ a, farve }) => ({ id: a.kode, x: tallene.get(a.nr), ialt: fil.daekning[kvartal]?.[a.nr], farve })),
    { id: 'alle', x: alle, ialt: fil.ialt[kvartal]?.[0], farve: 'var(--graa)' },
  ]
  const stoerst = Math.max(1, ...spalter.flatMap(({ x }) => (x ? LOENDELE.map((d) => x.dele[d.id]) : [])))
  const dele = LOENDELE.filter((d) => spalter.some(({ x }) => x && Math.abs(x.dele[d.id]) >= 0.5))
  const uden = valgte.filter(({ a }) => !tallene.has(a.nr)).map(({ a }) => a)
  return (
    <>
      <ul className="valgte" aria-label="Valgte arbejdspladser">
        {valgte.map(({ a, farve }) => (
          <li key={a.kode}>
            <button type="button" className="knap" onClick={() => onFjern(a)}>
              <Maerke farve={farve} />
              {a.navn}
              <span aria-hidden="true">×</span>
              <span className="sr-only">, fjern</span>
            </button>
          </li>
        ))}
      </ul>
      {uden.length > 0 && <Uden fil={fil} valg={valg} kvartal={kvartal} uden={uden} onKvartal={onKvartal} />}
      {uden.length < valgte.length && (
        <>
          <div className="linje mt-6">
            <h2>Månedsløn og årsværk</h2>
            <button type="button" className="knap" onClick={() => hentRaekker(fil, valg, valgte.map(({ a }) => a))}>
              Hent tallene som CSV
            </button>
          </div>
          <p className="under">Kr. om måneden pr. årsværk før skat, {udsnitstekst({ fil, valg, kvartal })}</p>
          <div className="rul mt-3">
            <table className="modhinanden" style={kolonneantal(spalter.length)}>
              <Hovedraekke valgte={valgte} medAlle />
              <tbody>
                <tr>
                  <th scope="row">Årsværk</th>
                  {spalter.map(({ id, x, ialt }) => (
                    <td key={id}>
                      {tal(x?.aarsvaerk)}
                      {x && ialt != null && ialt - x.aarsvaerk >= 0.5 && <small>af {tal(ialt)}</small>}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">
                    Månedsløn<small>med pension og tillæg</small>
                  </th>
                  {spalter.map(({ id, x }) => (
                    <td key={id}>
                      <b>{tal(x?.loen)}</b>
                      {x && alle && id !== 'alle' && <small>{procent(aendring(alle.loen, x.loen))}</small>}
                    </td>
                  ))}
                </tr>
                {dele.map((d) => (
                  <tr key={d.id}>
                    <th scope="row">
                      {d.navn}
                      {d.under && <small>{d.under}</small>}
                    </th>
                    {spalter.map(({ id, x, farve }) => (
                      <td key={id}>
                        {tal(x?.dele[d.id])}
                        <i className="bjaelke" style={{ width: `${Math.max(0, ((x?.dele[d.id] ?? 0) / stoerst) * 100)}%`, background: farve }} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="under lille">Procenten ved månedslønnen er forskellen til alle arbejdspladser under ét.</p>
        </>
      )}
      <Udvikling fil={fil} valg={valg} valgte={valgte} />
      <Gruppetabel fil={fil} valg={valg} kvartal={kvartal} valgte={valgte} />
    </>
  )
}

/** Forklarer, hvorfor en valgt arbejdsplads ikke har tal, og hvor der er nogen */
function Uden({ fil, valg, kvartal, uden, onKvartal }: Udsnit & { uden: Arbejdsplads[]; onKvartal: (kvartal: string) => void }) {
  const serier = tidsserier(fil, valg, uden.map((a) => a.nr))
  const andre = fil.perioder.filter((p) => uden.some((a) => serier.get(a.nr)!.has(p)))
  const sidst = andre[andre.length - 1]
  return (
    <div className="besked mb-4">
      <p>
        {og(uden.map((a) => a.navn))} har ingen tal for {udsnitstekst({ fil, valg, kvartal })}.
      </p>
      {sidst && (
        <p className="mt-2.5">
          <button type="button" className="knap" onClick={() => onKvartal(sidst)}>
            Vis {kvartalstekst(sidst)}
          </button>
        </p>
      )}
    </div>
  )
}

type Maal = 'loen' | 'aarsvaerk'
const MAAL: [Maal, string][] = [
  ['loen', 'Månedsløn'],
  ['aarsvaerk', 'Årsværk'],
]

/** Udviklingen pr. kvartal. Uden valgte arbejdspladser vises alle under ét. */
function Udvikling({ fil, valg, valgte }: { fil: Loenfil; valg: Loenvalg; valgte: Valgt[] }) {
  const [maal, setMaal] = useState<Maal>('loen')
  const prPlads = tidsserier(fil, valg, valgte.map(({ a }) => a.nr))
  const alle = { id: 'alle', navn: 'Alle arbejdspladser', farve: valgte.length ? 'var(--graa)' : 'var(--serie-1)', tal: tidsserieForAlle(fil, valg) }
  // Alle under ét har så mange årsværk, at de andre linjer ville ligge på nul
  const serier = [
    ...valgte.map(({ a, farve }) => ({ id: a.kode, navn: a.navn, farve, tal: prPlads.get(a.nr)! })),
    ...(valgte.length && maal === 'aarsvaerk' ? [] : [alle]),
  ].filter((s) => s.tal.size)
  if (!serier.some((s) => s.tal.size > 1)) return null

  const foerste = kvartalsnummer(fil.perioder[0])
  const sidste = kvartalsnummer(fil.perioder[fil.perioder.length - 1])
  const positioner = Array.from({ length: sidste - foerste + 1 }, (_, i) => {
    const x = foerste + i
    const kvartal = `${Math.floor(x / 4)} K${(x % 4) + 1}`
    return { x, navn: x % 4 === 0 ? String(x / 4) : '', titel: `${kvartalstekst(kvartal)}, ${maal === 'loen' ? 'kr.' : 'årsværk'}` }
  })
  const numre = fil.perioder.map(kvartalsnummer)
  const huller = numre.slice(1).flatMap((x, i) => (x - numre[i] > 1 ? [{ fra: numre[i], til: x, navn: 'Ingen tal for 2025' }] : []))
  return (
    <div className="mt-11">
      <div className="linje">
        <h2>{udviklingstitel(serier.length === 1 ? serier[0].tal : null, maal)}</h2>
        <div className="knapper" role="group" aria-label="Vælg tal">
          {MAAL.map(([id, navn]) => (
            <button key={id} type="button" className="knap" aria-pressed={id === maal} onClick={() => setMaal(id)}>
              {navn}
            </button>
          ))}
        </div>
      </div>
      <p className="under">
        {maal === 'loen' ? 'Kr. om måneden pr. årsværk i løbende priser' : 'Årsværk'}
        {serier.length === 1 && `, ${serier[0].navn.replace(/^Alle/, 'alle')}`}
      </p>
      <Linjegraf
        key={maal}
        serier={serier.map((s) => ({
          id: s.id,
          navn: s.navn,
          farve: s.farve,
          punkter: [...s.tal].sort(([p], [q]) => p.localeCompare(q)).map(([p, x], i, alle) => ({
            x: kvartalsnummer(p),
            y: x[maal],
            stiplet: i > 0 && kvartalsnummer(p) - kvartalsnummer(alle[i - 1][0]) > 1,
          })),
        }))}
        positioner={positioner}
        huller={huller}
        vis={(v) => tal(v)}
        visAkse={(v) => tal(v)}
        beskrivelse={`Linjediagram over ${maal === 'loen' ? 'månedsløn' : 'årsværk'} pr. kvartal for ${og(serier.map((s) => s.navn))}`}
      />
      <details className="mt-3.5">
        <summary>Vis tallene som tabel</summary>
        <div className="rul">
          <table className="modhinanden" style={kolonneantal(serier.length)}>
            <thead>
              <tr>
                <th scope="col">Kvartal</th>
                {serier.map((s) => (
                  <th key={s.id} scope="col">
                    <Maerke farve={s.farve} />
                    {s.navn}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {fil.perioder.map((p) => (
                <tr key={p}>
                  <th scope="row">{kvartalstekst(p)}</th>
                  {serier.map((s) => (
                    <td key={s.id}>{tal(s.tal.get(p)?.[maal])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}

/** "Månedslønnen er steget 10 procent siden 1. kvartal 2024", når der kun er én serie */
function udviklingstitel(serie: Map<string, Loental> | null, maal: Maal): string {
  const perioder = serie ? [...serie.keys()].sort() : []
  if (!serie || perioder.length < 2) return 'Udvikling'
  const foerste = perioder[0]
  const p = aendring(serie.get(foerste)![maal], serie.get(perioder[perioder.length - 1])![maal])
  const hvad = maal === 'loen' ? 'Månedslønnen er' : 'Antallet af årsværk er'
  if (p === 0) return `${hvad} næsten uændret siden ${kvartalstekst(foerste)}`
  return `${hvad} ${p > 0 ? 'steget' : 'faldet'} ${tal(Math.abs(p))} procent siden ${kvartalstekst(foerste)}`
}

/** De samme grupper hos hver arbejdsplads */
function Gruppetabel({ fil, valg, kvartal, valgte }: Udsnit & { valgte: Valgt[] }) {
  const [vis, setVis] = useState(FOERSTE_GRUPPER)
  const linjer = grupper(fil, valg, kvartal, valgte.map(({ a }) => a.nr))
  if (linjer.length < 2) return null
  const sidste = fil.dimensioner[fil.dimensioner.length - 1]
  return (
    <div className="mt-11">
      <h2>{overskrift(fil.dimensioner)}</h2>
      <p className="under">
        Månedsløn og årsværk i hver gruppe, {udsnitstekst({ fil, valg, kvartal })}. En streg betyder, at gruppen ikke findes eller er for lille.
      </p>
      <div className="rul mt-3">
        <table className="modhinanden" style={kolonneantal(valgte.length)}>
          <Hovedraekke valgte={valgte} />
          <tbody>
            {linjer.slice(0, vis).map((x: Gruppelinje) => (
              <tr key={x.id}>
                <th scope="row">
                  {x.navn}
                  {x.under && <small>{x.under}</small>}
                </th>
                {valgte.map(({ a }) => {
                  const t = x.tal.get(a.nr)
                  return (
                    <td key={a.kode}>
                      {tal(t?.loen)}
                      {t && <small>{tal(t.aarsvaerk)} årsv.</small>}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {linjer.length > vis && (
        <button type="button" className="knap mt-3.5" onClick={() => setVis(vis + 40)}>
          Vis flere {DIMENSIONSNAVN[sidste][1]} ({tal(linjer.length - vis)})
        </button>
      )}
    </div>
  )
}

function overskrift(dimensioner: Dimension[]): string {
  const tekst = DIMENSIONSNAVN[dimensioner[dimensioner.length - 1]][1]
  return tekst[0].toUpperCase() + tekst.slice(1)
}

function Metode({ fil, opdeling }: { fil: Loenfil; opdeling: Opdeling }) {
  return (
    <section className="band sektion">
      <div>
        <h2>Sådan er tallene fundet</h2>
        <div className="metode">
          <p>
            <b>Månedsløn.</b> Gennemsnittet pr. årsværk før skat med pension og alle tillæg. Når flere grupper eller konti lægges sammen, tæller de
            med efter antal årsværk.
          </p>
          <p>
            <b>Små grupper mangler.</b> Kilden udelader grupper med under tre årsværk. Jo finere opdeling, jo mere mangler der. For hele staten er
            det op til 9 procent af årsværkene, men for en enkelt arbejdsplads kan det være langt over halvdelen, og små arbejdspladser kan mangle
            helt. Derfor står der, hvor mange årsværk tallet dækker, og hvor mange der er i alt.
          </p>
          <p>
            <b>Sammenlign inden for én opdeling.</b> Gennemsnitslønnen kan skifte, når små grupper falder ud. Som regel er det 1–3 procent, men
            enkelte steder over 20.
          </p>
          <p>
            <b>Kvartaler.</b> Der er tal for 2024 og 1. kvartal 2026. Kun opdelingen efter personalegruppe, stilling og løntrin har også 2025.
          </p>
          <p>
            <b>Arbejdspladser.</b> En arbejdsplads er en eller flere hovedkonti i finansloven. Er en institution flyttet til et nyt kontonummer,
            følger de gamle tal med. Navne på konti, der ikke er en institution, er kildens egne.
          </p>
          <p>
            <b>Kilde.</b> Tallene er hentet fra{' '}
            <a href="https://loenoverblik.dk" target="_blank" rel="noopener">
              Lønoverblik
            </a>
            . <a href={`/loendata/${opdeling}.csv`}>Hent kildens egen tabel for {OPDELINGER.find(([id]) => id === opdeling)![1].toLowerCase()}</a> som
            CSV. Den har {tal(fil.raekker.enhed.length)} rækker.
          </p>
        </div>
      </div>
    </section>
  )
}

const TALHOVED = ['Årsværk', 'Månedsløn (kr.)', ...LOENDELE.map((d) => `${d.navn} (kr.)`)]

function talceller(x: Loental) {
  const r1 = (v: number) => Math.round(v * 10) / 10
  return [r1(x.aarsvaerk), Math.round(x.loen), ...LOENDELE.map((d) => Math.round(x.dele[d.id]))]
}

function hentListe(linjer: { a: Arbejdsplads; x: Loental }[], kvartal: string) {
  const hoved = ['Kvartal', 'Kontonumre', 'Arbejdsplads', 'Ministerium', 'Type', ...TALHOVED]
  hentFil(
    tilCsv(hoved, linjer.map(({ a, x }) => [kvartalstekst(kvartal), a.konti.map(kontonr).join(', '), a.navn, a.ministerium, a.type, ...talceller(x)])),
    `loen-arbejdspladser-${kvartal.replace(' ', '-').toLowerCase()}.csv`,
  )
}

/** Alle grupper og kvartaler for de valgte arbejdspladser */
function hentRaekker(fil: Loenfil, valg: Loenvalg, arbejdspladser: Arbejdsplads[]) {
  const hoved = ['Kvartal', 'Arbejdsplads', ...fil.dimensioner.map((d) => DIMENSIONSNAVN[d][0]), ...TALHOVED]
  const raekker = arbejdspladser.flatMap((a) =>
    fil.perioder.flatMap((p) =>
      grupper(fil, valg, p, [a.nr]).map((x) => [kvartalstekst(p), a.navn, ...fil.dimensioner.map((d) => x.valg[d]![0]), ...talceller(x.tal.get(a.nr)!)]),
    ),
  )
  hentFil(tilCsv(hoved, raekker), 'loen-sammenligning.csv')
}
