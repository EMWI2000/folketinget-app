import type { ComponentType } from 'react'
import { Navigate, createBrowserRouter } from 'react-router-dom'
import { Flyttet } from './components/Flyttet'
import { Layout } from './components/Layout'
import { Henter } from './components/Tilstand'
import Fejl from './pages/Fejl'
import Findesikke from './pages/Findesikke'
import Institutioner from './pages/Institutioner'

/** Sider, der hentes, første gang nogen går ind på dem */
function side(hent: () => Promise<{ default: ComponentType }>) {
  return { lazy: async () => ({ Component: (await hent()).default }) }
}

export const ruter = createBrowserRouter([
  {
    element: <Layout />,
    errorElement: <Fejl />,
    hydrateFallbackElement: <Henter />,
    children: [
      { index: true, element: <Institutioner /> },
      { path: 'institution/:adresse', ...side(() => import('./pages/Institution')) },
      { path: 'sammenlign', ...side(() => import('./pages/Sammenlign')) },
      { path: 'folketinget', ...side(() => import('./pages/folketinget/Overblik')) },
      { path: 'folketinget/sager', ...side(() => import('./pages/folketinget/Sager')) },
      { path: 'folketinget/medlemmer', ...side(() => import('./pages/folketinget/Medlemmer')) },
      { path: 'folketinget/medlem/:id', ...side(() => import('./pages/folketinget/Medlem')) },
      { path: 'folketinget/aktstykker', ...side(() => import('./pages/folketinget/Aktstykker')) },
      { path: 'folketinget/statistik', ...side(() => import('./pages/folketinget/Statistik')) },
      { path: 'sag/:id', ...side(() => import('./pages/folketinget/Sag')) },
      { path: 'finanslov', ...side(() => import('./pages/Finanslov')) },
      { path: 'konto/:id', ...side(() => import('./pages/Konto')) },
      { path: 'loendata', ...side(() => import('./pages/Loendata')) },
      { path: 'vejledning', ...side(() => import('./pages/OmTallene')) },
      { path: 'soeg', element: <Flyttet til="/folketinget/sager" /> },
      { path: 'aktstykker', element: <Flyttet til="/folketinget/aktstykker" /> },
      { path: 'medlem', element: <Flyttet til="/folketinget/medlemmer" /> },
      { path: 'statistik', element: <Flyttet til="/folketinget/statistik" /> },
      { path: 'regnskab', element: <Navigate to="/finanslov?aar=2025" replace /> },
      { path: 'styrelser', element: <Flyttet til="/" /> },
      { path: 'styrelser-regnskab', element: <Flyttet til="/" /> },
      { path: '*', element: <Findesikke /> },
    ],
  },
])
