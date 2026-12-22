"""Henter årsværk og løn fra Lønoverblik til public/loendata.

    python3 data/loenoverblik.py

Lønoverblik er en rapport i Power BI, og loenoverblik.dk giver alle besøgende en adgang til den, der gælder en time.
Programmet stiller de samme spørgsmål som rapportens syv tabeller over lønsammensætning, med de samme filtre.

Rapporten viser ikke grupper med under tre årsværk, fordi små grupper kan pege på enkeltpersoner. Den grænse er et filter
på tabellerne, så den skal med i hvert opslag. Fjern den ikke.

Alle kvartaler hentes på ny hver gang. Kilden flytter nemlig gamle tal, når en konto skifter nummer eller ministerium.
"""
import base64
import collections
import csv
import json
import sys
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import parse_qs, urlparse

PUBLIC = Path(__file__).resolve().parent.parent / 'public'

FRA = '2024, 1. kvt.'
MINDST = 3  # årsværk pr. gruppe, som i rapporten
SIDE = 'https://loenoverblik.dk/getembedinfo'
HOEJST = 30000  # rækker pr. svar

# Kolonne i vores filer: (tabel, felt) i rapporten
OPDELT = {
    'Personalekategori': ('Personalekategorier', 'Personalekategori'),
    'Klasse/Lønramme': ('Personalekategorier', 'Klasse/Lønramme'),
    'Stilling': ('Stillingsbetegnelser', 'Stilling'),
    'Løntrin': ('Trinforløb', 'Løntrin'),
}
STED = {'Ministerområde': ('Finanslovsstruktur', 'Ministerområde'), 'Hovedkonto': ('Finanslovsstruktur', 'Hovedkonto')}
PERIODE = ('@ Statistikperioder', 'Periode')
MAAL = {
    'Årsværk': 'ÅrsværkX', 'Basisløn': 'BasislønX', 'Plustid': 'PlustidX', 'Pension': 'PensionX',
    'Faste/midl. tillæg (Centrale)': 'Faste/midl. tillæg (Centrale)X', 'Faste tillæg (Lokale)': 'Faste tillæg (Lokale)X',
    'Midlert. tillæg (Lokale)': 'Midlert. tillæg (Lokale)X', 'Engangs-vederlag': 'EngangsvederlagX', 'Andre tillæg': 'Andre tillægX',
    'Samlet løn': 'Samlet lønX',
}
TABELLER = {
    'pkat': ['Personalekategori'],
    'pkat_klasse': ['Personalekategori', 'Klasse/Lønramme'],
    'pkat_stilling': ['Personalekategori', 'Stilling'],
    'pkat_loentrin': ['Personalekategori', 'Løntrin'],
    'pkat_klasse_loentrin': ['Personalekategori', 'Klasse/Lønramme', 'Løntrin'],
    'pkat_stilling_loentrin': ['Personalekategori', 'Stilling', 'Løntrin'],
    'stilling': ['Stilling'],
}
# Rapportens faste filtre og det, der er valgt, når man åbner den
FILTRE = {
    ('Bevillingstimer', 'Ansættelsesstatus (Standard)'): 'Ansatte med > 8 timer/uge',
    ('@ Populationer', 'Statistikpopulation'): 'ISOLA Standardpopulation',
    ('Beskæftigelsesordninger', 'Socialt kapitel'): 'Ikke i socialt kapitel',
    ('Lønoverblik - Lønbegreber', 'Lønbegreb'): 'Samlet løn (standard)',
    ('Lønperioder', 'Lønperiode'): 'Månedsløn',
}


