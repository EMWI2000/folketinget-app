import { useState } from 'react'

type Tema = 'light' | 'dark'

function gem(tema: Tema) {
  document.documentElement.dataset.theme = tema
  try {
    localStorage.setItem('tema', tema)
  } catch {
    // Uden lager gælder valget kun, til siden lukkes
  }
}

export function Temaknap() {
  const [tema, setTema] = useState<Tema>(() => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'))
  const andet: Tema = tema === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      aria-label={andet === 'dark' ? 'Skift til mørk visning' : 'Skift til lys visning'}
      onClick={() => {
        gem(andet)
        setTema(andet)
      }}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {andet === 'dark' ? (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4.5" />
            <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
          </>
        )}
      </svg>
    </button>
  )
}
