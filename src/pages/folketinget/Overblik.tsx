import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bjaelker } from '../../components/Bjaelker'
import { DuFoelger } from '../../components/DuFoelger'
import { Hoved, NoegletalRaekke } from '../../components/Hoved'
import { Institutionsvalg } from '../../components/Institutionsvalg'
import { Medlemsnavn, Postkort, Stemmelinje } from '../../components/Post'
import { Hentefejl, HenterListe } from '../../components/Tilstand'
import { useFilter } from '../../components/useFilter'
import { useSenesteAfstemninger } from '../../data/folketinget'
import type { Afstemning } from '../../data/folketinget'
import { useInstitutioner, useOmtale } from '../../data/hooks'
import type { Institution, Omtale, Post } from '../../data/typer'
import { emne, laesKonklusion, partinavn } from '../../lib/folketinget'
import { antal, dato, datoLang, og, tal } from '../../lib/format'
import { institutionslink } from '../../lib/institution'
import { POSTTYPER, erSpoergsmaal, hyppigste, udenSvar } from '../../lib/omtale'

export default function Overblik() {
  const institutioner = useInstitutioner()
  const omtale = useOmtale()
  const spoergsmaal = omtale.poster.filter(erSpoergsmaal)
  const nytal = (type: Post['type']) => omtale.poster.filter((p) => p.type === type).length
  const mest = institutioner.filter((r) => r.spoergsmaal).sort((a, b) => b.spoergsmaal - a.spoergsmaal)
  return (
    <>
      <Hoved
        titel="Folketinget og institutionerne"
        fane="Folketinget"
        fund={`${mest.length} af statens ${institutioner.length} institutioner er nævnt i et spørgsmål siden ${datoLang(omtale.fra)}. ${mest[0].navn} fylder mest med ${tal(mest[0].spoergsmaal)}.`}
      >
        <NoegletalRaekke
          liste={[
            {
              navn: 'Spørgsmål om institutioner',
              tal: tal(spoergsmaal.length),
              under: `${tal(spoergsmaal.filter(udenSvar).length)} uden svar ${datoLang(omtale.hentet)}`,
            },
            { navn: 'Lovforslag', tal: tal(nytal('lovforslag')), under: 'nævner en institution' },
            { navn: 'Beslutningsforslag', tal: tal(nytal('beslutningsforslag')), under: 'nævner en institution' },
            { navn: 'Aktstykker', tal: tal(nytal('aktstykke')), under: 'om penge til ministerierne' },
          ]}
        />
      </Hoved>
      <SenesteAfstemninger />
      <section className="band sektion">
        <div className="delt">
          <Sagsliste institutioner={institutioner} omtale={omtale} />
          <aside>
            <DuFoelger institutioner={institutioner} omtale={omtale} />
            <h2>Mest nævnt</h2>
            <p className="under">Antal spørgsmål siden {datoLang(omtale.fra)}</p>
            <Bjaelker
              liste={mest.slice(0, 10).map((r) => ({
                id: r.kode,
                navn: <Link to={institutionslink(r)}>{r.navn}</Link>,
                vaerdi: r.spoergsmaal,
                tekst: tal(r.spoergsmaal),
              }))}
            />
            <h2 className="mt-9">Spørger mest</h2>
            <p className="under">Kun spørgsmål, der nævner en institution</p>
            <Bjaelker
              liste={hyppigste(
                spoergsmaal.flatMap((p) => p.spoergere.filter((n) => n !== 'Udvalget')),
                10,
              ).map(([navn, n]) => ({
                id: navn,
                navn: <Medlemsnavn navn={navn} medlemmer={omtale.medlemmer} />,
                vaerdi: n,
                tekst: tal(n),
              }))}
            />
          </aside>
        </div>
      </section>
    </>
  )
}

const AFSTEMNINGER = 6

function SenesteAfstemninger() {
  const [hvorMange, setHvorMange] = useState(AFSTEMNINGER)
  const { data, isError, refetch } = useSenesteAfstemninger(hvorMange)
  return (
    <section className="band sektion">
      <div>
        <div className="linje">
          <h2>Seneste afstemninger</h2>
          {data && data.length === hvorMange && hvorMange < 48 && (
            <button type="button" className="knap" onClick={() => setHvorMange(hvorMange * 2)}>
              Vis flere
            </button>
          )}
        </div>
        {isError ? (
          <Hentefejl proevIgen={() => void refetch()} />
        ) : data ? (
          <ul className="afstemninger">
            {data.map((a) => (
              <Afstemningskort key={a.id} a={a} />
            ))}
          </ul>
        ) : (
          <div className="venter">
            <HenterListe />
          </div>
        )}
      </div>
    </section>
  )
}

function Afstemningskort({ a }: { a: Afstemning }) {
  const sag = a.Sagstrin?.Sag
  const udfald = laesKonklusion(a.konklusion)
  const n = (valg: 'for' | 'imod' | 'hverken') => udfald?.grupper.find((g) => g.valg === valg)?.antal ?? 0
  return (
    <li>
      <p className="meta">
        {[sag?.nummer, a.Møde && dato(a.Møde.dato)].filter(Boolean).join(' · ')}
      </p>
      <p className="emne">{sag ? <Link to={`/sag/${sag.id}`}>{emne(sag.titelkort || sag.titel)}</Link> : 'Afstemning'}</p>
      {udfald && <Stemmelinje v={{ for: n('for'), imod: n('imod'), hverken: n('hverken') }} />}
      <p className="meta">
        <b>{a.vedtaget ? 'Vedtaget' : 'Forkastet'}</b>
        {udfald && ` med ${n('for')} for og ${n('imod')} imod`}
      </p>
    </li>
  )
}

