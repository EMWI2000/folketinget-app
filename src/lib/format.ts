/** Tal, datoer og opremsninger på dansk. */

const talformater = new Map<number, Intl.NumberFormat>()

function talformat(decimaler: number) {
  let f = talformater.get(decimaler)
  if (!f) {
    f = new Intl.NumberFormat('da-DK', { minimumFractionDigits: decimaler, maximumFractionDigits: decimaler })
    talformater.set(decimaler, f)
  }
  return f
}

/** 1234.5 bliver til "1.235". Manglende tal vises som en tankestreg. */
export function tal(x: number | null | undefined, decimaler = 0): string {
  if (x == null || Number.isNaN(x)) return '–'
  const afrundet = Math.round(x * 10 ** decimaler) / 10 ** decimaler
  return talformat(decimaler)
    .format(afrundet === 0 ? 0 : afrundet)
    .replace(/^-/, '−')
}

/** Som tal(), men med plus foran stigninger */
export function fortegn(x: number, decimaler = 1): string {
  const tekst = tal(x, decimaler)
  return x > 0 && /[1-9]/.test(tekst) ? `+${tekst}` : tekst
}

/** Mio. kr. til en celle eller et nøgletal: små beløb med én decimal, store uden */
export function beloeb(x: number | null | undefined): string {
  if (x == null) return '–'
  return Math.abs(x) < 0.05 ? '0' : tal(x, Math.abs(x) < 100 ? 1 : 0)
}

/** Mio. kr. skrevet ud: "473 mio. kr." eller "5,5 mia. kr." Mellemrummene er hårde, så beløbet ikke deles over to linjer. */
export function kr(x: number): string {
  return Math.abs(x) >= 1000 ? `${tal(x / 1000, 1)}\u00a0mia.\u00a0kr.` : `${beloeb(x)}\u00a0mio.\u00a0kr.`
}

/** Fjerner det ekstra punktum, når en sætning slutter på "kr." */
export function saetninger(tekst: string): string {
  return tekst.replace(/kr\.\.(?=\s|$)/g, 'kr.')
}

/** Hele procent med fortegn: "+12 %" */
export function procent(p: number): string {
  return `${fortegn(p, 0)} %`
}

/** Ændringen fra a til b i hele procent */
export function aendring(a: number, b: number): number {
  return Math.round((b / a - 1) * 100)
}

const MAANEDER = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december']
const KORTE = ['jan.', 'feb.', 'marts', 'april', 'maj', 'juni', 'juli', 'aug.', 'sep.', 'okt.', 'nov.', 'dec.']

function datodele(iso: string): [number, number, number] {
  const [aar, md, dag] = iso.slice(0, 10).split('-').map(Number)
  return [aar, md, dag]
}

/** "2026-12-18" bliver til "18. dec. 2026" */
export function dato(iso: string): string {
  const [aar, md, dag] = datodele(iso)
  return `${dag}.\u00a0${KORTE[md - 1]} ${aar}`
}

/** "2026-12-18" bliver til "18. december 2026" */
export function datoLang(iso: string): string {
  const [aar, md, dag] = datodele(iso)
  return `${dag}.\u00a0${MAANEDER[md - 1]} ${aar}`
}

export function maaned(nr: number): string {
  return KORTE[nr - 1]
}

/** "2024 K4" bliver til "4. kvartal 2024" */
export function kvartalstekst(periode: string): string {
  const [aar, kvartal] = periode.split(' K')
  return `${kvartal}.\u00a0kvartal ${aar}`
}

/** Dagens dato som "2026-12-22" i brugerens egen tid */
export function idag(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "113101" bliver til "§ 11.31.01" */
export function kontonr(kode: string): string {
  const under = kode.length > 6 ? `.${kode.slice(6)}` : ''
  return `§\u00a0${Number(kode.slice(0, 2))}.${kode.slice(2, 4)}.${kode.slice(4, 6)}${under}`
}

/** ["a", "b", "c"] bliver til "a, b og c" */
export function og(liste: (string | number)[]): string {
  if (liste.length < 2) return liste.join('')
  return `${liste.slice(0, -1).join(', ')} og ${liste[liste.length - 1]}`
}

const TALORD = ['nul', 'et', 'to', 'tre', 'fire', 'fem', 'seks', 'syv', 'otte', 'ni', 'ti']

/** Små tal skrives med bogstaver i løbende tekst */
export function talord(n: number): string {
  return TALORD[n] ?? tal(n)
}

/** antal(1, 'sag', 'sager') bliver til "1 sag" */
export function antal(n: number, ental: string, flertal: string): string {
  return `${tal(n)} ${n === 1 ? ental : flertal}`
}

/** Tekst til en adresse: "Danmarks Fængsler" bliver til "danmarks-faengsler" */
export function adressetekst(navn: string): string {
  return navn
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'oe')
    .replace(/å/g, 'aa')
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
