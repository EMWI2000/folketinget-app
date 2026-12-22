"""Læser alle kildefiler. Beløb er i mio. kr. og løbende priser, udgifter er positive.

Finansloven (public/Finanslovsdatabasen/ÅR.csv) har fire tal, der bruges her:
    R   to år før: slutbevillingen, regnet om til dette års kontoplan
    B   året før: den vedtagne finanslov, regnet om til dette års kontoplan
    F   året selv. For et afsluttet år er det finansloven plus årets tillægsbevillinger,
        altså den endelige bevilling. For det nyeste år er det den vedtagne finanslov.
    BO  budgetoverslag for de tre næste år
"""
import collections
import csv
import json
import re
from pathlib import Path

ROD = Path(__file__).resolve().parent.parent
PUBLIC = ROD / 'public'
KILDER = Path(__file__).resolve().parent / 'kilder'
UD = PUBLIC / 'data'

FL_AAR = range(2021, 2027)      # finanslovsfiler
RG_AAR = range(2020, 2025)      # regnskabsfiler
FOERSTE, SIDSTE = 2020, 2026    # første og sidste år med bevilling

# Kolonner i finanslovsfilerne
R, B, F, BO1 = 0, 1, 2, 3
# Kolonner i regnskabsfilerne
BEV, REGN = 0, 1

# Standardkonti, der er indtægter. Resten er udgifter.
INDTAEGT = {'11', '12', '13', '21', '25', '28', '30', '31', '32', '33', '34', '35'}
# 74 er årets budgetterede resultat (fri egenkapital) og er hverken en udgift eller en indtægt
UDELADT = {'74'}

# Sidens navne på standardkontiene. Finanslovens egne er lange, og navnet på 23 er skjult i kilden.
STANDARDKONTO = {
    '11': 'Salg af varer', '12': 'Salg til andre statslige institutioner', '13': 'Kontrolafgifter og gebyrer', '15': 'Vareforbrug',
    '16': 'Husleje og leasing', '17': 'Køb hos andre statslige institutioner', '18': 'Løn', '19': 'Løn bogført som anlæg',
    '20': 'Af- og nedskrivninger', '21': 'Andre driftsindtægter', '22': 'Øvrig drift', '23': 'It', '25': 'Renter og andre finansielle indtægter',
    '26': 'Renter og andre finansielle udgifter', '28': 'Ekstraordinære indtægter', '29': 'Ekstraordinære udgifter', '30': 'Skatter og afgifter',
    '31': 'Overførsler fra EU', '32': 'Overførsler fra kommuner og regioner', '33': 'Overførsler fra andre statslige institutioner',
    '34': 'Øvrige overførsler til kontoen', '35': 'Forbrug af videreførte beløb', '40': 'Momsrefusion', '41': 'Overførsler til EU og udland',
    '42': 'Overførsler til kommuner og regioner', '43': 'Overførsler til andre statslige institutioner', '44': 'Tilskud til personer',
    '45': 'Tilskud til erhverv', '46': 'Tilskud til virksomheder og investeringer', '49': 'Reserver og budgetregulering',
    '50': 'Immaterielle anlæg', '51': 'Anlæg', '52': 'Salg af anlæg', '54': 'Udlån', '55': 'Afdrag på udlån', '56': 'Kurstab ved lån, tilgang',
    '57': 'Kurstab ved lån, afgang', '58': 'Køb af værdipapirer', '59': 'Salg af værdipapirer', '60': 'Varebeholdninger', '61': 'Tilgodehavender',
    '63': 'Likvide beholdninger', '77': 'Hensættelser til afgivne tilsagn', '80': 'Statsgæld i Danmark, tilgang', '81': 'Statsgæld i Danmark, afgang',
    '82': 'Statsgæld i udlandet, tilgang', '83': 'Statsgæld i udlandet, afgang', '84': 'Langfristet gæld, tilgang', '85': 'Langfristet gæld, afgang',
    '87': 'Donationer', '93': 'Igangværende arbejde for andre', '94': 'Feriepenge', '95': 'Gæld til leverandører', '96': 'Periodeafgrænsning',
    '97': 'Anden kortfristet gæld', '99': 'Adviseringer',
}


def tal(s):
    s = s.strip()
    return float(s.replace('.', '').replace(',', '.')) if s else 0.0


def r1(x):
    """Én decimal, og aldrig minus nul."""
    return None if x is None else round(x + 0.0, 1) + 0.0


