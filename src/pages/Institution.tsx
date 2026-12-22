import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Bjaelker } from '../components/Bjaelker'
import { Foelgknap } from '../components/DuFoelger'
import { Hoved, NoegletalRaekke } from '../components/Hoved'
import { Institutionsvalg } from '../components/Institutionsvalg'
import { Penge } from '../components/Penge'
import { Medlemsnavn, Postkort } from '../components/Post'
import { useNytOmInstitution } from '../data/folketinget'
import { useInstitutioner, useOmtale } from '../data/hooks'
import type { Institution, Omtale, Post } from '../data/typer'
import { hentFil, tilCsv } from '../lib/csv'
import type { Celle } from '../lib/csv'
import { antal, beloeb, datoLang, kontonr, kvartalstekst, og, tal } from '../lib/format'
import {
  FINANSLOV_2027, FOERSTE_KVARTAL, NYESTE_KVARTAL, aarsvaerkstekst, fund, fundNaeste, institutionslink, kontonumre, kontoperioder, kontroltekst,
  maanedsloen, sidste, udenLoental,
} from '../lib/institution'
import { erSpoergsmaal, hyppigste, udenSvar } from '../lib/omtale'
import Findesikke from './Findesikke'

export default function InstitutionSide() {
  const { adresse = '' } = useParams()
  const institutioner = useInstitutioner()
  const omtale = useOmtale()
  const kode = /^\d{6}/.exec(adresse)?.[0]
  const r = institutioner.find((x) => x.kode === kode)
  if (!r) return <Findesikke />
  const rigtig = institutionslink(r)
  // Navnet i adressen er kun til pynt, men skal være det rigtige, når siden deles
  if (`/institution/${adresse}` !== rigtig) return <Navigate to={rigtig} replace />
  return <Visning r={r} institutioner={institutioner} omtale={omtale} />
}

function Visning({ r, institutioner, omtale }: { r: Institution; institutioner: Institution[]; omtale: Omtale }) {
  const gaaTil = useNavigate()
  const { poster, frisk } = useNytOmInstitution(r, omtale)
  const om = poster.filter((p) => p.institutioner.includes(r.kode))
  const spoergsmaal = om.filter(erSpoergsmaal)
  const nu = sidste(r)

  return (
    <>
      <Hoved
        titel={r.navn}
        sti={r.ministerium}
        fund={[fund(r), fundNaeste(r)].filter(Boolean).join(' ')}
        note={r.note}
        valg={
          <label className="skift">
            Skift institution
            <select
              value={r.kode}
              onChange={(e) => gaaTil(institutionslink(institutioner.find((x) => x.kode === e.target.value)!))}
            >
              <Institutionsvalg institutioner={institutioner} />
            </select>
          </label>
        }
      >
        <NoegletalRaekke
          liste={[
            { navn: 'Bevilling 2026', tal: beloeb(nu.endelig), under: 'mio. kr., efter egne indtægter' },
            { navn: 'Udgifter i alt 2026', tal: beloeb(nu.udgifter), under: nu.indtaegter > 0 ? `mio. kr., heraf ${beloeb(nu.indtaegter)} dækket af indtægter` : 'mio. kr., ingen egne indtægter' },
            { navn: 'Årsværk', ...aarsvaerkstekst(r) },
            {
              navn: 'Spørgsmål',
              tal: r.soeg ? tal(spoergsmaal.length) : '–',
              under: r.soeg ? `i Folketinget siden ${datoLang(omtale.fra)}` : 'kan ikke søges frem på navn',
            },
          ]}
        />
        <div className="knapper mt-6">
          <Link className="knap" to={`/sammenlign?i=${r.kode}`}>
            Sammenlign med andre
          </Link>
          <Foelgknap r={r} />
          <button type="button" className="knap" onClick={() => hentTal(r)}>
            Hent tallene som CSV
          </button>
        </div>
      </Hoved>
      <section className="band sektion">
        <div className="delt">
          <div>
            <Penge serie={r} navn={r.navn} startMed={r.indtaegtsdaekket ? 'udgifter' : 'bevilling'} />
          </div>
          <Seneste r={r} om={om} poster={poster} medlemmer={omtale.medlemmer} />
        </div>
      </section>
      <section className="band sektion">
        <div className="delt lige">
          <Udgifter r={r} />
          <Ansatte r={r} />
        </div>
      </section>
      <Omtalt r={r} om={om} poster={poster} omtale={omtale} frisk={frisk} />
      <Metode r={r} omtale={omtale} />
    </>
  )
}

