import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { akse } from '../lib/graf'
import { Tip } from './Aarsgraf'
import { useBredde } from './useBredde'

export interface Linjepunkt {
  x: number
  y: number
  /** Stykket hen til punktet er stiplet, fordi tallene ikke kan sammenlignes direkte */
  stiplet?: boolean
}

export interface Linjeserie {
  id: string
  navn: string
  /** En af farverne --serie-1 til --serie-8 */
  farve: string
  punkter: Linjepunkt[]
}

export interface Position {
  x: number
  /** Teksten under aksen. Tom, når der ikke er plads til alle. */
  navn: string
  /** Overskriften i feltet med tal */
  titel: string
}

interface Props {
  serier: Linjeserie[]
  positioner: Position[]
  vis: (v: number) => string
  visAkse: (v: number, trin: number) => string
  beskrivelse: string
  /** Stykker af aksen uden tal */
  huller?: { fra: number; til: number; navn: string }[]
  fraNul?: boolean
}

/** Udviklingen for op til otte serier med samme enhed */
export function Linjegraf(props: Props) {
  const [ref, bredde] = useBredde<HTMLDivElement>()
  return (
    <div className="graf" ref={ref}>
      {bredde > 0 && <Tegning {...props} bredde={bredde} />}
      {props.serier.length > 1 && (
        <ul className="forklaring">
          {props.serier.map((s) => (
            <li key={s.id}>
              <Maerke farve={s.farve} />
              {s.navn}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Den farvede prik, der følger en serie i diagram, tabel og forklaring */
export function Maerke({ farve }: { farve: string }) {
  return <i className="maerke" style={{ background: farve }} aria-hidden="true" />
}

function Tegning({ serier, positioner, vis, visAkse, beskrivelse, huller = [], fraNul = false, bredde }: Props & { bredde: number }) {
  const [vist, setVist] = useState<number | null>(null)
  const [iFokus, setIFokus] = useState(0)
  const smal = bredde < 560
  const hoejde = smal ? 270 : 340
  const top = 16
  const bund = 28
  const venstre = smal ? 46 : 60
  const hoejre = 16
  const plads = hoejde - top - bund

  const { min, max, trin, streger } = akse(
    serier.flatMap((s) => s.punkter.map((p) => p.y)),
    { fraNul },
  )
  const foerste = positioner[0].x
  const spaend = positioner[positioner.length - 1].x - foerste || 1
  const x = (v: number) => venstre + 12 + ((v - foerste) / spaend) * (bredde - venstre - hoejre - 12)
  const y = (v: number) => top + (plads * (max - v)) / (max - min)

  // Kun positioner med tal kan vælges
  const valgbare = positioner.filter((p) => serier.some((s) => s.punkter.some((q) => q.x === p.x)))
  const fokus = Math.min(iFokus, valgbare.length - 1)
  const flyt = (e: KeyboardEvent<SVGGElement>) => {
    const til = { ArrowLeft: fokus - 1, ArrowRight: fokus + 1, Home: 0, End: valgbare.length - 1 }[e.key]
    if (til == null || til < 0 || til >= valgbare.length) return
    e.preventDefault()
    e.currentTarget.querySelectorAll<SVGElement>('[data-felt]')[til].focus()
  }
  const tallene = (p: Position) =>
    serier.flatMap((s) => {
      const punkt = s.punkter.find((q) => q.x === p.x)
      return punkt ? [{ s, punkt }] : []
    })
  const vises = vist == null ? null : valgbare[vist]
  const kanter = valgbare.map((p) => x(p.x))
  const graense = (i: number) => (i < 0 ? venstre : i >= kanter.length - 1 ? bredde : (kanter[i] + kanter[i + 1]) / 2)

  return (
    <>
      <svg viewBox={`0 0 ${bredde} ${hoejde}`} style={{ height: hoejde }} role="group" aria-label={beskrivelse}>
        <g aria-hidden="true">
          {huller.map((h) => (
            <g key={h.fra}>
              <rect className="g-hul" x={x(h.fra)} y={top} width={x(h.til) - x(h.fra)} height={plads} />
              <text x={(x(h.fra) + x(h.til)) / 2} y={top + 16} textAnchor="middle">
                {h.navn}
              </text>
            </g>
          ))}
          {streger.map((t) => (
            <g key={t}>
              <line className={t === 0 ? 'g-nul' : 'g-linje'} x1={venstre} x2={bredde} y1={y(t)} y2={y(t)} />
              <text x={venstre - 8} y={y(t) + 4} textAnchor="end">
                {visAkse(t, trin)}
              </text>
            </g>
          ))}
          {positioner.map(
            (p) =>
              p.navn && (
                <text key={p.x} x={x(p.x)} y={hoejde - bund + 20} textAnchor="middle">
                  {p.navn}
                </text>
              ),
          )}
          {vises && <line className="g-sigte" x1={x(vises.x)} x2={x(vises.x)} y1={top} y2={top + plads} />}
          {serier.map((s) => (
            <g key={s.id} style={{ color: s.farve }}>
              {s.punkter.slice(1).map((p, i) => (
                <line
                  key={p.x}
                  className="g-serie"
                  strokeDasharray={p.stiplet ? '2 6' : undefined}
                  x1={x(s.punkter[i].x)}
                  y1={y(s.punkter[i].y)}
                  x2={x(p.x)}
                  y2={y(p.y)}
                />
              ))}
              {s.punkter.map((p) => (
                <circle key={p.x} className="g-punkt" cx={x(p.x)} cy={y(p.y)} r={vises?.x === p.x ? 6 : 4.5} />
              ))}
            </g>
          ))}
        </g>
        <g onKeyDown={flyt} onPointerLeave={() => setVist(null)}>
          {valgbare.map((p, i) => (
            <rect
              key={p.x}
              data-felt
              className="g-felt g-felt-linje"
              x={graense(i - 1)}
              y={top}
              width={Math.max(1, graense(i) - graense(i - 1))}
              height={plads}
              role="img"
              tabIndex={i === fokus ? 0 : -1}
              aria-label={`${p.titel}: ${tallene(p)
                .map(({ s, punkt }) => `${s.navn} ${vis(punkt.y)}`)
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
      {vises && (
        <Tip x={x(vises.x)} afstand={14} bredde={bredde} titel={vises.titel}>
          {tallene(vises)
            .sort((a, b) => b.punkt.y - a.punkt.y)
            .map(({ s, punkt }) => (
              <div key={s.id}>
                <em>
                  <Maerke farve={s.farve} />
                  {s.navn}
                </em>
                <span>{vis(punkt.y)}</span>
              </div>
            ))}
        </Tip>
      )}
    </>
  )
}
