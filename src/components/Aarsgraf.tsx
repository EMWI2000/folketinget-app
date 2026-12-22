import { useId, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { AFRUNDING, NU } from '../lib/institution'
import type { Soejle } from '../lib/institution'
import { beloeb, fortegn, tal } from '../lib/format'
import { akse, aksedecimaler } from '../lib/graf'
import { useBredde } from './useBredde'

interface Linje {
  navn: string
  vaerdi: string
}

function overskrift(x: Soejle): string {
  return `${x.aar}${x.slags === 'overslag' ? ', budgetoverslag' : x.slags === 'forslag' ? ', forslag' : ''}, mio. kr.`
}

/** Tallene bag én søjle, som de vises i feltet ved siden af */
function linjer(x: Soejle): Linje[] {
  if (x.slags !== 'aar') return [{ navn: x.slags === 'forslag' ? 'Foreslået' : 'Forventet', vaerdi: tal(x.beloeb, 1) }]
  const ud: Linje[] = []
  if (x.vedtaget != null) ud.push({ navn: 'Vedtaget', vaerdi: tal(x.vedtaget, 1) })
  if (x.aar < NU) {
    if (x.aendret != null) ud.push({ navn: 'Ændret i årets løb', vaerdi: fortegn(x.aendret) })
    ud.push({ navn: 'Endelig bevilling', vaerdi: tal(x.beloeb, 1) })
  }
  if (x.forbrug != null) ud.push({ navn: 'Forbrug', vaerdi: tal(x.forbrug, 1) })
  if (x.flyttet && x.omregnet != null) {
    ud.push({ navn: x.aar === NU ? 'Omregnet i forslaget' : 'Omregnet to år senere', vaerdi: tal(x.omregnet, 1) })
  }
  return ud
}

/** En søjle fra a til b med runde hjørner i den yderste ende */
function soejlesti(x: number, bredde: number, ya: number, yb: number, rund: boolean): string {
  const hoejde = Math.abs(ya - yb)
  if (hoejde < 0.8) return ''
  const retning = yb < ya ? 1 : -1
  const r = rund ? Math.min(4, hoejde, bredde / 2) : 0
  const kant = yb + retning * r
  return `M${x} ${ya}V${kant}Q${x} ${yb} ${x + r} ${yb}H${x + bredde - r}Q${x + bredde} ${yb} ${x + bredde} ${kant}V${ya}Z`
}

export function Aarsgraf({ soejler, beskrivelse }: { soejler: Soejle[]; beskrivelse: string }) {
  const [ref, bredde] = useBredde<HTMLDivElement>()
  const [vist, setVist] = useState<number | null>(null)
  const [iFokus, setIFokus] = useState(0)

  return (
    <div className="graf" ref={ref}>
      {bredde > 0 && (
        <Tegning
          soejler={soejler}
          bredde={bredde}
          beskrivelse={beskrivelse}
          vist={vist}
          setVist={setVist}
          iFokus={Math.min(iFokus, soejler.length - 1)}
          setIFokus={setIFokus}
        />
      )}
    </div>
  )
}

interface TegningProps {
  soejler: Soejle[]
  bredde: number
  beskrivelse: string
  vist: number | null
  setVist: (nr: number | null) => void
  iFokus: number
  setIFokus: (nr: number) => void
}

function Tegning({ soejler, bredde, beskrivelse, vist, setVist, iFokus, setIFokus }: TegningProps) {
  const skravering = useId()
  const smal = bredde < 560
  const nogetFlyttet = soejler.some((x) => x.flyttet)
  const hoejde = (smal ? 250 : 330) + (nogetFlyttet ? 14 : 0)
  const top = 24
  const bund = nogetFlyttet ? 42 : 28
  const venstre = smal ? 46 : 56
  const plads = hoejde - top - bund

  const { min, max, trin, streger } = akse(
    soejler.flatMap((x) => [x.beloeb, x.vedtaget, x.forbrug]).filter((v): v is number => v != null),
  )
  const y = (v: number) => top + (plads * (max - v)) / (max - min)
  const mellemrum = (2 * (max - min)) / plads
  const felt = (bredde - venstre) / soejler.length
  const b = Math.min(48, felt * 0.62)
  const midte = (i: number) => venstre + felt * (i + 0.5)

  const flyt = (e: KeyboardEvent<SVGGElement>) => {
    const til = { ArrowLeft: iFokus - 1, ArrowRight: iFokus + 1, Home: 0, End: soejler.length - 1 }[e.key]
    if (til == null || til < 0 || til >= soejler.length) return
    e.preventDefault()
    e.currentTarget.querySelectorAll<SVGElement>('[data-felt]')[til].focus()
  }

  const har2026Sidst = soejler[soejler.length - 1].aar === NU
  const medTal = (x: Soejle, i: number) =>
    i === 0 || x.slags === 'forslag' || (x.aar === NU && (!smal || har2026Sidst)) || (i === soejler.length - 1 && !smal)

  return (
    <>
      <svg viewBox={`0 0 ${bredde} ${hoejde}`} style={{ height: hoejde }} role="group" aria-label={beskrivelse}>
        <defs>
          <pattern id={skravering} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect className="g-vedtaget" width="2.6" height="6" />
          </pattern>
        </defs>
        <g aria-hidden="true">
          {streger.map((t) => (
            <g key={t}>
              <line className={t === 0 ? 'g-nul' : 'g-linje'} x1={venstre} x2={bredde} y1={y(t)} y2={y(t)} />
              <text x={venstre - 8} y={y(t) + 4} textAnchor="end">
                {tal(t, aksedecimaler(trin))}
              </text>
            </g>
          ))}
          {soejler.map((x, i) => {
            const x0 = midte(i) - b / 2
            const sti = (fra: number, til: number, rund = true, ind = 0) => soejlesti(x0 + ind, b, y(fra), y(til), rund)
            const hoejst = Math.max(x.beloeb, x.vedtaget ?? x.beloeb, x.forbrug ?? x.beloeb, 0)
            return (
              <g key={x.aar}>
                {x.slags === 'overslag' && <path className="g-overslag" d={sti(0, x.beloeb, true, 0.75)} />}
                {x.slags === 'forslag' && (
                  <path className="g-forslag" fill={`url(#${skravering})`} d={sti(0, x.beloeb, true, 0.75)} />
                )}
                {x.slags === 'aar' && <Aarssoejle x={x} sti={sti} mellemrum={mellemrum} />}
                {x.forbrug != null && <circle className="g-forbrug" cx={midte(i)} cy={y(x.forbrug)} r="5.5" />}
                {medTal(x, i) && (
                  <text className="staerk" x={midte(i)} y={y(hoejst) - 11} textAnchor="middle">
                    {beloeb(x.beloeb)}
                  </text>
                )}
                <text x={midte(i)} y={hoejde - bund + 19} textAnchor="middle">
                  {smal ? `’${String(x.aar).slice(2)}` : x.aar}
                </text>
                {x.flyttet && (
                  <text x={midte(i)} y={hoejde - bund + 35} textAnchor="middle">
                    ↔
                  </text>
                )}
              </g>
            )
          })}
        </g>
        <g onKeyDown={flyt} onPointerLeave={() => setVist(null)}>
          {soejler.map((x, i) => (
            <rect
              key={x.aar}
              data-felt
              className="g-felt"
              x={venstre + felt * i}
              y={top - 14}
              width={felt}
              height={plads + 14}
              role="img"
              tabIndex={i === iFokus ? 0 : -1}
              aria-label={`${overskrift(x)}: ${linjer(x)
                .map((l) => `${l.navn} ${l.vaerdi}`)
                .join(', ')}`}
              onPointerEnter={() => setVist(i)}
              onPointerDown={() => setVist(i)}
              onFocus={() => {
                setIFokus(i)
                setVist(i)
              }}
              onBlur={() => setVist(null)}
            />
          ))}
        </g>
      </svg>
      {vist != null && soejler[vist] && (
        <Tip x={midte(vist)} afstand={b / 2 + 8} bredde={bredde} titel={overskrift(soejler[vist])}>
          {linjer(soejler[vist]).map((l) => (
            <div key={l.navn}>
              {l.navn} <span>{l.vaerdi}</span>
            </div>
          ))}
        </Tip>
      )}
      <Forklaring soejler={soejler} mellemrum={mellemrum} skravering={skravering} />
    </>
  )
}

/** Hvordan søjlen tegnes. En ændring vises kun, når den er til at se og ikke bare er afrunding. */
function soejleform({ beloeb: endelig, vedtaget, aendret }: Soejle, mellemrum: number): 'ens' | 'haevet' | 'saenket' | 'ukendt' {
  if (aendret == null || vedtaget == null) return 'ukendt'
  const mindst = Math.max(mellemrum, AFRUNDING)
  if (aendret > mindst && vedtaget >= 0) return 'haevet'
  return aendret < -mindst && endelig >= 0 ? 'saenket' : 'ens'
}

interface AarssoejleProps {
  x: Soejle
  sti: (fra: number, til: number, rund?: boolean, ind?: number) => string
  mellemrum: number
}

/** Vedtaget bevilling med årets ændring oven på eller skåret af */
function Aarssoejle({ x, sti, mellemrum }: AarssoejleProps) {
  const endelig = x.beloeb
  const vedtaget = x.vedtaget ?? 0
  const form = soejleform(x, mellemrum)
  if (form === 'ukendt') return <path className="g-ukendt" d={sti(0, endelig)} />
  if (form === 'haevet') {
    return (
      <>
        <path className="g-vedtaget" d={sti(0, vedtaget, false)} />
        <path className="g-haevet" d={sti(vedtaget + mellemrum, Math.max(endelig, vedtaget + mellemrum * 1.6))} />
      </>
    )
  }
  if (form === 'saenket') {
    return (
      <>
        <path className="g-vedtaget" d={sti(0, endelig, false)} />
        <path className="g-saenket" d={sti(endelig + mellemrum, vedtaget, true, 0.75)} />
      </>
    )
  }
  return <path className="g-vedtaget" d={sti(0, endelig)} />
}

const TIPBREDDE = 236

interface TipProps {
  x: number
  afstand: number
  bredde: number
  titel: string
  children: ReactNode
}

/** Feltet med tal ved siden af det punkt, man peger på. Skærmlæsere får tallene fra selve diagrammet. */
export function Tip({ x, afstand, bredde, titel, children }: TipProps) {
  const oensket = x < bredde / 2 ? x + afstand : x - afstand - TIPBREDDE
  return (
    <div className="tip" style={{ left: Math.max(0, Math.min(bredde - TIPBREDDE, oensket)) }} aria-hidden="true">
      <b>{titel}</b>
      {children}
    </div>
  )
}

function Forklaring({ soejler, mellemrum, skravering }: { soejler: Soejle[]; mellemrum: number; skravering: string }) {
  const har = (f: (x: Soejle) => boolean) => soejler.some(f)
  const firkant = (klasse: string, fill?: string) => <rect className={klasse} fill={fill} x="1" y="1" width="12" height="12" rx="3" />
  const punkter: [string, ReactNode][] = []
  if (har((x) => x.vedtaget != null)) punkter.push(['Vedtaget finanslov', firkant('g-vedtaget')])
  if (har((x) => soejleform(x, mellemrum) === 'haevet')) punkter.push(['Hævet i årets løb', firkant('g-haevet')])
  if (har((x) => soejleform(x, mellemrum) === 'saenket')) punkter.push(['Sænket i årets løb', firkant('g-saenket')])
  if (har((x) => x.slags === 'aar' && x.aendret == null)) punkter.push(['Endelig bevilling, kan ikke deles op', firkant('g-ukendt')])
  if (har((x) => x.forbrug != null)) punkter.push(['Forbrug', <circle className="g-forbrug" cx="7" cy="7" r="6" />])
  if (har((x) => x.slags === 'forslag')) punkter.push(['Forslag for 2027', firkant('g-forslag', `url(#${skravering})`)])
  if (har((x) => x.slags === 'overslag')) punkter.push(['Budgetoverslag', firkant('g-overslag')])
  return (
    <ul className="forklaring">
      {punkter.map(([navn, tegn]) => (
        <li key={navn}>
          <svg viewBox="0 0 14 14" aria-hidden="true">
            {tegn}
          </svg>
          {navn}
        </li>
      ))}
      {har((x) => x.flyttet) && (
        <li>
          <span aria-hidden="true">↔</span>Opgaver flyttet bagefter
        </li>
      )}
    </ul>
  )
}
