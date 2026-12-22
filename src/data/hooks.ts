/** Sidens egne tal fra public/data. De ændrer sig kun, når siden bliver lagt op på ny. */
import { keepPreviousData, queryOptions, useQuery, useSuspenseQuery } from '@tanstack/react-query'
import type { Finanslov, Institution, Kontodetalje, Kontrol, Loenfil, Omtale, Opdeling } from './typer'

async function hentJson<T>(sti: string, signal: AbortSignal): Promise<T> {
  const svar = await fetch(`/data/${sti}`, { signal })
  // Ukendte adresser svarer med selve siden, så typen skal også passe
  if (!svar.ok || !svar.headers.get('content-type')?.includes('json')) throw new Error(`${sti} kunne ikke hentes`)
  return (await svar.json()) as T
}

function fil<T>(sti: string) {
  return queryOptions({
    queryKey: ['data', sti],
    queryFn: ({ signal }) => hentJson<T>(sti, signal),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

export const institutionerFil = fil<Institution[]>('institutioner.json')
export const omtaleFil = fil<Omtale>('omtale.json')
export const finanslovFil = fil<Finanslov>('finanslov.json')

export function useInstitutioner(): Institution[] {
  return useSuspenseQuery(institutionerFil).data
}

export function useOmtale(): Omtale {
  return useSuspenseQuery(omtaleFil).data
}

export function useFinanslov(): Finanslov {
  return useSuspenseQuery(finanslovFil).data
}

export function useKontrol(): Kontrol {
  return useSuspenseQuery(fil<Kontrol>('kontrol.json')).data
}

/** Kontiene under én paragraf, fx "11" */
export function useKonti(paragraf: string): Kontodetalje[] {
  return useSuspenseQuery(fil<Kontodetalje[]>(`konti/${paragraf}.json`)).data
}

/** Løndata i én opdeling. Den forrige bliver stående, mens en ny hentes, for de fineste fylder meget. */
export function useLoen(opdeling: Opdeling) {
  return useQuery({ ...fil<Loenfil>(`loen/${opdeling}.json`), placeholderData: keepPreviousData })
}
