/** Aktstykker som tabel og som tekst til en sprogmodel */
import type { Aktstykke } from '../data/folketinget'
import type { Celle } from './csv'
import { afgoerelse, emne, resume } from './folketinget'
import { dato } from './format'

export function ministerium(a: Pick<Aktstykke, 'paragraf'>): string {
  return a.paragraf?.replace(/\s+/g, ' ').trim() || 'Ukendt ministerium'
}

export function aktstykketitel(a: Pick<Aktstykke, 'titel' | 'titelkort'>): string {
  return emne(a.titelkort || a.titel)
}

export const CSV_HOVED = ['Nummer', 'Titel', 'Ministerium', 'Paragraf', 'Afgørelse', 'Afgjort', 'Senest opdateret', 'PDF']

export function csvRaekke(a: Aktstykke, pdf: string | undefined): Celle[] {
  return [
    a.nummer, a.titel.replace(/\s+/g, ' ').trim(), ministerium(a), a.paragrafnummer, afgoerelse(a) ?? 'Ikke afgjort',
    a.afgørelsesdato?.slice(0, 10), a.opdateringsdato.slice(0, 10), pdf,
  ]
}

/** Alle aktstykkerne grupperet efter ministerium med en opgave først, klar til at sætte ind i ChatGPT */
export function somPrompt(liste: Aktstykke[], samling: string): string {
  const grupper = new Map<string, Aktstykke[]>()
  for (const a of liste) grupper.set(ministerium(a), [...(grupper.get(ministerium(a)) ?? []), a])
  const afsnit = [...grupper]
    .sort((a, b) => b[1].length - a[1].length)
    .map(([navn, poster]) => {
      const punkter = poster.map((a) => {
        const naar = dato(a.afgørelsesdato ?? a.opdateringsdato)
        const tekst = resume(a.resume)
        return `- ${a.nummer}: ${a.titel.replace(/\s+/g, ' ').trim()}\n  ${afgoerelse(a) ?? 'Ikke afgjort'}, ${naar}${tekst ? `\n  ${tekst.slice(0, 300)}` : ''}`
      })
      return `## ${navn} (${poster.length})\n\n${punkter.join('\n')}`
    })
  return [
    `# Aktstykker til Folketingets Finansudvalg, samlingen ${samling}`,
    'Giv mig et kort overblik over, hvad aktstykkerne handler om. Gruppér dem efter tema, og fremhæv de største bevillinger og de sager, der ikke var enighed om. Brug kun det, der står nedenfor, og skriv, hvis noget ikke fremgår.',
    ...afsnit,
  ].join('\n\n')
}
