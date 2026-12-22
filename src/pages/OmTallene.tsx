import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Hoved } from '../components/Hoved'
import { useInstitutioner, useKontrol, useOmtale } from '../data/hooks'
import type { Institution, Kontrol, Omtale } from '../data/typer'
import { datoLang, kvartalstekst, og, tal } from '../lib/format'
import { FINANSLOV_2027, FOERSTE_KVARTAL, NYESTE_KVARTAL, sidste } from '../lib/institution'

export default function OmTallene() {
  const institutioner = useInstitutioner()
  const omtale = useOmtale()
  const kontrol = useKontrol()
  return (
    <>
      <Hoved
        titel="Om tallene"
        fund="Siden samler, hvad statens institutioner får på finansloven, hvad de bruger, hvor mange der arbejder der, og hvad Folketinget spørger om."
        note="Alle tal kommer fra offentlige kilder. Siden er uofficiel."
      />
      <section className="band sektion">
        <div>
          <div className="tekst">
            <Institutionerne institutioner={institutioner} />
            <Pengene />
            <Ansatte institutioner={institutioner} />
            <Folketinget omtale={omtale} />
            <Kontrollen k={kontrol} />
            <Kilderne omtale={omtale} />
            <DineValg />
          </div>
        </div>
      </section>
    </>
  )
}

function Institutionerne({ institutioner }: { institutioner: Institution[] }) {
  const flyttede = institutioner.filter((r) => r.flyttet.length).length
  return (
    <>
      <h2>Hvad er en institution?</h2>
      <p>
        Det er en hovedkonto i finansloven for 2026, hvor staten har ansatte. De {institutioner.length} institutioner er bl.a. departementer,
        styrelser, universiteter, nævn og museer. Samlekonti er ikke med, fx tilskuddet til alle landets gymnasier. Dem finder du
        under <Link to="/finanslov">Finansloven</Link>.
      </p>
      <p>
        Hver institution følges så langt tilbage mod 2020 som muligt, også når den har skiftet navn eller kontonummer. {flyttede} af dem har fået
        opgaver lagt ind eller taget ud undervejs. De år er mærket med ↔, og siden regner ikke udviklingen ud i procent hen over dem.
      </p>
    </>
  )
}

function Pengene() {
  return (
    <>
      <h2>Fra finanslov til forbrug</h2>
      <Ordliste
        liste={[
          ['Vedtaget finanslov', 'Beløbet, da Folketinget vedtog finansloven.'],
          [
            'Ændret i årets løb',
            'Et ministerium kan bede Finansudvalget om flere penge med et aktstykke. Årets ændringer samles til sidst i en lov om tillægsbevilling.',
          ],
          ['Endelig bevilling', 'Finansloven plus årets ændringer.'],
          ['Forbrug', 'Det, statsregnskabet viser. Det kan være højere end bevillingen, fordi institutioner må gemme penge fra år til år.'],
          ['Bevilling og udgifter i alt', 'Bevillingen er det, staten betaler, når institutionens egne indtægter er trukket fra. Udgifter i alt er før indtægterne.'],
          [
            'Forslag for 2027',
            <>
              Finansministeriets forslag fra oktober 2026. <Link to={`/sag/${FINANSLOV_2027.sag}`}>Loven blev vedtaget {datoLang(FINANSLOV_2027.vedtaget)}</Link>,
              men de vedtagne tal er ikke med her endnu.
            </>,
          ],
          ['Omregnet', 'Når opgaver flytter, regner forslaget 2026 om, så de to år dækker det samme. Så er det de tal, der sammenlignes.'],
          ['Budgetoverslag', 'Forslagets skøn for 2028–2030 i 2027-priser. De er ikke vedtaget.'],
          ['Løbende priser', 'Beløbene er ikke renset for inflation. En del af en stigning er derfor almindelige løn- og prisstigninger.'],
        ]}
      />
    </>
  )
}

