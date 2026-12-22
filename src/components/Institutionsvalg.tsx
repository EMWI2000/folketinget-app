import type { Institution } from '../data/typer'

export function Institutionsvalg({ institutioner }: { institutioner: Institution[] }) {
  const grupper = new Map<string, Institution[]>()
  for (const r of institutioner) grupper.set(r.ministerium, [...(grupper.get(r.ministerium) ?? []), r])
  return (
    <>
      {[...grupper].map(([ministerium, liste]) => (
        <optgroup key={ministerium} label={ministerium}>
          {liste.map((r) => (
            <option key={r.kode} value={r.kode}>
              {r.alias && r.alias.length < 24 ? `${r.navn} (${r.alias})` : r.navn}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}