class Rapport:
    def __init__(self):
        svar = json.loads(self.hent(SIDE))
        opsaetning = parse_qs(urlparse(svar['reportConfig'][0]['embedUrl']).query)
        self.rapport = opsaetning['reportId'][0]
        self.adresse = json.loads(base64.b64decode(opsaetning['config'][0] + '==='))['clusterUrl'].lower()
        self.noegle = svar['accessToken']
        model = json.loads(self.hent(f'{self.adresse}/explore/reports/{self.rapport}/modelsAndExploration?preferReadOnlySession=true'))['models'][0]
        self.model, self.datasaet, self.opdateret = model['id'], model['dbName'], model['LastRefreshTime'][:10]

    def hent(self, adresse, krop=None):
        hoved = {'Accept': 'application/json', 'Content-Type': 'application/json;charset=UTF-8', 'ActivityId': str(uuid.uuid4()), 'RequestId': str(uuid.uuid4())}
        if adresse != SIDE:
            hoved['Authorization'] = f'EmbedToken {self.noegle}'
        for forsoeg in range(5):
            try:
                with urllib.request.urlopen(urllib.request.Request(adresse, headers=hoved, data=krop and json.dumps(krop).encode()), timeout=90) as svar:
                    return svar.read()
            except urllib.error.HTTPError as e:
                if e.code < 429 or forsoeg == 4:
                    raise SystemExit(f'{e.code} fra {urlparse(adresse).netloc}: {e.read()[:300]!r}') from e
            except OSError:
                if forsoeg == 4:
                    raise
            time.sleep(2 ** forsoeg)

    def spoerg(self, felter, maal=(), periode=None):
        """Rækkerne i en tabel: først felterne, så målene. Med mål udelades grupper under grænsen."""
        kilder = {}
        kilde = lambda tabel: {'SourceRef': {'Source': kilder.setdefault(tabel, f't{len(kilder)}')}}
        kolonne = lambda felt: {'Column': {'Expression': kilde(felt[0]), 'Property': felt[1]}}
        beregnet = lambda navn: {'Measure': {'Expression': kilde('Løn'), 'Property': navn}}
        er = lambda felt, vaerdi: {'Condition': {'In': {'Expressions': [kolonne(felt)], 'Values': [[{'Literal': {'Value': f"'{vaerdi}'"}}]]}}}
        valgt = [{**kolonne(f), 'Name': f'f{i}'} for i, f in enumerate(felter)] + [{**beregnet(m), 'Name': f'm{i}'} for i, m in enumerate(maal)]
        hvor = []
        if maal:
            hvor = [er(f, v) for f, v in {**FILTRE, PERIODE: periode}.items()]
            hvor.append({'Condition': {'Comparison': {'ComparisonKind': 2, 'Left': beregnet('ÅrsværkX'), 'Right': {'Literal': {'Value': f'{MINDST}L'}}}},
                         'Target': [kolonne(f) for f in felter]})
        opslag = {
            'Query': {'Version': 2, 'From': [{'Name': n, 'Entity': t, 'Type': 0} for t, n in kilder.items()], 'Select': valgt, 'Where': hvor},
            'Binding': {'Primary': {'Groupings': [{'Projections': list(range(len(valgt)))}]}, 'Version': 1,
                        'DataReduction': {'DataVolume': 6, 'Primary': {'Window': {'Count': HOEJST}}}},
        }
        krop = {
            'version': '1.0.0', 'cancelQueries': [], 'modelId': self.model,
            'queries': [{'Query': {'Commands': [{'SemanticQueryDataShapeCommand': opslag}]}, 'CacheKey': '', 'QueryId': '',
                         'ApplicationContext': {'DatasetId': self.datasaet, 'Sources': [{'ReportId': self.rapport}]}}],
        }
        data = json.loads(self.hent(f'{self.adresse}/explore/querydata?synchronous=true', krop))['results'][0]['result']['data']
        if 'DS' not in data.get('dsr', {}):
            raise SystemExit(f'Uventet svar fra rapporten: {json.dumps(data, ensure_ascii=False)[:400]}')
        return pak_ud(data)


def pak_ud(data):
    """Power BI sender kun det, der er anderledes end i rækken ovenover. R og Ø er bitmasker over gentagne og tomme felter."""
    svar = data['dsr']['DS'][0]
    if not svar.get('IC'):
        raise SystemExit(f'Svaret er skåret af ved {HOEJST} rækker')
    ordbog = svar.get('ValueDicts', {})
    raekker, forrige, skema = [], [], []
    for x in svar['PH'][0].get('DM0', []):
        skema = x.get('S', skema)
        vaerdier, raekke = iter(x.get('C', [])), []
        for i, s in enumerate(skema):
            if x.get('R', 0) >> i & 1:
                raekke.append(forrige[i])
                continue
            v = None if x.get('Ø', 0) >> i & 1 else next(vaerdier) if 'C' in x else x.get(s['N'])
            raekke.append(ordbog[s['DN']][v] if 'DN' in s and isinstance(v, int) else v)
        raekker.append(raekke)
        forrige = raekke
    plads = {s['N']: i for i, s in enumerate(skema)}
    return [[r[plads[s['Value']]] for s in data['descriptor']['Select']] for r in raekker]