function Ansatte({ institutioner }: { institutioner: Institution[] }) {
  const uden = institutioner.filter((r) => !r.grupper.length)
  // De største af dem er dem, læseren vil lede efter
  const eksempler = [...uden].sort((a, b) => sidste(b).endelig - sidste(a).endelig).slice(0, 3)
  return (
    <>
      <h2>Årsværk og løn</h2>
      <p>
        Et årsværk svarer til én ansat på fuld tid. Månedslønnen er gennemsnittet pr. årsværk før skat med pension og tillæg. Kilden udelader grupper
        med under tre årsværk.
      </p>
      <p>
        {uden.length} institutioner har ingen løntal for {kvartalstekst(NYESTE_KVARTAL)} i kilden, bl.a. {og(eksempler.map((r) => r.navn))}.{' '}
        {uden.filter((r) => r.loen.length).length} har tal fra tidligere kvartaler. De fleste af dem er lagt sammen med andre eller nedlagt.
      </p>
      <p>
        På <Link to="/loendata">lønsiden</Link> kan du se løn pr. personalegruppe, stilling og løntrin.
      </p>
    </>
  )
}

function Folketinget({ omtale }: { omtale: Omtale }) {
  return (
    <>
      <h2>Fra Folketinget</h2>
      <p>
        Siden har søgt efter institutionernes navne i titler og spørgsmål siden {datoLang(omtale.fra)}. At blive nævnt er ikke det samme som at være
        emnet, og et spørgsmål, der ikke nævner navnet, er ikke talt med. Departementerne kan ikke søges frem, for spørgsmålene er stillet til
        ministeren.
      </p>
      <Ordliste
        liste={[
          ['Spørgsmål', 'Skriftlige spørgsmål til ministrene fra udvalg og medlemmer. ”Alm. del” betyder, at spørgsmålet ikke hører til et bestemt lovforslag.'],
          ['Lovforslag (L)', 'Nye love og ændringer af love. De behandles tre gange, før Folketinget stemmer om dem.'],
          ['Beslutningsforslag (B)', 'Pålægger regeringen at gøre noget. De kommer som regel fra oppositionen.'],
          ['Forespørgsel (F)', 'En debat i salen, hvor en minister skal svare.'],
          ['Aktstykke', 'Et ministeriums ansøgning til Finansudvalget om at bruge eller flytte penge. Når det er tiltrådt, er der sagt ja.'],
        ]}
      />
    </>
  )
}

