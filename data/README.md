# Sidens tal

Mappen indeholder de programmer, der laver filerne i `public/data`. De bruger kun Pythons standardbibliotek.

```
npm run data
```

Det kører `folketinget.py` (henter omtalen i Folketinget) og derefter `byg.py` (beregner og kontrollerer alle tal).
`byg.py` stopper med en fejl, hvis tallene ikke går op.

## Kilder

| Fil | Indhold | Hentes her |
| --- | --- | --- |
| `public/Finanslovsdatabasen/ÅR.csv` | Finansloven pr. konto | [Finanslovsdatabasen](https://portal.oes.dk/finanslovsdatabase) |
| `public/Regnskabsdatabasen/ÅR.csv` | Bevilling og forbrug pr. konto, 2020–2024 | [Regnskabsdatabasen](https://portal.oes.dk/regnskabsdatabase) |
| `public/loendata/*.csv` | Årsværk og løn | [Lønoverblik](https://loenoverblik.dk) |
| `data/kilder/statsregnskab-2025.csv` | Bevilling og forbrug pr. konto, 2025 | Læst med `laes_statsregnskab.py` i [Statsregnskabets specifikation](https://oes.dk/media/bshp4wud/budget-og-regnskabsspecifikation.pdf) |
| `data/kilder/finanslovforslag-2027.csv` | Forslaget for 2027 med overslag for 2028–2030 | Læst med `laes_finanslovforslag.py` i [Finansministeriets forslag](https://fm.dk/media/4hcpr0jv/forslag-til-finanslov-2027-fuld-version.pdf) |
| `public/data/omtale.json` | Spørgsmål, lovforslag og aktstykker | Hentet med `folketinget.py` fra [Folketingets åbne data](https://oda.ft.dk) |

## Sådan hænger kolonnerne sammen

Finanslovsfilen for et år har kolonnerne R, B, F og BO1–BO3.

- **F** er årets finanslov. For afsluttede år har Finanslovsdatabasen lagt årets ændringer oveni, så F er den
  *endelige bevilling*.
- **B** er sidste års finanslov. Den *vedtagne* finanslov for 2024 står derfor i filen for 2025.
- **R** er beløbet for to år siden, regnet om til den nye kontoplan. Når R afviger fra det oprindelige beløb, er der
  flyttet opgaver til eller fra kontoen. Sådan finder `byg.py` flytningerne.

Standardkonto 74 er årets budgetterede resultat og tæller hverken som udgift eller indtægt.

## Når der kommer nye tal

**En ny finanslov.** Læg filen i `public/Finanslovsdatabasen`, og ret `FL_AAR` i `kilder.py`. Når finansloven for 2027
er lagt ind, erstatter den forslaget, og `FORSLAG_AAR`, `HOVEDTAL_2027` og teksterne på siden skal følge med.

**Et nyt regnskab.** Læg filen i `public/Regnskabsdatabasen`, og ret `RG_AAR` i `kilder.py`. Når 2025 findes som CSV, er
`statsregnskab-2025.csv` ikke længere nødvendig.

**Nye løndata.** Læg filerne i `public/loendata`, ret `LOEN_PERIODE` i `institutioner.py` og `LOEN_PERIODER` i `byg.py`.

**Folketinget.** Kør `python3 data/folketinget.py --forfra` og derefter `python3 data/byg.py`. Siden henter selv det,
der er kommet til siden sidste kørsel. Ved en ny samling skal `SAMLINGER`, `NYESTE` og `FRA` rettes.

**En ny eller omdøbt institution.** Navne, søgeord, noter og flyttede konti står i `institutioner.py`.