class Fil:
    """Én finanslovs- eller regnskabsfil."""

    def __init__(self, sti):
        self.paragraf = {}   # {'11': 'Justitsministeriet'}
        self.omraade = {}    # {'1131': 'Kriminalforsorgen'}
        self.konto = {}      # {'113101': {'navn', 'v': [tal], 'std': {'18': [tal]}, 'under': {'11310110': {'navn', 'v'}}}}
        self.standard = {}   # {'18': 'Lønninger / personaleomkostninger'}
        self._laes(sti)

    def _laes(self, sti):
        linjer = []
        for linje in open(sti, encoding='iso-8859-1'):
            felt = linje.rstrip('\r\n').split(';')
            m = re.match(r'^"?(\d+)(?:\s+|(?=\*))(.*?)\s*"?$', felt[0].strip())
            if m:
                linjer.append((m[1], m[2], [tal(x) for x in felt[1:]]))
        hoved = under = None
        for i, (kode, navn, v) in enumerate(linjer):
            naeste = linjer[i + 1][0] if i + 1 < len(linjer) else ''
            # Paragraffer og standardkonti har begge to cifre. En paragraf efterfølges af et hovedområde på tre.
            if len(kode) == 2 and len(naeste) == 3 and naeste.startswith(kode):
                self.paragraf[kode] = navn.replace(' f. ', ' for ')
                hoved = under = None
            elif len(kode) == 3:
                hoved = under = None
            elif len(kode) == 4 and len(naeste) == 6 and naeste.startswith(kode):
                self.omraade[kode] = navn
                hoved = under = None
            elif len(kode) == 6:
                hoved = self.konto.setdefault(kode, {'navn': navn, 'v': v, 'std': collections.defaultdict(lambda n=len(v): [0.0] * n), 'under': {}})
                under = None
            elif len(kode) == 8 and hoved is not None:
                under = hoved['under'][kode] = {'navn': navn, 'v': v}
            elif len(kode) == 2 and under:
                self.standard[kode] = navn
                for j, x in enumerate(v):
                    hoved['std'][kode][j] += x


FL = {y: Fil(PUBLIC / f'Finanslovsdatabasen/{y}.csv') for y in FL_AAR}
RG = {y: Fil(PUBLIC / f'Regnskabsdatabasen/{y}.csv') for y in RG_AAR}


def fil(aar):
    """Kontoplanen for året. For 2020 findes kun regnskabet."""
    return FL.get(aar) or RG[aar]


def laes_csv(navn):
    with open(KILDER / navn, encoding='utf-8') as f:
        return list(csv.DictReader(f, delimiter=';'))


# Statsregnskabet for 2025 findes endnu kun som PDF: {kode: {navn, regnskab, udgift, indtægt}}
SR25 = {r['kode']: {'navn': r['navn'], 'type': r['type'], **{x: float(r[x]) for x in ('bevilling', 'regnskab', 'udgift', 'indtægt')}}
        for r in laes_csv('statsregnskab-2025.csv')}


class Forslag:
    """Finanslovforslaget for 2027. Kolonnerne er R2024, R2025, B2026, F2027 og BO2028-BO2030."""

    KOL = ['R2024', 'R2025', 'B2026', 'F2027', 'BO2028', 'BO2029', 'BO2030']

    def __init__(self):
        self.paragraf, self.omraade, self.konto = {}, {}, {}
        for r in laes_csv('finanslovforslag-2027.csv'):
            if r['type'] == 'paragraf':
                self.paragraf[r['kode']] = r['navn']
            elif r['type'] == 'aktivitetsområde':
                self.omraade[r['kode']] = r['navn']
            else:
                self.konto[r['kode']] = {'navn': r['navn'], 'type': r['type'],
                                         'netto': [float(r[k]) for k in self.KOL],
                                         'brutto': [float(r['udgift_' + k]) for k in self.KOL]}


FFL = Forslag()
FORSLAG_AAR = 2027


def loendata(navn='pkat'):
    """Løn og årsværk for ansatte i staten, én række pr. hovedkonto, personalegruppe og periode."""
    raekker = []
    with open(PUBLIC / f'loendata/{navn}.csv', encoding='utf-8-sig') as f:
        for x in csv.DictReader(f):
            m = re.match(r'^§(\d{1,2})\.(\d\d)\.(\d\d)\s*-\s*(.*)$', x['Hovedkonto'])
            if m:
                raekker.append({'kode': f'{int(m[1]):02d}{m[2]}{m[3]}', 'navn': m[4].strip(), 'gruppe': x['Personalekategori'],
                                'aarsvaerk': float(x['Årsværk'] or 0), 'loen': float(x['Samlet løn'] or 0), 'periode': x['Periode']})
    return raekker


LOEN = loendata()


def udgifter_indtaegter(konto, kol):
    """Udgifter og indtægter hver for sig, begge som positive tal."""
    u = i = 0.0
    for k, v in konto['std'].items():
        if k in UDELADT:
            continue
        if k in INDTAEGT:
            i -= v[kol]
        else:
            u += v[kol]
    return u, i


def skriv(navn, data, linjevis=False):
    """Gemmer JSON i public/data. Lister skrives med én post pr. linje, så ændringer kan ses i git."""
    UD.mkdir(parents=True, exist_ok=True)
    sti = UD / navn
    sti.parent.mkdir(parents=True, exist_ok=True)
    kort = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    tekst = '[\n' + ',\n'.join(kort(x) for x in data) + '\n]\n' if linjevis else kort(data) + '\n'
    sti.write_text(tekst, encoding='utf-8')
    return len(tekst.encode())
