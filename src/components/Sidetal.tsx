import { tal } from '../lib/format'

interface Props {
  side: number
  sider: number
  gaaTil: (side: number) => void
}

export function Sidetal({ side, sider, gaaTil }: Props) {
  if (sider < 2) return null
  return (
    <nav className="mt-5 flex items-center gap-3" aria-label="Sider med resultater">
      <button type="button" className="knap" disabled={side <= 1} onClick={() => gaaTil(side - 1)}>
        Forrige
      </button>
      <span className="meta">
        Side {tal(side)} af {tal(sider)}
      </span>
      <button type="button" className="knap" disabled={side >= sider} onClick={() => gaaTil(side + 1)}>
        Næste
      </button>
    </nav>
  )
}
