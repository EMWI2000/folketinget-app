import type { ReactNode } from 'react'

/** Vises, mens en side henter sine tal */
export function Henter() {
  return (
    <section className="felt band hoved">
      <div>
        <p className="fund forsinket" role="status">
          Henter tal …
        </p>
      </div>
    </section>
  )
}

export function HenterListe({ children = 'Henter fra Folketinget …' }: { children?: ReactNode }) {
  return (
    <p className="tom" role="status">
      {children}
    </p>
  )
}

/** Når Folketingets data ikke svarer. Resten af siden virker stadig. */
export function Hentefejl({ proevIgen, children }: { proevIgen: () => void; children?: ReactNode }) {
  return (
    <div className="besked" role="alert">
      <p>{children ?? 'Folketingets data svarer ikke lige nu.'}</p>
      <p className="mt-2.5">
        <button type="button" className="knap" onClick={proevIgen}>
          Prøv igen
        </button>
      </p>
    </div>
  )
}
