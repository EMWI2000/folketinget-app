import { expect, it } from 'vitest'
import type { Post } from '../data/typer'
import { emne, ftlink, laesKonklusion, laesSoegning, nuvaerendeSamling, statustekst } from './folketinget'
import type { OdaDokument, Periode } from './folketinget'
import { fletDokumenter, udenSvar } from './omtale'

it('gør titler til emner', () => {
  expect(emne('REU alm. del - svar på spm. 200 om opfølgning på aftalen, fra justitsministeren')).toBe('Opfølgning på aftalen')
  expect(emne('Om indfødsret,')).toBe('Indfødsret')
  expect(emne('Spm. nr. S 12 , om man som forening skal anmelde tyveri m.v.')).toBe('Om man som forening skal anmelde tyveri m.v.')
  expect(emne('Aktstykke om tilskud til drift af offentlige busruter i 2026')).toBe('Tilskud til drift af offentlige busruter i 2026')
})

it('læser stemmerne i Folketingets konklusion', () => {
  const u = laesKonklusion('Forslaget er vedtaget. For stemte 105 (S, V og Karsten Hønge (SF)), imod stemte 2 (EL), hverken for eller imod stemte 0.')!
  expect(u.vedtaget).toBe(true)
  expect(u.grupper.map((g) => g.antal)).toEqual([105, 2, 0])
  expect(u.grupper[0].hvem).toEqual(['S', 'V', 'Karsten Hønge (SF)'])
  expect(laesKonklusion('Forslaget er bortfaldet.')).toBeNull()
})

it('genkender sagsnumre i en søgning', () => {
  expect(laesSoegning('l73')).toEqual({ nummer: 'L 73', ord: [] })
  expect(laesSoegning('aktstk 127').nummer).toBe('Aktstk. 127')
  expect(laesSoegning('politi og fængsler')).toEqual({ nummer: null, ord: ['politi', 'og', 'fængsler'] })
})

it('finder sagens side på ft.dk', () => {
  const Periode = { kode: '20261' } as Periode
  expect(ftlink({ typeid: 3, nummer: 'L 73', Periode })).toBe('https://www.ft.dk/samling/20261/lovforslag/L73/index.htm')
  expect(ftlink({ typeid: 8, nummer: 'Aktstk. 127', Periode })).toBe('https://www.ft.dk/samling/20261/aktstykke/aktstk.127/index.htm')
  expect(ftlink({ typeid: 4, nummer: 'Alm. del 1', Periode })).toBeNull()
})

it('vælger samlingen, der er i gang', () => {
  const p = (id: number, startdato: string) => ({ id, startdato }) as Periode
  const perioder = [p(3, '2027-10-05T00:00:00'), p(2, '2026-10-06T00:00:00'), p(1, '2025-10-07T00:00:00')]
  expect(nuvaerendeSamling(perioder, '2026-12-22')?.id).toBe(2)
  expect(statustekst('3.beh./Vedtaget')).toBe('Vedtaget')
})

it('lægger et nyt svar oven i spørgsmålet i stedet for at vise det to gange', () => {
  const spm: Post = {
    type: 'spoergsmaal', dok: 10, dato: '2026-12-01', stillet: '2026-12-01', emne: 'Ventetid', svar: 'afventer', spoergere: ['A B'], nr: 'S 1',
    url: null, institutioner: ['113101'],
  }
  const svar: OdaDokument = {
    id: 11, typeid: 17, titel: 'Svar på spm. S 1 om ventetid', dato: '2026-12-10T00:00:00', spørgsmålsid: 10, Fil: [{ filurl: 'https://www.ft.dk/svar.pdf' }],
  }
  const flettet = fletDokumenter([spm], [svar], '113101')
  expect(flettet).toHaveLength(1)
  expect(flettet[0]).toMatchObject({ dok: 10, svar: 'besvaret', dato: '2026-12-10', stillet: '2026-12-01', url: 'https://www.ft.dk/svar.pdf' })
  expect(udenSvar(spm)).toBe(true)
  expect(udenSvar(flettet[0])).toBe(false)
})
