import type { Periode } from '../lib/folketinget'

interface Props {
  perioder: Periode[] | undefined
  valgt: number | null
  vaelg: (id: string) => void
  /** Giver også mulighed for at søge i alle samlinger på én gang */
  medAlle?: boolean
}

export function Samlingsvalg({ perioder, valgt, vaelg, medAlle }: Props) {
  return (
    <label>
      Samling
      <select value={valgt ?? 'alle'} onChange={(e) => vaelg(e.target.value)} disabled={!perioder}>
        {medAlle && <option value="alle">Alle samlinger</option>}
        {perioder?.map((p) => (
          <option key={p.id} value={p.id}>
            {p.titel}
          </option>
        ))}
      </select>
    </label>
  )
}
