import { expect, it } from 'vitest'
import { tilCsv } from './csv'
import { adressetekst, antal, beloeb, datoLang, fortegn, kontonr, kr, kvartalstekst, og, procent, saetninger, tal } from './format'

/** Hårde mellemrum er usynlige i en test, så de skrives om til almindelige */
const bloed = (s: string) => s.replace(/\u00a0/g, ' ')

it('skriver tal på dansk', () => {
  expect(tal(1234.5)).toBe('1.235')
  expect(tal(-12.34, 1)).toBe('−12,3')
  expect(tal(-0.04, 1)).toBe('0,0')
  expect(tal(null)).toBe('–')
  expect(fortegn(12.4)).toBe('+12,4')
  expect(fortegn(0.01)).toBe('0,0')
  expect(procent(-3.4)).toBe('−3 %')
  expect(beloeb(71.66)).toBe('71,7')
  expect(beloeb(473.2)).toBe('473')
})

it('skifter til milliarder ved 1.000 mio. kr.', () => {
  expect(bloed(kr(5473.4))).toBe('5,5 mia. kr.')
  expect(bloed(kr(473.2))).toBe('473 mio. kr.')
  expect(saetninger('Den får 5 mio. kr.. Forslaget er 6 mio. kr..')).toBe('Den får 5 mio. kr. Forslaget er 6 mio. kr.')
})

it('skriver datoer, kontonumre og opremsninger', () => {
  expect(bloed(datoLang('2026-12-17T00:00:00'))).toBe('17. december 2026')
  expect(bloed(kvartalstekst('2024 K4'))).toBe('4. kvartal 2024')
  expect(bloed(kontonr('113101'))).toBe('§ 11.31.01')
  expect(bloed(kontonr('11310110'))).toBe('§ 11.31.01.10')
  expect(og(['a', 'b', 'c'])).toBe('a, b og c')
  expect(antal(1, 'sag', 'sager')).toBe('1 sag')
  expect(adressetekst('Danmarks Fængsler')).toBe('danmarks-faengsler')
  expect(adressetekst('Skatte- og Vækstministeriet, departementet')).toBe('skatte-og-vaekstministeriet-departementet')
})

it('laver CSV, som dansk Excel kan læse', () => {
  expect(tilCsv(['Navn', 'Beløb'], [['A; "B"', 1.5], ['=SUM(A1)', null]])).toBe('Navn;Beløb\r\n"A; ""B""";1,5\r\n\'=SUM(A1);')
})
