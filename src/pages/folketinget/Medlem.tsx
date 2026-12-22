import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bjaelker } from '../../components/Bjaelker'
import { Hoved, NoegletalRaekke } from '../../components/Hoved'
import { Postkort } from '../../components/Post'
import { Hentefejl, Henter, HenterListe } from '../../components/Tilstand'
import { useMedlemsStemmer, useMedlemsprofil, useMedlemssager } from '../../data/folketinget'
import type { MedlemsAfstemning, Medlemsprofil } from '../../data/folketinget'
import { useInstitutioner, useOmtale } from '../../data/hooks'
import type { Spoergsmaal } from '../../data/typer'
import { SAGSTYPER, emne, laesBiografi, statustekst } from '../../lib/folketinget'
import { dato, datoLang, tal } from '../../lib/format'
import { institutionslink } from '../../lib/institution'
import { erSpoergsmaal, hyppigste } from '../../lib/omtale'
import Findesikke from '../Findesikke'

export default function MedlemSide() {
  const id = Number(useParams().id)
  const { data, isError, refetch } = useMedlemsprofil(id)
  if (!Number.isInteger(id) || data === null) return <Findesikke />
  if (isError) {
    return (
      <>
        <Hoved titel="Medlemmet kunne ikke hentes" lang />
        <section className="band sektion">
          <Hentefejl proevIgen={() => void refetch()} />
        </section>
      </>
    )
  }
  return data ? <Visning medlem={data} /> : <Henter />
}

function Visning({ medlem }: { medlem: Medlemsprofil }) {
  const omtale = useOmtale()
  const profil = laesBiografi(medlem.biografi)
  const spoergsmaal = omtale.poster.filter(erSpoergsmaal).filter((p) => p.spoergere.includes(medlem.navn))
  const stemmer = useMedlemsStemmer(medlem.id, FOERSTE_HENTET)
  const sager = useMedlemssager(medlem.id, FOERSTE_HENTET)
  return (
    <>
      <Hoved titel={medlem.navn} sti={profil?.parti} fund={profil?.valgt[0]} note={profil?.minister.length ? profil.minister.join(' ') : undefined}>
        <NoegletalRaekke
          liste={[
            { navn: 'Afstemninger', tal: tal(stemmer.data?.antal), under: 'i Folketingets data, også ved fravær' },
            { navn: 'Sager rejst', tal: tal(sager.data?.antal), under: 'forslag, forespørgsler og § 20-spørgsmål' },
            { navn: 'Spørgsmål om institutioner', tal: tal(spoergsmaal.length), under: `siden ${datoLang(omtale.fra)}` },
          ]}
        />
      </Hoved>
      {spoergsmaal.length > 0 && <OmInstitutioner spoergsmaal={spoergsmaal} />}
      <section className="band sektion">
        <div className="delt lige">
          <Stemmer id={medlem.id} />
          <Sager id={medlem.id} />
        </div>
      </section>
    </>
  )
}

const FOERSTE = 6
/** Tallene øverst og listerne nederst deler det første opslag */
const FOERSTE_HENTET = 12

function OmInstitutioner({ spoergsmaal }: { spoergsmaal: Spoergsmaal[] }) {
  const institutioner = useInstitutioner()
  const omtale = useOmtale()
  const [vis, setVis] = useState(FOERSTE)
  const om = hyppigste(
    spoergsmaal.flatMap((p) => p.institutioner),
    8,
  )
  return (
    <section className="band sektion">
      <div className="delt">
        <div>
          <h2>Spørger om institutionerne</h2>
          <ul className="liste mt-3">
            {spoergsmaal.slice(0, vis).map((p) => (
              <Postkort key={p.dok} p={p} medlemmer={omtale.medlemmer} medInstitutioner />
            ))}
          </ul>
          {spoergsmaal.length > vis && (
            <button type="button" className="knap mt-3.5" onClick={() => setVis(vis + 20)}>
              Vis flere ({spoergsmaal.length - vis})
            </button>
          )}
        </div>
        <aside>
          <h2>Spørger mest om</h2>
          <p className="under">Antal spørgsmål siden {datoLang(omtale.fra)}</p>
          <Bjaelker
            liste={om.map(([kode, n]) => {
              const r = institutioner.find((x) => x.kode === kode)!
              return { id: kode, navn: <Link to={institutionslink(r)}>{r.navn}</Link>, vaerdi: n, tekst: tal(n) }
            })}
          />
        </aside>
      </div>
    </section>
  )
}