function Kontrollen({ k }: { k: Kontrol }) {
  const resten = k.institutionsaar.ialt - k.institutionsaar.ens - k.institutionsaar.flyttet
  const linjer: [string, string, string][] = [
    [
      'Institutionernes bevilling mod det beløb, finansloven gentager to år senere',
      `${tal(k.institutionsaar.ens)} af ${tal(k.institutionsaar.ialt)} årsbeløb er ens på kronen`,
      `Ved ${k.institutionsaar.flyttet} er der flyttet opgaver. Ved de sidste ${resten} er forskellen under 1 procent eller 1 mio. kr.`,
    ],
    [
      'Bevillingen for 2025 i finansloven mod statsregnskabet',
      `${tal(k.bevilling2025.ens)} af ${tal(k.bevilling2025.ialt)} konti er ens`,
      '',
    ],
    ['Forbruget i 2025 mod statsregnskabets egen oversigt', 'Alle 34 paragraffer passer', 'Inden for 1 mio. kr.'],
    ['Forslaget for 2027 mod Finansministeriets egne oversigter', 'Alle 322 aktivitetsområder passer', ''],
    [
      'Konti i 2026 genfundet i forslaget for 2027',
      `${tal(k.genfundet2027.ens)} af ${tal(k.genfundet2027.ialt)} konti`,
      'De øvrige er nedlagt, lagt sammen eller har fået et nummer, der ikke kan genkendes.',
    ],
  ]
  return (
    <>
      <h2>Sådan er tallene kontrolleret</h2>
      <p>Finansloven ligger som én fil pr. år, og kontonumrene skifter undervejs. Derfor er tallene holdt op mod hinanden.</p>
      <div className="rul">
        <table className="ordtabel">
          <thead>
            <tr>
              <th scope="col">Kontrol</th>
              <th scope="col">Resultat</th>
            </tr>
          </thead>
          <tbody>
            {linjer.map(([hvad, resultat, note]) => (
              <tr key={hvad}>
                <td>{hvad}</td>
                <td>
                  <b>{resultat}</b>
                  {note && <small>{note}</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

const FINANSLOVE = [2021, 2022, 2023, 2024, 2025, 2026]
const REGNSKABER = [2020, 2021, 2022, 2023, 2024]

function Kilderne({ omtale }: { omtale: Omtale }) {
  const kilder: [ReactNode, ReactNode][] = [
    [
      <Ud til="https://portal.oes.dk/finanslovsdatabase">Finanslovsdatabasen</Ud>,
      <>
        Finanslovene fra Økonomistyrelsen. Hent <Filer mappe="Finanslovsdatabasen" aar={FINANSLOVE} />
      </>,
    ],
    [
      <Ud til="https://portal.oes.dk/regnskabsdatabase">Regnskabsdatabasen</Ud>,
      <>
        Bevilling og forbrug 2020–2024 fra Økonomistyrelsen. Hent <Filer mappe="Regnskabsdatabasen" aar={REGNSKABER} />
      </>,
    ],
    [
      <Ud til="https://oes.dk/media/bshp4wud/budget-og-regnskabsspecifikation.pdf">Statsregnskabet 2025</Ud>,
      'Bevilling og forbrug 2025. Læst i pdf, fordi året ikke ligger i Regnskabsdatabasen endnu.',
    ],
    [
      <Ud til="https://fm.dk/media/4hcpr0jv/forslag-til-finanslov-2027-fuld-version.pdf">Forslag til finanslov for 2027</Ud>,
      'Finansministeriets forslag fra oktober 2026, læst i pdf.',
    ],
    [<Ud til="https://loenoverblik.dk">Lønoverblik</Ud>, `Årsværk og løn fra ${kvartalstekst(FOERSTE_KVARTAL)} til ${kvartalstekst(NYESTE_KVARTAL)}. Tallene må bruges frit efter licensen CC BY og er her lagt sammen pr. institution.`],
    [
      <Ud til="https://oda.ft.dk">Folketingets åbne data</Ud>,
      `Sager, spørgsmål, afstemninger og medlemmer hentes, når du åbner siderne. Institutionernes omtale er samlet ${datoLang(omtale.hentet)}, og det nyeste lægges til, når du åbner en institution.`,
    ],
  ]
  return (
    <>
      <h2>Kilder</h2>
      <Ordliste liste={kilder} />
      <h3>Hent sidens egne filer</h3>
      <p>
        De fleste lister og tabeller kan hentes som CSV, der åbner i Excel. Alt samlet ligger som JSON: <a href="/data/institutioner.json">institutioner</a>,{' '}
        <a href="/data/finanslov.json">finanslovens konti</a> og <a href="/data/omtale.json">omtale i Folketinget</a>.
      </p>
    </>
  )
}

function DineValg() {
  return (
    <>
      <h2>Dine valg</h2>
      <p>
        De institutioner, du følger, gemmes kun i din egen browser. Siden sætter ingen cookies og tæller ikke besøg. Nyt fra Folketinget henter din
        browser direkte hos Folketinget.
      </p>
    </>
  )
}

function Ordliste({ liste }: { liste: [ReactNode, ReactNode][] }) {
  return (
    <dl className="ordliste">
      {liste.map(([ord, forklaring], i) => (
        <div key={i}>
          <dt>{ord}</dt>
          <dd>{forklaring}</dd>
        </div>
      ))}
    </dl>
  )
}

function Ud({ til, children }: { til: string; children: ReactNode }) {
  return (
    <a href={til} target="_blank" rel="noopener">
      {children}
    </a>
  )
}

function Filer({ mappe, aar }: { mappe: string; aar: number[] }) {
  return (
    <>
      {aar.map((y, i) => (
        <span key={y}>
          {i > 0 && (i === aar.length - 1 ? ' og ' : ', ')}
          <a href={`/${mappe}/${y}.csv`} download>
            {y}
          </a>
        </span>
      ))}
      .
    </>
  )
}
