# Statens institutioner

En uofficiel hjemmeside om statens institutioner: hvad de får på finansloven, hvad de bruger, hvor mange der arbejder der,
og hvad Folketinget spørger om.

| Side | Indhold |
| --- | --- |
| `/` | Alle institutioner med bevilling, forslag for 2027, årsværk og spørgsmål |
| `/institution/113101-danmarks-faengsler` | Én institution: penge, ansatte, omtale i Folketinget og metode |
| `/sammenlign` | Op til fem institutioner side om side |
| `/folketinget` | Sager, medlemmer, aktstykker og statistik, hentet direkte fra Folketinget |
| `/finanslov` | Finansloven konto for konto 2020–2027 |
| `/loendata` | Løn og årsværk pr. arbejdsplads, personalegruppe, stilling og løntrin |
| `/vejledning` | Hvad tallene dækker, og hvordan de er kontrolleret |

## Kom i gang

```
npm install
npm run dev      # siden på http://localhost:5173
npm test         # tjekker beregninger, tekster og datafiler
npm run lint
npm run build    # typetjek og den færdige side i dist/
```

`npm run data` henter omtalen i Folketinget og regner alle tal om. Det kræver Python 3 og er kun nødvendigt, når der kommer
nye kildefiler. Se [data/README.md](data/README.md).

## Sådan er projektet bygget

| Mappe | Indhold |
| --- | --- |
| `data/` | Programmerne, der læser kilderne og laver datafilerne |
| `public/data/` | Datafilerne. De laves af programmerne og skal ikke rettes i hånden |
| `public/Finanslovsdatabasen`, `public/Regnskabsdatabasen`, `public/loendata` | Kildefilerne, som de er hentet |
| `src/pages/` | Én fil pr. side. `src/ruter.tsx` bestemmer adresserne |
| `src/lib/` | Beregninger og tekster uden skærmbilleder, så de kan testes |
| `src/data/` | Hentning af data og typerne for datafilerne |

Siden er React, TypeScript og Vite og kører uden server. `vercel.json` sørger for, at alle adresser viser siden, når man
åbner et link direkte.
