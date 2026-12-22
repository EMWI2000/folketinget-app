import { NavLink } from 'react-router-dom'

const PUNKTER: [string, string][] = [
  ['/folketinget', 'Overblik'],
  ['/folketinget/sager', 'Sager'],
  ['/folketinget/medlemmer', 'Medlemmer'],
  ['/folketinget/aktstykker', 'Aktstykker'],
  ['/folketinget/statistik', 'Statistik'],
]

/** Siderne om Folketinget, vist lige under hovedmenuen */
export function Undermenu() {
  return (
    <div className="felt band undertop">
      <nav className="undermenu" aria-label="Sider om Folketinget">
        {PUNKTER.map(([til, navn]) => (
          <NavLink key={til} to={til} end>
            {navn}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
