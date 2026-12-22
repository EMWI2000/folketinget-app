import type { ReactNode } from 'react'
import { useEffect } from 'react'

/** Navnet i browserens fane */
export function Fanetitel({ children }: { children: string }) {
  useEffect(() => {
    document.title = children === 'Statens institutioner' ? children : `${children} · Statens institutioner`
  }, [children])
  return null
}

interface Props {
  titel: string
  /** Navnet i browserens fane, når det ikke er titlen */
  fane?: string
  /** Kort linje over titlen, fx ministeriet */
  sti?: ReactNode
  /** Hovedbudskabet under titlen */
  fund?: ReactNode
  note?: ReactNode
  /** Lange titler, fx på lovforslag, sættes mindre */
  lang?: boolean
  /** Ved siden af titlen, fx et valgfelt */
  valg?: ReactNode
  children?: ReactNode
}

/** Det mørkerøde felt øverst på hver side */
export function Hoved({ titel, fane = titel, sti, fund, note, lang, valg, children }: Props) {
  return (
    <section className="felt band hoved">
      <Fanetitel>{fane}</Fanetitel>
      <div>
        <div className="linje">
          <div>
            {sti && <p className="sti">{sti}</p>}
            <h1 className={lang ? 'lang' : undefined}>{titel}</h1>
          </div>
          {valg}
        </div>
        {fund && <p className="fund">{fund}</p>}
        {note && <p className="note">{note}</p>}
        {children}
      </div>
    </section>
  )
}

export interface Noegletal {
  navn: string
  tal: string
  under: ReactNode
}

export function NoegletalRaekke({ liste }: { liste: Noegletal[] }) {
  return (
    <dl className="noegletal">
      {liste.map((x) => (
        <div key={x.navn}>
          <dt>{x.navn}</dt>
          <dd>
            {x.tal}
            <small>{x.under}</small>
          </dd>
        </div>
      ))}
    </dl>
  )
}
