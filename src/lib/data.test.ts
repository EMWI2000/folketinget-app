/** Tjekker de datafiler, siden viser: at teksterne giver mening, og at tallene passer på tværs af siderne. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Finanslov, Institution, Loenfil, Omtale } from '../data/typer'
import { kontiIAar, laegSammen } from './finanslov'
import {
  FOERSTE_KVARTAL, NYESTE_KVARTAL, aarsvaerkstekst, fund, fundAendret, fundNaeste, institutionslink, kontroltekst, siden2020, soejler, til2027, udenLoental,
} from './institution'
import { LOENDELE, foralle, grupper, kvartalsnummer, muligheder, prArbejdsplads } from './loen'
import { moenster } from './omtale'

const fil = <T>(navn: string): T => JSON.parse(readFileSync(`public/data/${navn}.json`, 'utf8')) as T
const institutioner = fil<Institution[]>('institutioner')
const finanslov = fil<Finanslov>('finanslov')
const omtale = fil<Omtale>('omtale')
const find = (kode: string) => institutioner.find((r) => r.kode === kode)!
const bloed = (s: string) => s.replace(/\u00a0/g, ' ')

describe('institutioner', () => {
  it('har hver sin adresse', () => {
    expect(new Set(institutioner.map(institutionslink)).size).toBe(institutioner.length)
  })

  it('har tekster uden huller', () => {
    for (const r of institutioner) {
      const tekster = [fund(r), fundNaeste(r), fundAendret(r), kontroltekst(r), aarsvaerkstekst(r).under, r.grupper.length ? '' : udenLoental(r)]
      for (const t of tekster) expect(t, r.navn).not.toMatch(/undefined|null|NaN|Infinity|kr\.\.|\s{2}/)
    }
  })

  it('har søjler for hvert år uden huller', () => {
    for (const r of institutioner) {
      const s = soejler(r, 'bevilling')
      expect(s.every((x) => Number.isFinite(x.beloeb)), r.navn).toBe(true)
      expect(s.map((x) => x.aar), r.navn).toEqual(s.map((_, i) => s[0].aar + i))
      // Vedtaget plus ændret skal give den endelige bevilling
      for (const x of s) if (x.vedtaget != null) expect(x.vedtaget + x.aendret!, `${r.navn} ${x.aar}`).toBeCloseTo(x.beloeb, 5)
    }
  })

  it('siger det rigtige om Danmarks Fængsler', () => {
    const r = find('113101')
    expect(bloed(fund(r))).toBe('Får 5,5 mia. kr. i 2026, 60 procent mere end i finansloven for 2020.')
    expect(bloed(fundNaeste(r))).toBe('Finanslovforslaget for 2027 giver 5,8 mia. kr., 6 procent mere end i 2026.')
  })

  it('kalder ikke en afrunding for en ændring', () => {
    const r = find('171921')
    expect(r.aar.map((x) => x.aendret)).toContain(-0.1)
    expect(fundAendret(r)).toBe('Bevillingen er højst ændret med 0,1 mio. kr. i årets løb i de seks år, der kan opgøres.')
  })

  it('regner ikke procent hen over flyttede opgaver', () => {
    for (const r of institutioner) if (r.flyttet.length) expect(siden2020(r), r.navn).toBeNull()
    expect(til2027(find('246101'))).toBeNull()
  })
})

describe('finansloven', () => {
  it('summer til det samme som paragrafferne hvert år', () => {
    for (const aar of finanslov.aar) {
      const konti = kontiIAar(finanslov, aar)
      for (const [p, [a, b]] of Object.entries(finanslov.summer[aar])) {
        const sum = laegSammen(konti.filter((k) => k.kode.startsWith(p)))
        expect(Math.abs((sum.a ?? 0) - a), `§ ${p} i ${aar}`).toBeLessThan(1)
        if (b != null) expect(Math.abs((sum.b ?? 0) - b), `§ ${p} i ${aar}, det andet beløb`).toBeLessThan(1)
      }
    }
  })

  it('har de samme bevillinger som institutionerne', () => {
    for (const r of institutioner) {
      const nu = r.aar[r.aar.length - 1]
      const sum = finanslov.konti.filter((k) => k.slut === 2026 && nu.konti.includes(k.kode)).reduce((t, k) => t + k.endelig[6]!, 0)
      expect(Math.abs(sum - nu.endelig), r.navn).toBeLessThan(0.11 * nu.konti.length)
    }
  })
})

describe('omtalen i Folketinget', () => {
  it('peger på institutioner, der findes, og er talt rigtigt op', () => {
    const antal = new Map<string, number>()
    for (const p of omtale.poster) {
      for (const k of p.institutioner) {
        expect(find(k), k).toBeDefined()
        if (p.type === 'spoergsmaal') antal.set(k, (antal.get(k) ?? 0) + 1)
      }
    }
    for (const r of institutioner) expect(r.spoergsmaal, r.navn).toBe(antal.get(r.kode) ?? 0)
  })

  it('kan genkende institutionens eget navn', () => {
    const soegbare = institutioner.filter((r) => r.soeg)
    for (const r of soegbare) expect(() => moenster(r.soeg!), r.navn).not.toThrow()
    expect(moenster(find('112316').soeg!).test('I hvilke situationer vil FE kunne videregive data til PET')).toBe(true)
    expect(moenster(find('112316').soeg!).test('Pant på PET-flasker')).toBe(false)
  })
})

describe('løndata', () => {
  const pkat = fil<Loenfil>('loen/pkat')
  const nyeste = pkat.perioder[pkat.perioder.length - 1]

  it('har de kvartaler, teksterne nævner, og ingen huller imellem dem', () => {
    expect([pkat.perioder[0], nyeste]).toEqual([FOERSTE_KVARTAL, NYESTE_KVARTAL])
    const numre = pkat.perioder.map(kvartalsnummer)
    expect(numre).toEqual(numre.map((_, i) => numre[0] + i))
  })

  it('forklarer, hvorfor en institution mangler løntal', () => {
    const uden = (kode: string) => [aarsvaerkstekst(find(kode)).under, udenLoental(find(kode))].map(bloed)
    expect(uden('112316')).toEqual([
      'findes ikke i kilden',
      'Lønoverblik, som tallene om ansatte kommer fra, har ingen tal for Politiets Efterretningstjeneste. Finansloven sætter 913 mio. kr. af til løn i 2026.',
    ])
    expect(uden('122321')).toEqual([
      'sidste tal er 223 i 1. kvartal 2026',
      'Lønoverblik, som tallene om ansatte kommer fra, har ingen tal for Forsvarets Sanitetskommando i 3. kvartal 2026. ' +
        'I 1. kvartal 2026 var der 223 årsværk med en månedsløn på 56.293 kr. i gennemsnit. Finansloven sætter 198 mio. kr. af til løn i 2026.',
    ])
  })

  it('giver det samme som institutionssiderne i alle kvartaler', () => {
    for (const p of pkat.perioder) {
      const tallene = prArbejdsplads(pkat, {}, p)
      for (const r of institutioner) {
        const paaSiden = r.loen.find(([k]) => k === p)
        const a = pkat.enheder.find((x) => x.side && x.kode === r.kode)
        const x = a && tallene.get(a.nr)
        expect(x?.aarsvaerk ?? null, `${r.navn} ${p}`).toEqual(paaSiden ? expect.closeTo(paaSiden[1], 0) : null)
        if (paaSiden) expect(Math.abs(x!.loen - paaSiden[2]), `${r.navn} ${p}`).toBeLessThan(5)
      }
    }
  })

  it('summer til hele staten, uanset hvordan det deles op', () => {
    const [aarsvaerk, loen] = pkat.ialt[nyeste]
    const alle = foralle(pkat, {}, nyeste)!
    expect(alle.aarsvaerk).toBeCloseTo(aarsvaerk, 0)
    expect(alle.loen).toBeCloseTo(loen, -1)
    const sum = (x: { aarsvaerk?: number; ialt?: number }[]) => x.reduce((t, y) => t + (y.aarsvaerk ?? y.ialt)!, 0)
    expect(sum(muligheder(pkat, {}, nyeste, 'gruppe'))).toBeCloseTo(aarsvaerk, 0)
    expect(sum(grupper(pkat, {}, nyeste, []))).toBeCloseTo(aarsvaerk, 0)
  })

  it('har løndele, der giver den samlede løn', () => {
    for (const x of prArbejdsplads(pkat, {}, nyeste).values()) {
      expect(Math.abs(LOENDELE.reduce((t, d) => t + x.dele[d.id], 0) - x.loen)).toBeLessThan(6)
    }
  })

  it('filtrerer på personalegruppe', () => {
    const [stoerst] = muligheder(pkat, {}, nyeste, 'gruppe')
    const valgt = foralle(pkat, { gruppe: [stoerst.navn] }, nyeste)!
    expect(valgt.aarsvaerk).toBeCloseTo(stoerst.aarsvaerk, 5)
    expect(foralle(pkat, { gruppe: ['findes ikke'] }, nyeste)).toBeUndefined()
  })
})