/** De nyeste fra Folketinget: helst to spørgsmål, en sag og et aktstykke */
function udvalgte(om: Post[], poster: Post[]): Post[] {
  const spoergsmaal = om.filter(erSpoergsmaal)
  const aktstykker = poster.filter((p) => p.type === 'aktstykke')
  const valgt = new Set<Post>(spoergsmaal.slice(0, 2))
  const sag = om.find((p) => !erSpoergsmaal(p) && p.type !== 'aktstykke')
  const aktstykke = om.find((p) => p.type === 'aktstykke') ?? aktstykker[0]
  if (sag) valgt.add(sag)
  if (aktstykke) valgt.add(aktstykke)
  for (const p of [...spoergsmaal.slice(2), ...aktstykker]) if (valgt.size < 4) valgt.add(p)
  return [...valgt].sort((a, b) => b.dato.localeCompare(a.dato))
}

interface OmtaleProps {
  r: Institution
  /** Det, der nævner institutionen */
  om: Post[]
  /** Det samme og alle ministeriets aktstykker */
  poster: Post[]
}

function Seneste({ r, om, poster, medlemmer }: OmtaleProps & { medlemmer: Omtale['medlemmer'] }) {
  const liste = udvalgte(om, poster)
  return (
    <div>
      <h2>Seneste fra Folketinget</h2>
      {!om.length && (
        <p className="under">{r.soeg && 'Ingen sager nævner institutionen ved navn. '}Her er ministeriets nyeste aktstykker.</p>
      )}
      <ul className="liste">
        {liste.map((p) => (
          <Postkort key={postnoegle(p)} p={p} medlemmer={medlemmer} ministerium={bagAktstykke(p, r)} />
        ))}
        {!liste.length && <li className="tom">Ingen sager fundet.</li>}
      </ul>
      {om.length > 4 && (
        <p className="mt-3.5">
          <a className="knap" href="#folketinget">
            Se alle {om.length}
          </a>
        </p>
      )}
    </div>
  )
}

function postnoegle(p: Post): string {
  return erSpoergsmaal(p) ? `d${p.dok}` : `s${p.sag}`
}

/** Ministeriets aktstykker handler sjældent om institutionen selv, så der skal stå, hvem de kommer fra */
function bagAktstykke(p: Post, r: Institution): string | undefined {
  return p.type === 'aktstykke' && !p.institutioner.includes(r.kode) ? r.ministerium : undefined
}

const HOEJST_UDGIFTER = 7

function udgiftstitel(udgifter: [string, number][], ialt: number): string {
  if (!udgifter.length) return 'Udgifter'
  if (udgifter.length === 1) return 'Finansloven deler ikke udgifterne op'
  return `${udgifter[0][0]} er ${tal((udgifter[0][1] / ialt) * 100)} procent af udgifterne`
}

function Udgifter({ r }: { r: Institution }) {
  const udgifter = r.udgifter.filter(([, v]) => v > 0)
  const resten = [...udgifter.slice(HOEJST_UDGIFTER), ...r.udgifter.filter(([, v]) => v < 0)]
  return (
    <div>
      <h2>{udgiftstitel(udgifter, sidste(r).udgifter)}</h2>
      <p className="under">Finansloven for 2026, mio. kr.</p>
      {udgifter.length ? (
        <Bjaelker
          liste={udgifter.slice(0, HOEJST_UDGIFTER).map(([navn, v]) => ({ id: navn, navn, vaerdi: v, tekst: tal(v, 1) }))}
        />
      ) : (
        <p className="tom">Der er ingen udgifter på finansloven for 2026.</p>
      )}
      {resten.length > 0 && <p className="under lille">{og(resten.map(([navn, v]) => `${navn} ${tal(v, 1)}`))}.</p>}
    </div>
  )
}

const HOEJST_GRUPPER = 8

function Ansatte({ r }: { r: Institution }) {
  const resten = r.grupper.slice(HOEJST_GRUPPER)
  if (!r.grupper.length) {
    return (
      <div>
        <h2>Løntal mangler</h2>
        <p className="under">{udenLoental(r)}</p>
      </div>
    )
  }
  return (
    <div>
      <h2>{r.grupper[0][0]} er den største gruppe</h2>
      <p className="under">
        Årsværk og månedsløn med pension og tillæg, {kvartalstekst(NYESTE_KVARTAL)}. Gennemsnittet er {tal(maanedsloen(r))} kr.
      </p>
      <Bjaelker
        liste={r.grupper.slice(0, HOEJST_GRUPPER).map(([navn, aarsv, loen]) => ({
          id: navn,
          navn: (
            <>
              {navn} <small>{tal(loen)} kr.</small>
            </>
          ),
          vaerdi: aarsv,
          tekst: tal(aarsv),
        }))}
      />
      {resten.length > 0 && (
        <p className="under lille">
          {antal(resten.length, 'mindre gruppe', 'mindre grupper')} udgør tilsammen {tal(resten.reduce((t, [, a]) => t + a, 0))} årsværk.
        </p>
      )}
    </div>
  )
}

