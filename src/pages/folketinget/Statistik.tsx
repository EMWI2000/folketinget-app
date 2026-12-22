import { Link, useSearchParams } from 'react-router-dom'
import { Bjaelker } from '../../components/Bjaelker'
import { Hoved, NoegletalRaekke } from '../../components/Hoved'
import { Samlingsvalg } from '../../components/Samlingsvalg'
import { Hentefejl, HenterListe } from '../../components/Tilstand'
import { useFilter } from '../../components/useFilter'
import { useAktstykker, usePerioder, useSamling, useSamlingstal } from '../../data/folketinget'
import type { Samlingstal } from '../../data/folketinget'
import { ministerium } from '../../lib/aktstykker'
import { SAGSTYPER, TYPE, statustekst } from '../../lib/folketinget'
import { datoLang, idag, tal } from '../../lib/format'
import { hyppigste } from '../../lib/omtale'

export default function Statistik() {
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg } = useFilter(setSoegning)
  const perioder = usePerioder()
  const nu = useSamling()
  const periode = Number(soegning.get('samling')) || (nu?.id ?? null)
  const samling = perioder.data?.find((p) => p.id === periode)
  const tallene = useSamlingstal(periode)
  const igang = samling != null && samling.slutdato.slice(0, 10) >= idag()
  const sager = tallene.data?.sager

  return (
    <>
      <Hoved
        titel={samling ? `Folketinget ${samling.titel}` : 'Statistik'}
        fane="Statistik"
        fund={
          samling &&
          `Samlingen ${igang ? 'begyndte' : 'løb fra'} ${datoLang(samling.startdato)}${igang ? ' og er stadig i gang.' : ` til ${datoLang(samling.slutdato)}.`}`
        }
        valg={
          <div className="skift">
            <Samlingsvalg perioder={perioder.data} valgt={periode} vaelg={(v) => vaelg('samling', v === String(nu?.id) ? '' : v)} />
          </div>
        }
      >
        <NoegletalRaekke
          liste={[
            { navn: 'Lovforslag', tal: tal(sager?.[TYPE.lovforslag]), under: vedtagne(tallene.data) },
            { navn: 'Beslutningsforslag', tal: tal(sager?.[TYPE.beslutningsforslag]), under: 'opfordrer eller pålægger regeringen noget' },
            { navn: '§\u00a020-spørgsmål', tal: tal(sager?.[TYPE.p20]), under: 'fra medlemmer til ministre' },
            { navn: 'Afstemninger', tal: tal(tallene.data?.afstemninger), under: 'i folketingssalen' },
          ]}
        />
      </Hoved>
      <section className="band sektion">
        {tallene.isError || perioder.isError ? (
          <Hentefejl proevIgen={() => void (perioder.isError ? perioder.refetch() : tallene.refetch())} />
        ) : !tallene.data ? (
          <div className="venter">
            <HenterListe>Tæller sagerne i Folketingets data …</HenterListe>
          </div>
        ) : (
          <div className="delt lige">
            <div>
              <h2>Sager efter type</h2>
              <p className="under">Vælg en type for at se sagerne.</p>
              <Bjaelker
                liste={Object.entries(tallene.data.sager)
                  .filter(([, n]) => n > 0)
                  .sort((a, b) => b[1] - a[1])
                  .map(([type, n]) => ({
                    id: type,
                    navn: <Link to={`/folketinget/sager?type=${type}&samling=${periode}`}>{SAGSTYPER[Number(type)]}</Link>,
                    vaerdi: n,
                    tekst: tal(n),
                  }))}
              />
            </div>
            <div>
              <h2>Hvor langt er lovforslagene</h2>
              <p className="under">Status for samlingens {tal(tallene.data.sager[TYPE.lovforslag])} lovforslag</p>
              <Bjaelker liste={statusser(tallene.data).map(([navn, n]) => ({ id: navn, navn, vaerdi: n, tekst: tal(n) }))} />
            </div>
          </div>
        )}
      </section>
      <Ministerier periode={periode} />
    </>
  )
}

/** Samme status kan have flere navne i kilden, så de lægges sammen */
function statusser(t: Samlingstal): [string, number][] {
  const samlet = new Map<string, number>()
  for (const [raa, n] of t.lovforslag) samlet.set(statustekst(raa), (samlet.get(statustekst(raa)) ?? 0) + n)
  return [...samlet].sort((a, b) => b[1] - a[1])
}

const ER_LOV = /^(Vedtaget|Stadfæstet)$/

function vedtagne(t: Samlingstal | undefined): string {
  if (!t) return 'henter …'
  return `${tal(statusser(t).reduce((sum, [navn, n]) => sum + (ER_LOV.test(navn) ? n : 0), 0))} er vedtaget`
}

function Ministerier({ periode }: { periode: number | null }) {
  const { data } = useAktstykker(periode)
  if (!data?.length) return null
  return (
    <section className="band sektion">
      <div>
        <h2>Aktstykker pr. ministerium</h2>
        <p className="under">Hvor mange gange ministeriet har spurgt Finansudvalget om penge.</p>
        <div className="tospaltet">
          <Bjaelker
            liste={hyppigste(data.map(ministerium)).map(([navn, n]) => ({
              id: navn,
              navn: <Link to={`/folketinget/aktstykker?ministerium=${encodeURIComponent(navn)}&samling=${periode}`}>{navn}</Link>,
              vaerdi: n,
              tekst: tal(n),
            }))}
          />
        </div>
      </div>
    </section>
  )
}
