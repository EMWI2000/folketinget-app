import { useEffect, useRef } from 'react'

interface Props {
  navn: string
  start: string
  /** Kaldes, når der ikke er skrevet i et øjeblik, eller når der trykkes på Enter */
  vedSoegning: (tekst: string) => void
  hjaelp?: string
}

const PAUSE = 450

/** Søgefelt til opslag, der koster et kald til Folketinget. Venter med at søge, til der er en pause i tastningen. */
export function Soegefelt({ navn, start, vedSoegning, hjaelp }: Props) {
  const ur = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(ur.current), [])
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault()
        clearTimeout(ur.current)
        vedSoegning(String(new FormData(e.currentTarget).get('q') ?? ''))
      }}
    >
      <label>
        {navn}
        <input
          name="q"
          type="search"
          autoComplete="off"
          defaultValue={start}
          placeholder={hjaelp}
          onChange={(e) => {
            const tekst = e.target.value
            clearTimeout(ur.current)
            ur.current = setTimeout(() => vedSoegning(tekst), PAUSE)
          }}
        />
      </label>
    </form>
  )
}
