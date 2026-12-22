import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/inter-tight/wght.css'
import './index.css'
import { institutionerFil } from './data/hooks'
import { ruter } from './ruter'

const klient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })
void klient.prefetchQuery(institutionerFil)

// Når siden er lagt op på ny, findes de gamle programfiler ikke længere. Så hentes hele siden igen,
// men kun én gang i minuttet, så den ikke kan komme til at køre i ring.
window.addEventListener('vite:preloadError', (e) => {
  const sidst = Number(sessionStorage.getItem('genindlaest') ?? 0)
  if (Date.now() - sidst < 60_000) return
  sessionStorage.setItem('genindlaest', String(Date.now()))
  e.preventDefault()
  location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={klient}>
      <RouterProvider router={ruter} />
    </QueryClientProvider>
  </StrictMode>,
)
