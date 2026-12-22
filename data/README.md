# Sidens tal

Mappen indeholder de programmer, der laver filerne i `public/data`. De bruger kun Pythons standardbibliotek.

```
npm run data
```

Det kører `folketinget.py` (henter omtalen i Folketinget) og derefter `byg.py` (beregner og kontrollerer alle tal).
`byg.py` stopper med en fejl, hvis tallene ikke går op. Resultatet af kontrollen ligger i `kontrol.json` og vises på siden
Om tallene.

## Kilder

| Fil | Indhold | Hentes her |
| --- | --- | --- |
| `public/Finanslovsdatabasen/ÅR.csv` | Finansloven pr. konto | [Finanslovsdatabasen](https://portal.oes.dk/finanslovsdatabase) |
| `public/Regnskabsdatabasen/ÅR.csv` | Bevilling og forbrug pr. konto, 2020–2024 | [Regnskabsdatabasen](https://portal.oes.dk/regnskabsdatabase) |
| `public/loendata/*.csv` | Årsværk og løn pr. kvartal siden 2024 | Hentet med `loenoverblik.py` fra [Lønoverblik](https://loenoverblik.dk) |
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

## Hvad er en institution?

En hovedkonto i den nyeste finanslov, hvor staten har ansatte. Listen i `institutioner.py` findes sådan:

1. Alle konti, der står i Lønoverblik for det nyeste år og i finansloven.
2. Minus `IKKE_INSTITUTION`: puljer, tekniske konti og tilskud til mange modtagere, fx gymnasierne.
3. Plus `UDEN_LOENTAL`: institutioner, som Lønoverblik ikke har tal for, fx Politiets Efterretningstjeneste.

`byg.py` stopper, hvis en konto har mindst 1 mio. kr. til løn uden at være med på en af listerne. Så skal den føjes til
den ene eller den anden.

Navne, søgeord, noter og flyttede konti står samme sted.

## Løndata

`loen.py` laver én fil pr. opdeling i `public/data/loen`. En arbejdsplads er en institution med alle dens konti, eller en
enkelt konto, når den ikke er en institution.

Kilden udelader grupper med under tre årsværk, så de fine opdelinger mangler flere end de grove. For 3. kvartal 2026 mangler
1,7–8,7 procent af årsværkene i forhold til `pkat`, og små arbejdspladser kan falde helt ud. Gennemsnitslønnen for en
arbejdsplads afviger typisk 1–3 procent og højst 30. Sammenlign derfor kun inden for samme opdeling. Grænsen beskytter de
ansatte i små grupper og må ikke fjernes i `loenoverblik.py`.

Lønoverblik skifter kontonummer på et andet tidspunkt end finansloven, så `loenkonti` i `institutioner.py` samler de gamle og
de nye numre. Når to institutioner er lagt sammen, ligger tallene hos den, der har opgaven nu.

Tallene må bruges frit efter licensen CC BY, når Lønoverblik.dk står som kilde, og det fremgår, at de er bearbejdet. Kolonnen
`Type` i filerne er sat af `loenoverblik.py` ud fra kontoens navn.

## Når der kommer nye tal

**En ny finanslov.** Læg filen i `public/Finanslovsdatabasen`, og ret `FL_AAR` og `SIDSTE` i `kilder.py`. Når finansloven
for 2027 er lagt ind, erstatter den forslaget. Så skal `FORSLAG_AAR` i `kilder.py`, `HOVEDTAL_2027` i `finanslov.py`, `NU` og `NAESTE`
i `src/lib/institution.ts` og de tekster på siden, der nævner forslaget, følge med.

**Et nyt regnskab.** Læg filen i `public/Regnskabsdatabasen`, og ret `RG_AAR` i `kilder.py`. Når 2025 findes som CSV, er
`statsregnskab-2025.csv` ikke længere nødvendig.

**Nye løndata.** Kør `python3 data/loenoverblik.py`. Det henter alle kvartaler på ny og skriver, hvad der er ændret siden sidst.
Kør derefter `python3 data/byg.py`, og ret `NYESTE_KVARTAL` i `src/lib/institution.ts`. `byg.py` stopper, hvis en institution på
listen `UDEN_LOENTAL` har fået tal. Så skal den af listen.

**Folketinget.** Kør `python3 data/folketinget.py --forfra` og derefter `python3 data/byg.py`. Siden henter selv det,
der er kommet til siden sidste kørsel. Ved en ny samling skal `SAMLINGER`, `NYESTE` og `FRA` rettes.

Kør `npm test` til sidst.
