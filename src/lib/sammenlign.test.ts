import { expect, it } from 'vitest'
import { akse } from './graf'
import { basisaar, laesValg, skrivValg, somIndeks, tilfoej } from './sammenlign'

const alle = ['a', 'b', 'c', 'd', 'e', 'f'].map((kode) => ({ kode }))
const [a, b, c, d, e, f] = alle

it('husker pladserne, så farverne ikke skifter', () => {
  expect(laesValg('a,,c', alle)).toEqual([a, null, c])
  expect(skrivValg([a, null, c])).toBe('a,,c')
  expect(tilfoej([a, null, c], b)).toEqual([a, b, c])
  expect(skrivValg([a, null, null])).toBe('a')
})

it('springer ukendte og gentagne valg over og holder grænsen', () => {
  expect(laesValg('a,x,a,b', alle)).toEqual([a, null, null, b])
  expect(laesValg('a,b,c,d,e,f', alle)).toEqual([a, b, c, d, e])
  expect(tilfoej([a, b, c, d, e], f)).toEqual([a, b, c, d, e])
  expect(laesValg('', alle)).toEqual([])
})

it('sætter alle til 100 i det første fælles år', () => {
  const p = (aar: number, v: number) => ({ aar, v, brud: false })
  const serier = [[p(2020, 50), p(2021, 60)], [p(2020, 0), p(2021, 20), p(2022, 30)]]
  expect(basisaar(serier)).toBe(2021)
  expect(somIndeks(serier[1], 2021).map((x) => x.v)).toEqual([0, 100, 150])
})

it('giver akser med runde trin', () => {
  expect(akse([0, 5473]).streger).toEqual([0, 2000, 4000, 6000])
  expect(akse([47197, 52041], { fraNul: false }).min).toBeLessThanOrEqual(47197)
  expect(akse([]).max).toBeGreaterThan(0)
})
