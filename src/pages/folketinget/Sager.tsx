import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Hoved } from '../../components/Hoved'
import { InstitutionsMaerker } from '../../components/Post'
import { Samlingsvalg } from '../../components/Samlingsvalg'
import { Sidetal } from '../../components/Sidetal'
import { Soegefelt } from '../../components/Soegefelt'
import { Hentefejl, HenterListe } from '../../components/Tilstand'
import { useFilter } from '../../components/useFilter'
import { SAGER_PR_SIDE, usePerioder, useSager, useSamling } from '../../data/folketinget'
import type { Sagsraekke } from '../../data/folketinget'
import { useInstitutioner } from '../../data/hooks'
import { SAGSTYPER, TYPE, emne, laesKonklusion, statustekst } from '../../lib/folketinget'
import { antal, dato, tal } from '../../lib/format'
import { naevnte } from '../../lib/omtale'

const VALGTYPER = [
  TYPE.lovforslag, TYPE.beslutningsforslag, TYPE.forespoergsel, TYPE.p20, TYPE.aktstykke, TYPE.redegoerelse, TYPE.vedtagelse,
  TYPE.kommissionsforslag, TYPE.raadsmoede, TYPE.statsrevisorer,
]

export default function Sager() {
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg, ryd } = useFilter(setSoegning)
  const [nulstillet, setNulstillet] = useState(0)
  const resultater = useRef<HTMLDivElement>(null)
  const perioder = usePerioder()
  const nu = useSamling()

  const q = soegning.get('q') ?? ''
  const emneord = soegning.get('emneord') ?? ''
  const type = Number(soegning.get('type')) || null
  const samling = soegning.get('samling')
  const side = Math.max(1, Number(soegning.get('side')) || 1)
  // Et emneord følger sagerne på tværs af samlinger, så det søger i alle, medmindre der er valgt en
  const alle = samling === 'alle' || (samling == null && emneord !== '')
  const periode = alle ? null : samling ? Number(samling) : (nu?.id ?? null)
  const klar = alle || periode != null
  const sager = useSager(klar ? { q, emneord, type, periode, side } : null)

  const skift = (navn: string, vaerdi: string) => vaelg(navn, vaerdi, ['side'])
  const ialt = sager.data?.antal ?? 0
  const gaaTil = (ny: number) => {
    vaelg('side', ny > 1 ? String(ny) : '')
    resultater.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <>
      <Hoved
        titel="Sager i Folketinget"
        fane="Sager"
        fund="Lovforslag, beslutningsforslag, spørgsmål, aktstykker og andre sager, hentet direkte fra Folketinget."
      />
      <section className="band sektion">
        <div>
          <div className="filtre tre">
            <Soegefelt
              key={nulstillet}
              navn="Søg i titler og resuméer, eller skriv et nummer"
              start={q}
              hjaelp="fx politi eller L 73"
              vedSoegning={(t) => skift('q', t.trim())}
            />
            <label>
              Type
              <select value={type ?? ''} onChange={(e) => skift('type', e.target.value)}>
                <option value="">Alle</option>
                {VALGTYPER.map((t) => (
                  <option key={t} value={t}>
                    {SAGSTYPER[t]}
                  </option>
                ))}
              </select>
            </label>
            <Samlingsvalg perioder={perioder.data} valgt={periode} vaelg={(v) => skift('samling', v)} medAlle />
          </div>
          {emneord && (
            <p className="mb-3">
              Emneord: <b>{emneord}</b>{' '}
              <button type="button" className="tekstknap" onClick={() => skift('emneord', '')}>
                Fjern
              </button>
            </p>
          )}
          <div className="linje midt" ref={resultater}>
            <p role="status">{sager.data && `${antal(ialt, 'sag', 'sager')}${q || type || emneord ? ' passer til valget' : ', senest opdateret først'}`}</p>
            {(q || type || emneord || samling) && (
              <button
                type="button"
                className="knap"
                onClick={() => {
                  ryd()
                  setNulstillet(nulstillet + 1)
                }}
              >
                Ryd valg
              </button>
            )}
          </div>
          {sager.isError || perioder.isError ? (
            <Hentefejl proevIgen={() => void (perioder.isError ? perioder.refetch() : sager.refetch())} />
          ) : sager.data ? (
            <Resultater sager={sager.data.value} venter={sager.isPlaceholderData} soegerIAlle={alle} soegIAlle={() => skift('samling', 'alle')} />
          ) : (
            <div className="venter">
              <HenterListe />
            </div>
          )}
          <Sidetal side={side} sider={Math.ceil(ialt / SAGER_PR_SIDE)} gaaTil={gaaTil} />
        </div>
      </section>
    </>
  )
}

interface ResultaterProps {
  sager: Sagsraekke[]
  venter: boolean
  soegerIAlle: boolean
  soegIAlle: () => void
}

function Resultater({ sager, venter, soegerIAlle, soegIAlle }: ResultaterProps) {
  const institutioner = useInstitutioner()
  return (
    <ul className="liste" style={{ opacity: venter ? 0.55 : 1 }} aria-busy={venter}>
      {sager.map((s) => (
        <li key={s.id}>
          <p className="meta">{[SAGSTYPER[s.typeid], s.nummer, s.Periode?.titel, `opdateret ${dato(s.opdateringsdato)}`].filter(Boolean).join(' · ')}</p>
          <p className="emne">
            <Link to={`/sag/${s.id}`}>{emne(s.titelkort || s.titel)}</Link>
          </p>
          <p className="meta">{resultat(s)}</p>
          <InstitutionsMaerker koder={naevnte(s.titel, institutioner).map((r) => r.kode)} />
        </li>
      ))}
      {!sager.length && (
        <li className="tom">
          Ingen sager passer til valget.{' '}
          {!soegerIAlle && (
            <button type="button" className="tekstknap" onClick={soegIAlle}>
              Søg i alle samlinger
            </button>
          )}
        </li>
      )}
    </ul>
  )
}

function resultat(s: Sagsraekke): string {
  const status = statustekst(s.Sagsstatus?.status)
  const udfald = laesKonklusion(s.afstemningskonklusion)
  if (!udfald) return status
  const [ja, nej] = udfald.grupper
  return `${status || (udfald.vedtaget ? 'Vedtaget' : 'Forkastet')}, ${tal(ja.antal)} for og ${tal(nej.antal)} imod`
}