def type_(hovedkonto):
    """Vores egen inddeling efter navnet. Den står ikke i kilden."""
    navn = hovedkonto.split(' - ', 1)[1].lower()
    return 'Departement' if 'departement' in navn else 'Styrelse' if 'styrelse' in navn else 'Andet'


def tabel(rapport, navn, periode):
    delt = TABELLER[navn]
    raekker = []
    for svar in rapport.spoerg([*STED.values(), *(OPDELT[d] for d in delt)], MAAL.values(), periode):
        omraade, konto, *grupper = svar[:2 + len(delt)]
        aarsvaerk, *kroner = (float(v or 0) for v in svar[2 + len(delt):])
        if not konto:
            continue
        assert aarsvaerk >= MINDST, (navn, periode, konto, grupper, aarsvaerk)
        raekker.append({**dict(zip(delt, (g or '' for g in grupper))), **dict(zip(MAAL, [round(aarsvaerk, 1), *map(round, kroner)])),
                        'Periode': periode, 'Ministerområde': omraade, 'Hovedkonto': konto, 'Type': type_(konto)})
    return raekker


def noegle(x, delt):
    return x['Periode'], x['Hovedkonto'].split(' - ')[0], *(x[d].lower() for d in delt)


def sammenlign(navn, delt, nye):
    """Hvad er ændret i forhold til den fil, der ligger i forvejen?"""
    sti = PUBLIC / f'loendata/{navn}.csv'
    if not sti.exists():
        return
    with open(sti, encoding='utf-8-sig') as f:
        gamle = {noegle(x, delt): x for x in csv.DictReader(f)}
    ny = {noegle(x, delt): x for x in nye}
    faelles = gamle.keys() & ny.keys()
    rettet = [k for k in faelles if any(abs(float(gamle[k][m] or 0) - ny[k][m]) > (0.051 if m == 'Årsværk' else 1) for m in MAAL)]
    antal = lambda noegler: dict(sorted(collections.Counter(k[0] for k in noegler).items()))
    print(f'  {navn}: {len(faelles)} rækker findes i begge, {len(rettet)} af dem er rettet {antal(rettet) or ""}')
    print(f'    nye: {antal(ny.keys() - gamle.keys())}')
    if gamle.keys() - ny.keys():
        print(f'    udgået: {antal(gamle.keys() - ny.keys())}')


def main():
    rapport = Rapport()
    perioder = sorted(p for (p,) in rapport.spoerg([PERIODE]) if p and p >= FRA)
    print(f'Lønoverblik er opdateret {rapport.opdateret}. Henter {len(perioder)} kvartaler, {perioder[0]} til {perioder[-1]}')
    opgaver = [(navn, p) for navn in TABELLER for p in perioder]
    with ThreadPoolExecutor(3) as hold:
        svar = dict(zip(opgaver, hold.map(lambda o: tabel(rapport, *o), opgaver)))

    tomme = [o for o, raekker in svar.items() if not raekker]
    if tomme:
        sys.exit(f'Ingen rækker i {tomme}')
    for navn, delt in TABELLER.items():
        raekker = sorted((x for p in perioder for x in svar[navn, p]), key=lambda x: noegle(x, delt))
        sammenlign(navn, delt, raekker)
        with open(PUBLIC / f'loendata/{navn}.csv', 'w', encoding='utf-8-sig', newline='') as f:
            skriver = csv.DictWriter(f, [*delt, *MAAL, 'Periode', 'Ministerområde', 'Hovedkonto', 'Type'], lineterminator='\n')
            skriver.writeheader()
            skriver.writerows(raekker)
        print(f'{navn}.csv: {len(raekker)} rækker')


if __name__ == '__main__':
    main()
