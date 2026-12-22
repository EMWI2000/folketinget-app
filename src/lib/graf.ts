/** Aksen i et diagram: runde trin, der altid går gennem nul */
export interface Akse {
  min: number
  max: number
  trin: number
  streger: number[]
}

export function akse(vaerdier: number[], oenskedeTrin = 4): Akse {
  const hoejst = Math.max(0, ...vaerdier)
  const lavest = Math.min(0, ...vaerdier)
  const raat = (hoejst - lavest) / oenskedeTrin || 1
  const potens = 10 ** Math.floor(Math.log10(raat))
  const trin = ([1, 2, 2.5, 5, 10].find((k) => k * potens >= raat * 0.999) ?? 10) * potens
  const max = Math.ceil(hoejst / trin - 1e-9) * trin
  const min = Math.floor(lavest / trin + 1e-9) * trin
  const streger: number[] = []
  for (let i = Math.round(min / trin); i <= Math.round(max / trin); i++) streger.push(i * trin)
  return { min, max, trin, streger }
}

/** Antal decimaler, der skal til for at skrive aksens tal */
export function aksedecimaler(trin: number): number {
  return trin >= 1 && Number.isInteger(trin) ? 0 : trin >= 0.1 ? 1 : 2
}
