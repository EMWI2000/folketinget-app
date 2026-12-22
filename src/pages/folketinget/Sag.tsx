import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Hoved } from '../../components/Hoved'
import { InstitutionsMaerker, Stemmelinje } from '../../components/Post'
import { Hentefejl, Henter, HenterListe } from '../../components/Tilstand'
import { useSag, useSagsdokumenter, useStemmer } from '../../data/folketinget'
import type { Stemme } from '../../data/folketinget'
import { useInstitutioner } from '../../data/hooks'
import { ROLLER, SAGSTYPER, TYPE, afgoerelse, emne, forloeb, ftlink, laesKonklusion, medlemslink, partinavn, resume, statustekst } from '../../lib/folketinget'
import type { OdaAfstemning, OdaSag, Stemmevalg, Udfald } from '../../lib/folketinget'
import { antal, dato, idag, og, tal } from '../../lib/format'
import { naevnte } from '../../lib/omtale'
import Findesikke from '../Findesikke'

export default function SagSide() {
  const id = Number(useParams().id)
  const { data: sag, isError, refetch } = useSag(id)
  if (!Number.isInteger(id) || sag === null) return <Findesikke />
  if (isError) {
    return (
      <>
        <Hoved titel="Sagen kunne ikke hentes" lang />
        <section className="band sektion">
          <Hentefejl proevIgen={() => void refetch()} />
        </section>
      </>
    )
  }
  return sag ? <Visning sag={sag} /> : <Henter />
}

/** Den afgørende afstemning, når sagen er stemt om i salen */
function afgoerendeAfstemning(sag: OdaSag): OdaAfstemning | undefined {
  return (sag.Sagstrin ?? [])
    .flatMap((t) => t.Afstemning ?? [])
    .filter((a) => a.typeid === 1)
    .sort((a, b) => b.id - a.id)[0]
}