type Fane = 'spoergsmaal' | 'udensvar' | 'sager' | 'aktstykker'
const FOERSTE = 8
const FLERE = 20

function Omtalt({ r, om, poster, omtale, frisk }: OmtaleProps & { omtale: Omtale; frisk: boolean }) {
  const spoergsmaal = om.filter(erSpoergsmaal)
  const lister: Record<Fane, Post[]> = {
    spoergsmaal,
    udensvar: om.filter(udenSvar),
    sager: om.filter((p) => !erSpoergsmaal(p)),
    aktstykker: poster.filter((p) => p.type === 'aktstykke'),
  }
  const [fane, setFane] = useState<Fane>(spoergsmaal.length ? 'spoergsmaal' : lister.sager.length ? 'sager' : 'aktstykker')
  const [vis, setVis] = useState(FOERSTE)
  const faner: [Fane, string][] = [
    ['spoergsmaal', 'Spørgsmål'],
    ['udensvar', 'Uden svar'],
    ['sager', 'Love og sager'],
    ['aktstykker', 'Ministeriets aktstykker'],
  ]
  const liste = lister[fane]
  const spoergere = hyppigste(
    spoergsmaal.flatMap((p) => p.spoergere),
    7,
  )
  return (
    <section className="band sektion" id="folketinget">
      <div className="delt">
        <div>
          <h2>Det spørger Folketinget om</h2>
          <p className="under">
            Alt, der nævner {r.navn} ved navn i de seneste tre samlinger, og ministeriets aktstykker.{' '}
            {frisk ? 'Det nyeste er hentet lige nu.' : `Hentet ${datoLang(omtale.hentet)}.`}
          </p>
          <div className="knapper my-4" role="group" aria-label="Vælg sagstype">
            {faner.map(([v, navn]) => (
              <button
                key={v}
                type="button"
                className="knap"
                aria-pressed={v === fane}
                onClick={() => {
                  setFane(v)
                  setVis(FOERSTE)
                }}
              >
                {navn} {lister[v].length}
              </button>
            ))}
          </div>
          <ul className="liste">
            {liste.slice(0, vis).map((p) => (
              <Postkort key={postnoegle(p)} p={p} medlemmer={omtale.medlemmer} ministerium={bagAktstykke(p, r)} />
            ))}
            {!liste.length && (
              <li className="tom">
                {fane === 'spoergsmaal' && !r.soeg ? 'Navnet er for almindeligt til at søge på, fx ”departementet”.' : 'Intet fundet.'}
              </li>
            )}
          </ul>
          {liste.length > vis && (
            <button type="button" className="knap mt-3.5" onClick={() => setVis(vis + FLERE)}>
              Vis flere ({liste.length - vis})
            </button>
          )}
        </div>
        {spoergere.length > 0 && (
          <div>
            <h2>Hvem spørger</h2>
            <p className="under">Antal spørgsmål om institutionen</p>
            <Bjaelker
              liste={spoergere.map(([navn, n]) => ({
                id: navn,
                navn: <Medlemsnavn navn={navn} medlemmer={omtale.medlemmer} />,
                vaerdi: n,
                tekst: tal(n),
              }))}
            />
          </div>
        )}
      </div>
    </section>
  )
}