const STEMME: Record<number, string> = { 1: 'Stemte for', 2: 'Stemte imod', 3: 'Fraværende', 4: 'Stemte hverken for eller imod' }
const AFSTEMNINGSTYPE: Record<number, string> = { 2: 'udvalgsindstilling', 3: 'forslag til vedtagelse', 4: 'ændringsforslag' }

function Stemmer({ id }: { id: number }) {
  const [vis, setVis] = useState(FOERSTE_HENTET)
  const { data, isError, isPlaceholderData, refetch } = useMedlemsStemmer(id, vis)
  return (
    <div>
      <h2>Seneste stemmer</h2>
      {isError ? (
        <Hentefejl proevIgen={() => void refetch()} />
      ) : !data ? (
        <HenterListe />
      ) : !data.stemmer.length ? (
        <p className="tom">Medlemmet har ikke stemt endnu.</p>
      ) : (
        <>
          <ul className="liste mt-3">
            {data.stemmer.map((s) => (
              <Stemmerad key={s.id} s={s} />
            ))}
          </ul>
          {data.antal > data.stemmer.length && vis < 100 && (
            <button type="button" className="knap mt-3.5" disabled={isPlaceholderData} onClick={() => setVis(Math.min(100, vis * 3))}>
              {isPlaceholderData ? 'Henter …' : 'Vis flere'}
            </button>
          )}
        </>
      )}
    </div>
  )
}

function Stemmerad({ s }: { s: MedlemsAfstemning }) {
  return (
    <li>
      <p className="meta">{[s.sag?.nummer, s.dato && dato(s.dato), AFSTEMNINGSTYPE[s.typeid]].filter(Boolean).join(' · ')}</p>
      <p className="emne">{s.sag ? <Link to={`/sag/${s.sag.id}`}>{emne(s.sag.titelkort || s.sag.titel)}</Link> : 'Afstemning'}</p>
      <p className="meta">
        <b>{STEMME[s.stemme]}</b> · {s.vedtaget ? 'Vedtaget' : 'Forkastet'}
      </p>
    </li>
  )
}

function Sager({ id }: { id: number }) {
  const [vis, setVis] = useState(FOERSTE_HENTET)
  const { data, isError, isPlaceholderData, refetch } = useMedlemssager(id, vis)
  return (
    <div>
      <h2>Seneste sager</h2>
      {isError ? (
        <Hentefejl proevIgen={() => void refetch()} />
      ) : !data ? (
        <HenterListe />
      ) : !data.value.length ? (
        <p className="tom">Medlemmet har ikke selv rejst sager.</p>
      ) : (
        <>
          <ul className="liste mt-3">
            {data.value.map((x) => (
              <li key={x.id}>
                <p className="meta">{[SAGSTYPER[x.Sag.typeid], x.Sag.nummer, dato(x.Sag.opdateringsdato)].filter(Boolean).join(' · ')}</p>
                <p className="emne">
                  <Link to={`/sag/${x.Sag.id}`}>{emne(x.Sag.titelkort || x.Sag.titel)}</Link>
                </p>
                <p className="meta">{statustekst(x.Sag.Sagsstatus?.status)}</p>
              </li>
            ))}
          </ul>
          {(data.antal ?? 0) > data.value.length && vis < 100 && (
            <button type="button" className="knap mt-3.5" disabled={isPlaceholderData} onClick={() => setVis(Math.min(100, vis * 3))}>
              {isPlaceholderData ? 'Henter …' : 'Vis flere'}
            </button>
          )}
        </>
      )}
    </div>
  )
}