function Visning({ sag }: { sag: OdaSag }) {
  const institutioner = useInstitutioner()
  const afstemning = afgoerendeAfstemning(sag)
  const udfald = laesKonklusion(sag.afstemningskonklusion) ?? laesKonklusion(afstemning?.konklusion)
  const titel = emne(sag.titelkort || sag.titel)
  const indhold = resume(sag.resume)
  const navne = naevnte(`${sag.titel} ${sag.titelkort ?? ''} ${indhold}`, institutioner)
  const trin = forloeb(sag.Sagstrin ?? [])
  const link = ftlink(sag)
  const iDag = idag()
  const erSpoergsmaal = sag.typeid === TYPE.p20
  return (
    <>
      <Hoved
        lang
        titel={titel}
        sti={[SAGSTYPER[sag.typeid], sag.nummer, sag.Periode && `samlingen ${sag.Periode.titel}`].filter(Boolean).join(' · ')}
        fund={udfaldstekst(sag, udfald)}
        note={erSpoergsmaal || emne(sag.titel) === titel ? undefined : sag.titel}
      />
      <section className="band sektion">
        <div className="delt">
          <div>
            {erSpoergsmaal ? (
              <>
                <h2>Spørgsmålet</h2>
                <p className="prosa">{sag.titel.trim()}</p>
              </>
            ) : indhold ? (
              <>
                <h2>Det handler sagen om</h2>
                <p className="prosa">{indhold}</p>
              </>
            ) : (
              <p className="under">Folketinget har ikke skrevet et resumé af sagen.</p>
            )}
            {sag.typeid === TYPE.aktstykke && sag.afgørelse && (
              <>
                <h2 className="mt-9">Finansudvalgets afgørelse</h2>
                <p className="prosa">{sag.afgørelse}</p>
              </>
            )}
            {udfald && <Stemmer udfald={udfald} afstemning={afstemning} />}
            <Dokumenter id={sag.id} link={link} />
          </div>
          <aside>
            {trin.length > 0 && (
              <>
                <h2>Forløb</h2>
                <ol className="trin">
                  {trin.map((t) => (
                    <li key={t.dato + t.tekst}>
                      <span>{t.tekst}</span>
                      <span>
                        {dato(t.dato)}
                        {t.dato > iDag && ', planlagt'}
                      </span>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {navne.length > 0 && (
              <>
                <h2 className="mt-9">Nævner</h2>
                <InstitutionsMaerker koder={navne.map((r) => r.kode)} hoejst={12} />
              </>
            )}
            <Aktoerer sag={sag} />
            <Emneord sag={sag} />
            {link && (
              <p className="mt-7">
                <a href={link} target="_blank" rel="noopener">
                  Læs hele sagen på ft.dk
                </a>
              </p>
            )}
          </aside>
        </div>
      </section>
    </>
  )
}

function udfaldstekst(sag: OdaSag, udfald: Udfald | null): string {
  const status = statustekst(sag.Sagsstatus?.status)
  const dele: string[] = []
  if (udfald) {
    const [ja, nej] = udfald.grupper
    dele.push(`${udfald.vedtaget ? 'Vedtaget' : 'Forkastet'} med ${antal(ja.antal, 'stemme', 'stemmer')} for og ${tal(nej.antal)} imod.`)
  } else if (sag.typeid === TYPE.aktstykke) {
    dele.push(`${afgoerelse(sag) ?? 'Ikke afgjort endnu'}${sag.afgørelsesdato ? ` ${dato(sag.afgørelsesdato)}` : ''}.`)
  } else if (status) {
    dele.push(`${status}.`)
  }
  if (/^\d+$/.test(sag.lovnummer?.trim() ?? '') && sag.lovnummerdato) {
    dele.push(`Lov nr. ${sag.lovnummer!.trim()} af ${dato(sag.lovnummerdato)}.`)
  }
  return dele.join(' ')
}

const STEMMENAVN: Record<Stemmevalg, string> = { for: 'For', imod: 'Imod', hverken: 'Hverken for eller imod' }

function Stemmer({ udfald, afstemning }: { udfald: Udfald; afstemning: OdaAfstemning | undefined }) {
  const antalFor = (v: Stemmevalg) => udfald.grupper.find((g) => g.valg === v)?.antal ?? 0
  return (
    <>
      <h2 className="mt-9">Sådan stemte partierne</h2>
      <Stemmelinje v={{ for: antalFor('for'), imod: antalFor('imod'), hverken: antalFor('hverken') }} />
      <dl className="partier">
        {udfald.grupper
          .filter((g) => g.antal > 0)
          .map((g) => (
            <div key={g.valg} className={g.valg}>
              <dt>
                <i />
                {STEMMENAVN[g.valg]}: {g.antal}
              </dt>
              <dd>{og(g.hvem.map(partinavn))}</dd>
            </div>
          ))}
      </dl>
      <p className="under lille">Den afsluttende afstemning. Medlemmer, der var fraværende, er ikke talt med.</p>
      {afstemning && <Medlemsstemmer afstemning={afstemning.id} />}
    </>
  )
}

const GRUPPER: [number, string][] = [
  [1, 'For'],
  [2, 'Imod'],
  [4, 'Hverken for eller imod'],
  [3, 'Fraværende'],
]

/** Hvert medlems stemme. Hentes først, når feltet åbnes. */
function Medlemsstemmer({ afstemning }: { afstemning: number }) {
  const [aabnet, setAabnet] = useState(false)
  const { data, isError, refetch } = useStemmer(afstemning, aabnet)
  return (
    <details className="mt-2" onToggle={(e) => e.currentTarget.open && setAabnet(true)}>
      <summary>Se, hvad hvert medlem stemte</summary>
      {isError ? (
        <Hentefejl proevIgen={() => void refetch()} />
      ) : data ? (
        GRUPPER.map(([type, navn]) => <Stemmegruppe key={type} navn={navn} stemmer={data.filter((s) => s.typeid === type)} />)
      ) : (
        <HenterListe />
      )}
    </details>
  )
}

function Stemmegruppe({ navn, stemmer }: { navn: string; stemmer: Stemme[] }) {
  if (!stemmer.length) return null
  const sorteret = [...stemmer].sort((a, b) => a.Aktør.navn.localeCompare(b.Aktør.navn, 'da'))
  return (
    <>
      <h3 className="mt-5">
        {navn} ({stemmer.length})
      </h3>
      <ul className="navneliste">
        {sorteret.map((s) => (
          <li key={s.id}>
            <Link to={medlemslink(s.Aktør.id)}>{s.Aktør.navn}</Link>
          </li>
        ))}
      </ul>
    </>
  )
}

const FOERSTE_DOKUMENTER = 10

function Dokumenter({ id, link }: { id: number; link: string | null }) {
  const [alle, setAlle] = useState(false)
  const { data, isError, refetch } = useSagsdokumenter(id)
  const liste = data?.value ?? []
  const ialt = data?.antal ?? liste.length
  return (
    <>
      <h2 className="mt-9">Dokumenter</h2>
      {isError ? (
        <Hentefejl proevIgen={() => void refetch()} />
      ) : !data ? (
        <HenterListe>Henter dokumenter …</HenterListe>
      ) : !liste.length ? (
        <p className="tom">Sagen har ingen dokumenter endnu.</p>
      ) : (
        <>
          <ul className="liste">
            {liste.slice(0, alle ? undefined : FOERSTE_DOKUMENTER).map((d) => {
              const filer = d.Dokument.Fil.filter((f) => f.filurl)
              return (
                <li key={d.id}>
                  <p className="meta">{dato(d.Dokument.dato)}</p>
                  <p className="emne">
                    {filer.length ? (
                      <a href={filer[0].filurl!} target="_blank" rel="noopener">
                        {d.Dokument.titel}
                      </a>
                    ) : (
                      d.Dokument.titel
                    )}
                  </p>
                  {filer.length > 1 && (
                    <p className="maerker">
                      {filer.slice(1, 6).map((f) => (
                        <a key={f.filurl} href={f.filurl!} target="_blank" rel="noopener">
                          {f.titel}
                        </a>
                      ))}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
          {!alle && liste.length > FOERSTE_DOKUMENTER && (
            <button type="button" className="knap mt-3.5" onClick={() => setAlle(true)}>
              Vis flere ({liste.length - FOERSTE_DOKUMENTER})
            </button>
          )}
          {ialt > liste.length && (
            <p className="under lille">
              Her er de {liste.length} nyeste af {tal(ialt)} dokumenter.{' '}
              {link && (
                <a href={link} target="_blank" rel="noopener">
                  Se dem alle på ft.dk
                </a>
              )}
            </p>
          )}
        </>
      )}
    </>
  )
}

const HOEJST_PR_ROLLE = 6
const PERSON = 5

function Aktoerer({ sag }: { sag: OdaSag }) {
  const grupper = Object.entries(ROLLER)
    .map(([rolle, navn]) => {
      const aktoerer = (sag.SagAktør ?? []).filter((a) => a.rolleid === Number(rolle)).map((a) => a.Aktør)
      return { navn, aktoerer: aktoerer.filter((a, i) => aktoerer.findIndex((b) => b.id === a.id) === i) }
    })
    .filter((g) => g.aktoerer.length)
  if (!grupper.length) return null
  return (
    <>
      <h2 className="mt-9">Hvem er med</h2>
      <dl className="roller">
        {grupper.map((g) => (
          <div key={g.navn}>
            <dt>{g.navn}</dt>
            <dd>
              {g.aktoerer.slice(0, HOEJST_PR_ROLLE).map((a, i) => (
                <span key={a.id}>
                  {i > 0 && ', '}
                  {a.typeid === PERSON ? <Link to={medlemslink(a.id)}>{a.navn}</Link> : a.navn}
                </span>
              ))}
              {g.aktoerer.length > HOEJST_PR_ROLLE && ` og ${g.aktoerer.length - HOEJST_PR_ROLLE} til`}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Emneord({ sag }: { sag: OdaSag }) {
  const ord = [...new Set((sag.EmneordSag ?? []).map((e) => e.Emneord.emneord))]
  if (!ord.length) return null
  return (
    <>
      <h2 className="mt-9">Emneord</h2>
      <p className="maerker">
        {ord.slice(0, 20).map((o) => (
          <Link key={o} to={`/folketinget/sager?emneord=${encodeURIComponent(o)}`}>
            {o}
          </Link>
        ))}
      </p>
    </>
  )
}