function Metode({ r, omtale }: { r: Institution; omtale: Omtale }) {
  const nu = sidste(r)
  const z = r.forslag
  const perioder = kontoperioder(r)
  return (
    <section className="band sektion">
      <div>
        <h2>Sådan er tallene fundet</h2>
        <div className="metode">
          <Afsnit navn="Kontonumre">
            {perioder.map((p, i) => (
              <span key={p.fra}>
                {i > 0 && ' '}
                {p.fra === p.til ? p.fra : `${p.fra}–${p.til}`}: {kontonumre(p.konti)}.
              </span>
            ))}{' '}
            {r.aar[0].aar > 2020 && 'Før det kan institutionen ikke følges. '}
            {nu.konti.map((k, i) => (
              <span key={k}>
                {i > 0 && ', '}
                <Link to={`/konto/${k}`}>Se {kontonr(k)} med underkonti</Link>
              </span>
            ))}
            .
          </Afsnit>
          <Afsnit navn="Vedtaget og endelig bevilling">
            Finanslovsfilen for et afsluttet år viser den endelige bevilling, altså finansloven plus årets ændringer. Det vedtagne beløb
            står i næste års finanslov. Forskellen er det, der blev ændret i årets løb.
          </Afsnit>
          <Afsnit navn="Kontrol">Finansloven gentager årets beløb to år senere. {kontroltekst(r)}</Afsnit>
          {r.andreKonti.length > 0 && (
            <Afsnit navn="Ikke regnet med">
              Andre konti i samme område i 2026: {og(r.andreKonti.slice(0, 5).map(([, navn, v]) => `${navn} (${tal(v, 1)} mio. kr.)`))}
              {r.andreKonti.length > 5 && ` og ${r.andreKonti.length - 5} til`}.{' '}
              <Link to={`/finanslov?aar=2026&p=${r.kode.slice(0, 2)}`}>Se hele paragraffen</Link>.
            </Afsnit>
          )}
          <Afsnit navn="Forslaget for 2027">
            Tallene er læst i Finansministeriets finanslovforslag fra oktober 2026.{' '}
            {z.type === 'ens' && 'Det gentager institutionens bevilling for 2026 på kronen, så der er ikke flyttet opgaver imellem.'}
            {z.type === 'flyttet' &&
              `Opgaver er flyttet, så forslaget regner 2026 om til ${tal(z.b2026, 1)} mio. kr. Finansloven for 2026 gav ${tal(nu.endelig, 1)}.`}
            {z.type === 'samlet' && `Det viser kun den samlede enhed, som får ${tal(z.f2027, 1)} mio. kr. mod ${tal(z.b2026, 1)} i 2026.`}
            {z.type === 'nedlagt' && 'Institutionen findes ikke i det.'}{' '}
            <Link to={`/sag/${FINANSLOV_2027.sag}`}>Loven blev vedtaget {datoLang(FINANSLOV_2027.vedtaget)}</Link>, men de vedtagne tal er ikke med her endnu.
          </Afsnit>
          <Afsnit navn="Ansatte">
            Grupper med under tre årsværk er udeladt i kilden. Siden har kildens tal fra {kvartalstekst(FOERSTE_KVARTAL)} til {kvartalstekst(NYESTE_KVARTAL)}.{' '}
            <Link to={`/loendata?i=${r.kode}`}>Se løn og årsværk for flere grupper</Link>.
          </Afsnit>
          <Afsnit navn="Folketinget">
            Der er søgt på navnet i titler og spørgsmål siden {datoLang(omtale.fra)}. At blive nævnt er ikke det samme som at være emnet.
            Aktstykkerne følger ministerierne i finansloven for 2026.
          </Afsnit>
        </div>
      </div>
    </section>
  )
}

function Afsnit({ navn, children }: { navn: string; children: ReactNode }) {
  return (
    <p>
      <b>{navn}.</b> {children}
    </p>
  )
}

function hentTal(r: Institution) {
  const hoved = [
    'År', 'Slags', 'Kontonummer', 'Vedtaget', 'Ændret i årets løb', 'Endelig bevilling', 'Forbrug', 'Udgifter i alt', 'Indtægter',
    'Forbrugte udgifter', 'Omregnet til nye opgaver', 'Opgaver flyttet bagefter',
  ]
  const raekker: Celle[][] = r.aar.map((a) => [
    a.aar, a.aar === 2026 ? 'Vedtaget finanslov' : 'Afsluttet år', a.konti.join(' og '), a.aar === 2026 ? a.endelig : a.vedtaget, a.aendret,
    a.aar === 2026 ? null : a.endelig, a.forbrug, a.udgifter, a.indtaegter, a.forbrugUdgifter,
    r.flyttet.includes(a.aar) ? a.omregnet : null, r.flyttet.includes(a.aar) ? 'ja' : '',
  ])
  const z = r.forslag
  if (z.type === 'ens' || z.type === 'flyttet') {
    const konti = z.konti.join(' og ')
    if (z.type === 'flyttet') raekker.push([2026, 'Omregnet i forslaget for 2027', konti, z.b2026, null, null, null, z.b2026Udgifter])
    raekker.push([2027, 'Forslag', konti, z.f2027, null, null, null, z.f2027Udgifter])
    for (const [aar, netto, udgifter] of z.overslag) raekker.push([aar, 'Budgetoverslag', konti, netto, null, null, null, udgifter])
  }
  const titel = [`${r.navn}, mio. kr. i løbende priser`]
  hentFil(tilCsv(titel, [hoved, ...raekker]), `${r.kode}-${institutionslink(r).split(/\/\d+-/)[1]}.csv`)
}
