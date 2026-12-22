import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation } from 'react-router-dom'
import { Henter } from './Tilstand'
import { Temaknap } from './Tema'
import { Undermenu } from './Undermenu'

const MENU: [string, string][] = [
  ['/', 'Institutioner'],
  ['/sammenlign', 'Sammenlign'],
  ['/folketinget', 'Folketinget'],
  ['/finanslov', 'Finansloven'],
  ['/loendata', 'Løn'],
  ['/vejledning', 'Om tallene'],
]

/** Hvilket menupunkt en underside hører til */
function hovedpunkt(sti: string): string {
  if (sti === '/' || sti.startsWith('/institution')) return '/'
  if (sti.startsWith('/sag/')) return '/folketinget'
  if (sti.startsWith('/konto/')) return '/finanslov'
  return `/${sti.split('/')[1]}`
}

export function Layout() {
  const { pathname } = useLocation()
  const [aaben, setAaben] = useState(false)
  const indhold = useRef<HTMLElement>(null)
  const vistSti = useRef(pathname)

  // Skærmlæsere og tastaturbrugere skal begynde forfra på den nye side
  useEffect(() => {
    if (vistSti.current === pathname) return
    vistSti.current = pathname
    indhold.current?.focus({ preventScroll: true })
  }, [pathname])

  const aktiv = hovedpunkt(pathname)
  return (
    <>
      <a className="spring" href="#indhold">
        Spring til indhold
      </a>
      <header className="felt band top">
        <div>
          <Link className="hjem" to="/">
            Statens institutioner
          </Link>
          <button
            type="button"
            className="menuknap"
            aria-expanded={aaben}
            aria-controls="hovedmenu"
            onClick={() => setAaben(!aaben)}
          >
            {aaben ? 'Luk' : 'Menu'}
          </button>
          <nav
            id="hovedmenu"
            aria-label="Hovedmenu"
            className={aaben ? 'hovedmenu aaben' : 'hovedmenu'}
            onClick={() => setAaben(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setAaben(false)
            }}
          >
            {MENU.map(([til, navn]) => (
              <NavLink key={til} to={til} end className={() => (til === aktiv ? 'aktiv' : undefined)}>
                {navn}
              </NavLink>
            ))}
          </nav>
          <Temaknap />
        </div>
      </header>
      {aktiv === '/folketinget' && <Undermenu />}
      <main id="indhold" ref={indhold} tabIndex={-1}>
        <Suspense key={pathname} fallback={<Henter />}>
          <Outlet />
        </Suspense>
      </main>
      <Bund />
      <ScrollRestoration />
    </>
  )
}

function Bund() {
  return (
    <footer className="fod band">
      <div>
        <p>Siden er uofficiel og ikke lavet af Folketinget, Finansministeriet eller institutionerne.</p>
        <p>
          Kilder: Finanslovsdatabasen 2021–2026, Finansministeriets finanslovforslag for 2027 fra oktober 2026, statsregnskabet
          2020–2025, Lønoverblik og{' '}
          <a href="https://oda.ft.dk" target="_blank" rel="noopener">
            Folketingets åbne data
          </a>
          . Beløb er i løbende priser. <Link to="/vejledning">Læs, hvordan tallene er fundet</Link>.
        </p>
      </div>
    </footer>
  )
}
