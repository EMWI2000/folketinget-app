import type { ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Hoved, NoegletalRaekke } from '../components/Hoved'
import { useFilter } from '../components/useFilter'
import { useFinanslov, useInstitutioner } from '../data/hooks'
import type { Finanslov, Institution } from '../data/typer'
import { hentFil, tilCsv } from '../lib/csv'
import { csvBeloeb, erIndtaegtsparagraf, kolonner, kontiIAar, laegSammen, lovnavn, omraader } from '../lib/finanslov'
import type { Beloebspar, Kontopost } from '../lib/finanslov'
import { antal, datoLang, kontonr, kr, saetninger, tal } from '../lib/format'
import { FINANSLOV_2027, NAESTE, NU, institutionslink } from '../lib/institution'

const HOEJST_FUND = 100

export default function FinanslovSide() {
  const f = useFinanslov()
  const institutioner = useInstitutioner()
  const [soegning, setSoegning] = useSearchParams()
  const { vaelg } = useFilter(setSoegning)
  const oensket = Number(soegning.get('aar'))
  const aar = f.aar.includes(oensket) ? oensket : NAESTE
  const p = f.paragraffer[aar][soegning.get('p') ?? ''] ? soegning.get('p')! : ''
  const q = soegning.get('q') ?? ''

  const alle = kontiIAar(f, aar)
  const iParagraf = p ? alle.filter((k) => k.kode.startsWith(p)) : alle
  const ord = q.trim().toLowerCase()
  const cifre = ord.replace(/[§.\s\u00a0]/g, '')
  const fundne = ord
    ? iParagraf.filter((k) => k.navn.toLowerCase().includes(ord) || (/^\d{2,}$/.test(cifre) && k.kode.startsWith(cifre)))
    : iParagraf

  return (
    <>
      <Hoved
        titel={p ? f.paragraffer[aar][p] : lovnavn(aar)}
        fane={p ? `${f.paragraffer[aar][p]} i finansloven` : 'Finansloven'}
        sti={
          p && (
            <>
              <Link to={`/finanslov?aar=${aar}`}>{lovnavn(aar)}</Link> · §{'\u00a0'}
              {Number(p)}
            </>
          )
        }
        fund={p ? undefined : saetninger(hovedbudskab(f, aar))}
        note={note(aar)}
        valg={
          <label className="skift">
            År
            <select value={aar} onChange={(e) => vaelg('aar', e.target.value === String(NAESTE) ? '' : e.target.value)}>
              {[...f.aar].reverse().map((y) => (
                <option key={y} value={y}>
                  {y}
                  {y === NAESTE ? ', forslag' : y === NU ? ', vedtaget' : ', endelig'}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <NoegletalRaekke liste={p ? noegletal(aar, laegSammen(iParagraf), iParagraf.length) : hovedtal(f, aar)} />
      </Hoved>
      <section className="band sektion">
        <div>
          <div className="linje">
            <label className="skift">
              {p ? 'Søg efter konto i ministeriet' : 'Søg efter konto'}
              <input
                type="search"
                autoComplete="off"
                placeholder="Navn eller nummer, fx 11.23"
                value={q}
                onChange={(e) => vaelg('q', e.target.value)}
              />
            </label>
            <button type="button" className="knap" disabled={!fundne.length} onClick={() => hentTabel(f, fundne, aar, institutioner, p)}>
              Hent {fundne.length === alle.length ? 'alle konti' : antal(fundne.length, 'konto', 'konti')} som CSV
            </button>
          </div>
          {ord ? (
            <Soegeresultat f={f} konti={fundne} aar={aar} institutioner={institutioner} />
          ) : p ? (
            <Paragraf f={f} konti={iParagraf} aar={aar} institutioner={institutioner} />
          ) : (
            <Oversigt f={f} aar={aar} />
          )}
        </div>
      </section>
    </>
  )
}

function sum(f: Finanslov, aar: number, med: (pp: string) => boolean): Beloebspar {
  return laegSammen(
    Object.entries(f.summer[aar])
      .filter(([pp]) => med(pp))
      .map(([, [a, b]]) => ({ a, b })),
  )
}

/** Det beløb, der gælder for året: forslaget for 2027, ellers bevillingen */
function gaeldende(x: Beloebspar, aar: number): number {
  return (aar === NAESTE ? x.b : x.a) ?? 0
}

function hovedbudskab(f: Finanslov, aar: number): string {
  if (aar === NAESTE) {
    const { udgifter, indtaegter, overskud } = f.hovedtal
    return `Regeringen foreslår udgifter for ${kr(udgifter)} og venter indtægter på ${kr(indtaegter)}. Det giver et overskud på ${kr(overskud)}.`
  }
  const udgifter = gaeldende(sum(f, aar, (pp) => !erIndtaegtsparagraf(pp)), aar)
  const skatter = -gaeldende(sum(f, aar, (pp) => pp === '38'), aar)
  return aar === NU
    ? `Ministerierne og Folketinget får ${kr(udgifter)}, når deres egne indtægter er trukket fra. Skatter og afgifter ventes at give ${kr(skatter)}.`
    : `Ministerierne og Folketinget endte med ${kr(udgifter)}, når deres egne indtægter er trukket fra. Skatter og afgifter var sat til ${kr(skatter)}.`
}

function note(aar: number): ReactNode {
  if (aar === NAESTE) {
    return (
      <>
        Tallene er forslaget fra oktober 2026. Finansloven blev vedtaget {datoLang(FINANSLOV_2027.vedtaget)} med ændringer, som endnu ikke er med
        her. <Link to={`/sag/${FINANSLOV_2027.sag}`}>Se {FINANSLOV_2027.nr} i Folketinget</Link>.
      </>
    )
  }
  if (aar === NU) return 'Den vedtagne finanslov. Ændringer i årets løb er ikke med, før året er slut.'
  return 'Bevillingen er den endelige, altså finansloven plus de ændringer, Folketinget har vedtaget i årets løb.'
}

function mia(x: number): string {
  return `${tal(x / 1000, 1)} mia. kr.`
}

function hovedtal(f: Finanslov, aar: number) {
  const beloeb = (med: (pp: string) => boolean) => gaeldende(sum(f, aar, med), aar)
  const stoerst = Object.keys(f.summer[aar])
    .filter((pp) => !erIndtaegtsparagraf(pp))
    .sort((a, b) => beloeb((pp) => pp === b) - beloeb((pp) => pp === a))[0]
  const renter = beloeb((pp) => pp === '37')
  return [
    { navn: 'Ministerier og Folketing', tal: mia(beloeb((pp) => !erIndtaegtsparagraf(pp))), under: 'udgifter efter egne indtægter' },
    { navn: 'Skatter og afgifter', tal: mia(-beloeb((pp) => pp === '38')), under: 'statens største indtægt' },
    { navn: 'Renter', tal: mia(Math.abs(renter)), under: renter < 0 ? 'indtægt efter renteudgifter' : 'udgift efter renteindtægter' },
    { navn: 'Største område', tal: mia(beloeb((pp) => pp === stoerst)), under: f.paragraffer[aar][stoerst] },
  ]
}

function noegletal(aar: number, x: Beloebspar, konti: number) {
  const kol = kolonner(aar)
  return [
    ...kol.map((k) => {
      const [stort, lille] = k.vis(x)
      return { navn: [k.navn, k.under].filter(Boolean).join(', '), tal: stort, under: lille ? `mio. kr., ${lille}` : 'mio. kr.' }
    }),
    { navn: 'Konti', tal: tal(konti), under: 'på finansloven' },
  ]
}

function Oversigt({ f, aar }: { f: Finanslov; aar: number }) {
  const raekker = Object.entries(f.summer[aar]).map(([pp, [a, b]]) => ({ pp, navn: f.paragraffer[aar][pp], a, b }))
  const udgifter = raekker.filter((x) => !erIndtaegtsparagraf(x.pp)).sort((x, y) => gaeldende(y, aar) - gaeldende(x, aar))
  const indtaegter = raekker.filter((x) => erIndtaegtsparagraf(x.pp))
  const stoerst = Math.max(...udgifter.map((x) => gaeldende(x, aar)))
  const vis = (x: (typeof raekker)[number]) => (
    <Linje
      key={x.pp}
      navn={<Link to={`/finanslov?aar=${aar}&p=${x.pp}`}>{x.navn}</Link>}
      under={`§\u00a0${Number(x.pp)}`}
      x={x}
      aar={aar}
      bjaelke={erIndtaegtsparagraf(x.pp) ? undefined : gaeldende(x, aar) / stoerst}
    />
  )
  return (
    <>
      <h2 className="mt-8">Hvad pengene går til</h2>
      <Tabel aar={aar} foerste="Ministerium eller område">
        {udgifter.map(vis)}
      </Tabel>
      <h2 className="mt-11">Skatter, renter og statens gæld</h2>
      <Tabel aar={aar} foerste="Område">
        {indtaegter.map(vis)}
      </Tabel>
      <p className="under lille">
        Mio. kr. i løbende priser. Beløbene er efter hvert områdes egne indtægter, og minus betyder, at staten får penge ind.
        {aar === NAESTE && ' Ministerierne blev lagt om i juni 2026. Beløbene for 2026 er regnet om til de nye ministerier.'}
      </p>
    </>
  )
}

interface KontiProps {
  f: Finanslov
  konti: Kontopost[]
  aar: number
  institutioner: Institution[]
}

function Paragraf({ f, konti, aar, institutioner }: KontiProps) {
  return (
    <>
      {omraader(f, konti, aar).map((o) => {
        const ialt = laegSammen(o.konti)
        return (
          <div key={o.kode} className="mt-9">
            <h2>
              {o.navn || `§\u00a0${Number(o.kode.slice(0, 2))}.${o.kode.slice(2)}`}
            </h2>
            <Tabel aar={aar} foerste={`§\u00a0${Number(o.kode.slice(0, 2))}.${o.kode.slice(2)}`}>
              {o.konti.map((k) => (
                <Kontorad key={k.id} k={k} aar={aar} institutioner={institutioner} />
              ))}
              {o.konti.length > 1 && <Linje navn={<b>I alt</b>} x={ialt} aar={aar} fed />}
            </Tabel>
          </div>
        )
      })}
      <p className="under lille">Mio. kr. i løbende priser. Minus betyder, at staten får penge ind.</p>
    </>
  )
}

function Soegeresultat({ f, konti, aar, institutioner }: KontiProps) {
  return (
    <>
      <p className="mt-5" role="status">
        {antal(konti.length, 'konto', 'konti')}
        {konti.length > HOEJST_FUND && `. Her er de første ${HOEJST_FUND}, og CSV-filen har dem alle.`}
      </p>
      {konti.length > 0 && (
        <Tabel aar={aar} foerste="Konto">
          {konti.slice(0, HOEJST_FUND).map((k) => (
            <Kontorad key={k.id} k={k} aar={aar} institutioner={institutioner} ministerium={f.paragraffer[aar][k.kode.slice(0, 2)]} />
          ))}
        </Tabel>
      )}
    </>
  )
}

interface KontoradProps {
  k: Kontopost
  aar: number
  institutioner: Institution[]
  ministerium?: string
}

function Kontorad({ k, aar, institutioner, ministerium }: KontoradProps) {
  const r = k.institution && institutioner.find((x) => x.kode === k.institution)
  return (
    <Linje
      navn={<Link to={`/konto/${k.id}`}>{k.navn}</Link>}
      under={
        <>
          {[kontonr(k.kode), ministerium].filter(Boolean).join(' · ')}
          {r && (
            <>
              {' · '}
              <Link to={institutionslink(r)}>{r.navn}</Link>
            </>
          )}
        </>
      }
      x={k}
      aar={aar}
    />
  )
}

function Tabel({ aar, foerste, children }: { aar: number; foerste: string; children: ReactNode }) {
  return (
    <table className="penge">
      <thead>
        <tr>
          <th scope="col">{foerste}</th>
          {kolonner(aar).map((k) => (
            <th scope="col" key={k.navn}>
              {k.navn}
              {k.under && <small>{k.under}</small>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

interface LinjeProps {
  navn: ReactNode
  under?: ReactNode
  x: Beloebspar
  aar: number
  /** Andel af den største, 0–1 */
  bjaelke?: number
  fed?: boolean
}

function Linje({ navn, under, x, aar, bjaelke, fed }: LinjeProps) {
  return (
    <tr>
      <td>
        {navn}
        {under && <small>{under}</small>}
        {bjaelke != null && <i className="bjaelke" style={{ width: `${Math.max(0, bjaelke * 100)}%` }} />}
      </td>
      {kolonner(aar).map((k) => {
        const [stort, lille] = k.vis(x)
        return (
          <td key={k.navn}>
            {fed ? <b>{stort}</b> : stort}
            {lille && <small>{lille}</small>}
          </td>
        )
      })}
    </tr>
  )
}

function hentTabel(f: Finanslov, konti: Kontopost[], aar: number, institutioner: Institution[], p: string) {
  const navne = new Map(institutioner.map((r) => [r.kode, r.navn]))
  const [a, b] = csvBeloeb(aar)
  const hoved = ['Paragraf', 'Ministerium', 'Område', 'Kontonummer', 'Konto', 'Institution', a, ...(b ? [b] : [])]
  const raekker = konti.map((k) => [
    Number(k.kode.slice(0, 2)), f.paragraffer[aar][k.kode.slice(0, 2)], f.omraader[aar][k.kode.slice(0, 4)], kontonr(k.kode).replace(/^§\s/, ''),
    k.navn, k.institution && navne.get(k.institution), k.a, ...(b ? [k.b] : []),
  ])
  hentFil(tilCsv(hoved, raekker), `finanslov-${aar}${aar === NAESTE ? '-forslag' : ''}${p ? `-paragraf-${Number(p)}` : ''}.csv`)
}
