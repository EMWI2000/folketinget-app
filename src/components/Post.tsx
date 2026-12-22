import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useInstitutioner } from '../data/hooks'
import type { Institution, Omtale, Post, Stemmetal } from '../data/typer'
import { medlemslink } from '../lib/folketinget'
import { dato } from '../lib/format'
import { institutionslink } from '../lib/institution'
import { POSTTYPER, erSpoergsmaal, svartekst, udfaldstekst } from '../lib/omtale'

/** Et medlem med parti. Navnet er et link, når Folketinget har en side om medlemmet. */
export function Medlemsnavn({ navn, medlemmer }: { navn: string; medlemmer: Omtale['medlemmer'] }) {
  const [id, parti] = medlemmer[navn] ?? [null, '']
  const tekst = parti ? `${navn} (${parti})` : navn
  return id == null ? <>{tekst}</> : <Link to={medlemslink(id)}>{tekst}</Link>
}

/** Fordelingen af stemmer som én delt linje */
export function Stemmelinje({ v }: { v: Pick<Stemmetal, 'for' | 'imod' | 'hverken'> }) {
  return (
    <div className="stemmelinje" aria-hidden="true">
      {v.for > 0 && <i style={{ flex: v.for }} />}
      {v.imod > 0 && <i className="imod" style={{ flex: v.imod }} />}
      {v.hverken > 0 && <i className="hverken" style={{ flex: v.hverken }} />}
    </div>
  )
}

function Titel({ p }: { p: Post }) {
  if (!erSpoergsmaal(p)) return <Link to={`/sag/${p.sag}`}>{p.emne}</Link>
  if (!p.url) return <>{p.emne}</>
  return (
    <a href={p.url} target="_blank" rel="noopener">
      {p.emne}
    </a>
  )
}

function Spoergere({ navne, medlemmer }: { navne: string[]; medlemmer: Omtale['medlemmer'] }) {
  if (!navne.length) return <>Spørger ikke oplyst</>
  return (
    <>
      {navne.map((n, i) => (
        <span key={n}>
          {i > 0 && ' og '}
          <Medlemsnavn navn={n} medlemmer={medlemmer} />
        </span>
      ))}
    </>
  )
}

export function InstitutionsMaerker({ koder, hoejst = 4 }: { koder: string[]; hoejst?: number }) {
  const institutioner = useInstitutioner()
  const fundne = koder.map((k) => institutioner.find((r) => r.kode === k)).filter((r): r is Institution => r != null)
  if (!fundne.length) return null
  return (
    <p className="maerker">
      {fundne.slice(0, hoejst).map((r) => (
        <Link key={r.kode} to={institutionslink(r)}>
          {r.navn}
        </Link>
      ))}
      {fundne.length > hoejst && <span>og {fundne.length - hoejst} mere</span>}
    </p>
  )
}

interface PostkortProps {
  p: Post
  medlemmer: Omtale['medlemmer']
  /** Ministeriet bag et aktstykke */
  ministerium?: string
  /** Vis, hvilke institutioner posten nævner */
  medInstitutioner?: boolean
}

/** Ét spørgsmål eller én sag i en liste */
export function Postkort({ p, medlemmer, ministerium, medInstitutioner }: PostkortProps) {
  let nederst: ReactNode
  if (erSpoergsmaal(p)) {
    nederst = (
      <>
        <Spoergere navne={p.spoergere} medlemmer={medlemmer} /> · {svartekst(p)}
      </>
    )
  } else {
    nederst = (
      <>
        {p.afstemning ? udfaldstekst(p.afstemning) : p.status}
        {ministerium && ` · ${ministerium}`}
      </>
    )
  }
  return (
    <li>
      <p className="meta">
        {POSTTYPER[p.type]}
        {p.nr && ` · ${p.nr}`} · {erSpoergsmaal(p) ? `stillet ${dato(p.stillet)}` : dato(p.dato)}
      </p>
      <p className="emne">
        <Titel p={p} />
      </p>
      <p className="meta">{nederst}</p>
      {medInstitutioner && <InstitutionsMaerker koder={p.institutioner} />}
    </li>
  )
}
