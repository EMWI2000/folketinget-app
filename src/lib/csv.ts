/** CSV-filer, der åbner rigtigt i dansk Excel: semikolon, decimalkomma og BOM. */
export type Celle = string | number | null | undefined

function celle(v: Celle): string {
  if (v == null) return ''
  if (typeof v === 'number') return String(v).replace('.', ',')
  // En tekst, der starter med =, + eller @, kan blive læst som en formel
  const tekst = /^[=+@]/.test(v) ? `'${v}` : v
  return /[";\n\r]/.test(tekst) ? `"${tekst.replace(/"/g, '""')}"` : tekst
}

export function tilCsv(hoved: string[], raekker: Celle[][]): string {
  return [hoved, ...raekker].map((r) => r.map(celle).join(';')).join('\r\n')
}

export function hentFil(indhold: string, filnavn: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob(['\ufeff', indhold], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filnavn
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