const FOERSTE = 20
const FLERE = 30
const HAR_AFSTEMNING = 'afstemning'

function Sagsliste({ institutioner, omtale }: { institutioner: Institution[]; omtale: Omtale }) {
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg, ryd } = useFilter(setSoegning)
  const [vis, setVis] = useState(FOERSTE)
  const valg = {
    q: soegning.get('q') ?? '',
    type: soegning.get('type') ?? '',
    institution: soegning.get('institution') ?? '',
    parti: soegning.get('parti') ?? '',
  }
  const parti = (navn: string) => omtale.medlemmer[navn]?.[1]
  const partier = hyppigste(
    omtale.poster
      .filter(erSpoergsmaal)
      .flatMap((p) => p.spoergere.map(parti))
      .filter((p): p is string => Boolean(p)),
  )
  const ord = valg.q.trim().toLowerCase()
  const passer = (p: Post) => {
    const spoergere = erSpoergsmaal(p) ? p.spoergere : []
    return (
      (!valg.type || (valg.type === HAR_AFSTEMNING ? !erSpoergsmaal(p) && p.afstemning != null : p.type === valg.type)) &&
      (!valg.institution || p.institutioner.includes(valg.institution)) &&
      (!valg.parti || spoergere.some((n) => parti(n) === valg.parti)) &&
      (!ord || `${p.emne} ${p.nr} ${spoergere.join(' ')}`.toLowerCase().includes(ord))
    )
  }
  const liste = omtale.poster.filter(passer)
  const valgt = Object.values(valg).some(Boolean)
  const skift = (navn: string, vaerdi: string) => {
    setVis(FOERSTE)
    vaelg(navn, vaerdi)
  }
  return (
    <div>
      <h2 className="mb-3.5">Spørgsmål og sager om institutioner</h2>
      <div className="filtre">
        <label>
          Søg i emner
          <input type="search" autoComplete="off" value={valg.q} onChange={(e) => skift('q', e.target.value)} />
        </label>
        <label>
          Type
          <select value={valg.type} onChange={(e) => skift('type', e.target.value)}>
            <option value="">Alle</option>
            {Object.entries(POSTTYPER).map(([v, navn]) => (
              <option key={v} value={v}>
                {navn}
              </option>
            ))}
            <option value={HAR_AFSTEMNING}>Har været til afstemning</option>
          </select>
        </label>
        <label>
          Institution
          <select value={valg.institution} onChange={(e) => skift('institution', e.target.value)}>
            <option value="">Alle</option>
            <Institutionsvalg institutioner={institutioner} />
          </select>
        </label>
        <label>
          Spørgers parti
          <select value={valg.parti} onChange={(e) => skift('parti', e.target.value)}>
            <option value="">Alle</option>
            {partier.map(([p]) => (
              <option key={p} value={p}>
                {partinavn(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="linje midt">
        <p role="status">
          {valgt ? `${antal(liste.length, 'sag eller spørgsmål', 'sager og spørgsmål')} passer til valget` : `${tal(liste.length)} sager og spørgsmål, nyeste først`}
        </p>
        {valgt && (
          <button
            type="button"
            className="knap"
            onClick={() => {
              setVis(FOERSTE)
              ryd()
            }}
          >
            Ryd valg
          </button>
        )}
      </div>
      <ul className="liste">
        {liste.slice(0, vis).map((p) => (
          <Postkort
            key={erSpoergsmaal(p) ? `d${p.dok}` : `s${p.sag}`}
            p={p}
            medlemmer={omtale.medlemmer}
            ministerium={erSpoergsmaal(p) ? undefined : ministerier(p.paragraf, institutioner)}
            medInstitutioner
          />
        ))}
        {!liste.length && (
          <li className="tom">
            Intet passer til valget. <Link to={`/folketinget/sager${valg.q ? `?q=${encodeURIComponent(valg.q)}` : ''}`}>Søg i alle Folketingets sager</Link>,
            også dem, der ikke nævner en institution.
          </li>
        )}
      </ul>
      {liste.length > vis && (
        <button type="button" className="knap mt-3.5" onClick={() => setVis(vis + FLERE)}>
          Vis flere ({tal(liste.length - vis)})
        </button>
      )}
      <p className="under lille">
        Listen er hentet {datoLang(omtale.hentet)} og dækker {og(['spørgsmål', 'lovforslag', 'beslutningsforslag', 'forespørgsler'])}, der nævner en
        institution ved navn, og alle aktstykker. <Link to="/folketinget/sager">Søg i alle sager</Link> for at se det nyeste.
      </p>
    </div>
  )
}

/** Ministeriet bag en paragraf i finansloven for 2026, som aktstykkerne følger */
function ministerier(paragraf: string | undefined, institutioner: Institution[]): string | undefined {
  return paragraf && institutioner.find((r) => r.kode.startsWith(paragraf))?.ministerium2026
}
