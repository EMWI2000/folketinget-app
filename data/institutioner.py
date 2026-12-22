"""Hvilke konti er en institution, hvad hedder den, og hvilke konti har den haft bagud i tid?

Alt, der er afgjort ved at se efter i kilderne, står samlet her, så det kan rettes ét sted.
"""
import re

from kilder import FFL, FL, FOERSTE, LOEN, RG, SIDSTE, fil

LOEN_PERIODER = sorted({x['periode'] for x in LOEN})
LOEN_AAR = int(LOEN_PERIODER[-1][:4])
LOENKONTI = ('18', '19')  # standardkonti med løn

# Konti med ansatte, der ikke er en institution: tilskud til mange modtagere, puljer og tekniske konti
IKKE_INSTITUTION = {
    '063211', '063603', '063606', '063802', '071102', '082503', '083514', '121102', '121105', '122345', '142102', '143202', '143410',
    '143411', '171109', '192501', '192903', '193215', '193520', '202222', '203101', '204202', '204301', '205501', '207241', '207402',
    '208431', '208701', '213103', '273120', '282203', '285110', '285116', '285603',
}

# Institutioner, som Lønoverblik ikke har tal for i det nyeste år, med deres fulde navn
UDEN_LOENTAL = {
    '033101': 'Statsrevisorerne', '051203': 'Rigsombudsmanden i Grønland', '082241': 'Sikkerhedsstyrelsen',
    '087102': 'Den Maritime Havarikommission', '112316': 'Politiets Efterretningstjeneste',
    '122501': 'Forsvarets Efterretningstjeneste', '144102': 'Flygtningenævnet', '144103': 'Udlændingenævnet',
    '171911': 'Arbejdsretten', '171921': 'Forligsinstitutionen', '212133': 'Statens Værksteder for Kunst',
}

# Samme kontonummer, men nyt navn: {(konto, sidste år med det gamle navn): det gamle navn}
OMDOEBT = {
    ('111151', 2022): 'Politiklagemyndigheden',
    ('151130', 2022): 'Socialstyrelsen',
    ('156466', 2021): 'Det Centrale Handicapråd',
    ('156466', 2025): 'Fællessekretariatet for Det Centrale Handicapråd og Frivilligrådet',
    ('191106', 2020): 'Styrelsen for Institutioner og Uddannelsesstøtte',
    ('191106', 2021): 'Styrelsen for Institutioner og Uddannelsesstøtte',
    ('191107', 2020): 'Styrelsen for Institutioner og Uddannelsesstøttes It',
    ('191107', 2021): 'Styrelsen for Institutioner og Uddannelsesstøttes It',
    ('246101', 2025): 'Fiskeristyrelsen',
    ('285101', 2021): 'Trafik-, Bygge- og Boligstyrelsen',
    ('297101', 2022): 'Styrelsen for Dataforsyning og Effektivisering',
    ('297101', 2025): 'Styrelsen for Dataforsyning og Infrastruktur',
}

# Institutioner, der har flere konti eller har skiftet både nummer og navn: {institution: {år: konti}}
FLERE_KONTI = {
    '112301': {**{y: ['112301'] for y in range(2020, 2026)}, 2026: ['112301', '112308']},                     # Rigspolitiet fik sin egen konto i 2026
    '113101': {**{y: ['113101', '113103'] for y in (2020, 2021)}, **{y: ['113101'] for y in range(2022, 2026)}, 2026: ['113101', '113102']},
    '122331': {**{y: ['121201', '121202', '121203'] for y in range(2020, 2026)}, 2026: ['122331', '122332', '122333']},
    '122341': {**{y: ['121401'] for y in range(2020, 2026)}, 2026: ['122341']},
    '122601': {**{y: ['121301'] for y in range(2020, 2026)}, 2026: ['122601']},
    '251201': {**{y: ['071201', '071202'] for y in (2020, 2021, 2022)}, **{y: ['251201', '251202'] for y in range(2023, 2027)}},
}

# Finanslovforslaget for 2027: afklaret i forslagets egen tekst
FORSLAG_NYT_NUMMER = {'151130': '151130', '161166': '101166', '272101': '272101'}
FORSLAG_SAMLET = {  # institutioner, der lægges sammen: {institution: (ny konto, konti i 2026)}
    '122307': ('122307', ['122307', '122321']),
    '122321': ('122307', ['122307', '122321']),
    '293101': ('297101', ['293101', '297101']),
    '297101': ('297101', ['293101', '297101']),
}
FORSLAG_DEL_AF = {'082241': '082120'}  # lagt ind i en institution, der beholder sit nummer
FORSLAG_NEDLAGT = {'221101', '241101', '246101', '251101'}
FORSLAG_UNDERKONTO = {'156411': '15647370'}  # Døvefilm ligger på en konto med flere tilskud

# Navne på siden, når finanslovens navn er forældet eller langt
NAVN = {
    '061113': 'Institut for Menneskerettigheder', '112301': 'Politiet', '113101': 'Danmarks Fængsler',
    '122331': 'Personelkommandoen', '122335': 'Veterancentret', '151130': 'Socialstyrelsen',
    '161166': 'VIVE', '192221': 'Copenhagen Business School', '192808': 'Det Kongelige Akademi', '212301': 'Det Kongelige Teater',
    '272103': 'Danmarks Miljøportal', '294101': 'GEUS',
}
ANDET_NAVN = {
    '111161': 'TET', '112301': 'Rigspolitiet og den lokale anklagemyndighed', '112316': 'PET', '113101': 'Kriminalforsorgen',
    '122331': 'Forsvarsministeriets Personalestyrelse', '122341': 'Forsvarsministeriets Ejendomsstyrelse', '122501': 'FE',
    '122601': 'FMI', '151130': 'Social- og Boligstyrelsen',
    '161166': 'Det Nationale Forsknings- og Analysecenter for Velfærd', '192221': 'Handelshøjskolen',
    '192808': 'Kunstakademiets skoler for arkitektur, design og konservering',
    '294101': 'De Nationale Geologiske Undersøgelser for Danmark og Grønland',
}
_POLITIAFTALE = ('Aftalen om politiets og anklagemyndighedens økonomi 2026–2030 kom i december 2025 og er ikke med i finansloven for 2026. '
                 'Derfor ser springet til 2027 stort ud.')
_STOETTEKOMMANDO = 'Forslaget for 2027 samler enheden med {} i Operativ Støttekommando.'
_FORSVARSPULJE = ('Finansloven for 2026 har 13,7 mia. kr. til Forsvaret stående på en fælles konto (§ 12.11.02), fordi de ikke var fordelt endnu. '
                  'Derfor kan enhedens egen bevilling se lille ud i 2026.')
NOTE = {
    '082120': 'Sikkerhedsstyrelsen blev en del af Erhvervsstyrelsen den 1. januar 2026, men har stadig sin egen konto i finansloven for 2026.',
    '082241': 'Blev en del af Erhvervsstyrelsen den 1. januar 2026, men har stadig sin egen konto i finansloven for 2026.',
    '111161': 'De to tilsyn har haft fælles administration og fælles konto siden 1. juli 2025.',
    '111151': _POLITIAFTALE,
    '112301': f'Omfatter Rigspolitiet og den lokale anklagemyndighed. {_POLITIAFTALE} Midler for 2026 blev givet med aktstykke 233 i september.',
    '112304': _POLITIAFTALE,
    '112316': 'Forslaget for 2027 giver 295 mio. kr. fra aftalen om politiets og anklagemyndighedens økonomi 2026–2030 og 405 mio. kr. til klassificerede initiativer.',
    '113101': 'Hed Kriminalforsorgen indtil 1. november 2025. Finansloven 2026 bruger stadig det gamle navn.',
    '122307': _STOETTEKOMMANDO.format('Forsvarets Sanitetskommando'),
    '122321': _STOETTEKOMMANDO.format('Forsvarets Vedligeholdelsestjeneste'),
    '122331': f'Hed Forsvarsministeriets Personalestyrelse i finansloven for 2025. {_FORSVARSPULJE}',
    '122341': f'Hed Forsvarsministeriets Ejendomsstyrelse i finansloven for 2025. {_FORSVARSPULJE}',
    '122501': 'Finansloven viser kun ét samlet beløb og ikke, hvad der går til løn.',
    '151130': 'Hed Social- og Boligstyrelsen i finansloven for 2026.',
    '243201': 'Blev lagt sammen med Landbrugs- og Fiskeristyrelsen den 1. januar 2026. Finansloven for 2026 har stadig en konto til hver.',
    '246101': 'Blev lagt sammen med Fødevarestyrelsen den 1. januar 2026. Finansloven for 2026 har stadig en konto til hver.',
    '293101': 'DMI blev lagt sammen med Klimadatastyrelsen den 1. december 2026. Den nye institution hedder DMI, Kort og Grunddata.',
    '297101': 'Blev lagt sammen med DMI den 1. december 2026. Den nye institution hedder DMI, Kort og Grunddata.',
}

# Søgeord i Folketingets dokumenter, når institutionens navn ikke kan bruges direkte.
# {institution: (ord til søgningen, mønster til efterkontrol, skelner mellem store og små bogstaver)}
SOEGEORD = {
    '031101': ([], None, False),
    '032101': (['Folketingets Ombudsmand', 'Ombudsmanden'], r'\bOmbudsmand', False),
    '061101': (['Udenrigstjenesten'], r'udenrigstjenesten', False),
    '061113': (['Institut for Menneskerettigheder'], r'Institut for Menneskerettigheder', False),
    '061114': (['Dansk Institut for Internationale Studier', 'DIIS'], r'Dansk Institut for Internationale Studier|\bDIIS\b', True),
    '071108': (['DREAM-gruppen'], r'DREAM-gruppen', False),
    '071701': (['Statens It'], r'\bStatens It\b(?!-)', True),
    '093103': (['Vurderingsstyrelsen'], r'Vurderingsstyrelsen', False),
    '111161': (['Datatilsynet', 'Tilsynet med Efterretningstjenesterne'], r'Datatilsynet|Tilsynet med Efterretningstjenesterne', False),
    '111151': (['Politiklagemyndigheden'], r'Politiklagemyndigheden', False),
    '112301': (['politiet'], r'\b(rigs)?politiet', False),
    '112304': (['Den Centrale Anklagemyndighed', 'Rigsadvokaten'], r'Den Centrale Anklagemyndighed|Rigsadvokaten', False),
    '112316': (['Politiets Efterretningstjeneste', ' PET ', 'PET’s'], r'Politiets [Ee]fterretningstjeneste|\bPET\b(?!-)', True),
    '113101': (['Kriminalforsorgen', 'Danmarks Fængsler'], r'Kriminalforsorgen|Danmarks Fængsler', False),
    '114102': (['retterne'], r'\b(by|lands)?retterne', False),
    '114105': (['Tinglysningsretten'], r'Tinglysningsretten', False),
    '122302': (['Hæren'], r'\bHæren', True),
    '122307': (['Forsvarets Vedligeholdelsestjeneste', 'Operativ Støttekommando'], r'Forsvarets Vedligeholdelsestjeneste|Operativ(e)? Støttekommando', False),
    '122321': (['Forsvarets Sanitetskommando', 'Operativ Støttekommando'], r'Forsvarets Sanitetskommando|Operativ(e)? Støttekommando', False),
    '122331': (['Personelkommando', 'Personalestyrelse'], r'Personelkommando|Forsvarsministeriets Personalestyrelse', False),
    '122335': (['Veterancent'], r'\bVeterancent', False),
    '122341': (['Terrænkommando', 'Ejendomsstyrelse'], r'Etablissement- og Terrænkommando|Forsvarsministeriets Ejendomsstyrelse', False),
    '122501': (['Forsvarets Efterretningstjeneste', ' FE '], r'Forsvarets [Ee]fterretningstjeneste|\bFE\b(?!-)', True),
    '122601': (['Materiel- og Indkøbsstyrelse', ' FMI'], r'[Mm]ateriel- og [Ii]ndkøbsstyrelse|\bFMI\b', True),
    '132101': (['Styrelsen for Samfundssikkerhed'], r'Styrelsen for Samfundssikkerhed', False),
    '142101': (['Styrelsen for International Rekruttering', 'SIRI'], r'Styrelsen for International Rekruttering|\bSIRI\b', True),
    '151130': (['Social- og Boligstyrelsen', 'Socialstyrelsen'], r'Social- og Boligstyrelsen|\bSocialstyrelsen', False),
    '156405': (['Uvildige Konsulentordning', 'DUKH'], r'Uvildige Konsulentordning|\bDUKH\b', False),
    '161166': (['VIVE'], r'\bVIVE\b', True),
    '163501': (['Statens Serum Institut'], r'Statens Serum Institut', False),
    '175111': (['Cabi'], r'\bCabi\b', True),
    '191107': ([], None, False),
    '192221': (['Copenhagen Business School', 'CBS'], r'Copenhagen Business School|\bCBS\b', True),
    '192237': (['Danmarks Tekniske Universitet', 'DTU'], r'Danmarks Tekniske Universitet|\bDTU\b', True),
    '192808': (['Kunstakademis Skoler for Arkitektur'], r'Kunstakademis Skoler for Arkitektur', False),
    '194402': (['Innovationsfonden', 'Innovationsfond'], r'\bInnovationsfond', False),
    '201131': (['Styrelsen for Undervisning og Kvalitet', 'STUK'], r'Styrelsen for Undervisning og Kvalitet|\bSTUK\b', True),
    '212121': (['Akademi for de Skønne Kunster', 'Akademiraadet'], r'Akademi for de Skønne Kunster|Akademiraadet', False),
    '212301': (['Kongelige Teater', 'Kgl. Teater'], r'Det (Kongelige|Kgl\.) Teater', False),
    '213113': (['Kgl. Bibliotek', 'Kongelige Bibliotek'], r'Det (Kongelige|Kgl\.) Bibliotek', False),
    '243201': (['Fødevarestyrelsen', 'Styrelsen for Fødevarer, Landbrug og Fiskeri'], r'Fødevarestyrelsen|Styrelsen for Fødevarer, Landbrug og Fiskeri', False),
    '246101': (['Fiskeristyrelsen'], r'Fiskeristyrelsen', False),
    '272101': (['Styrelsen for Grøn Arealomlægning'], r'Styrelsen for Grøn Arealomlægning', False),
    '272103': (['Miljøportal'], r'Miljøportal', False),
    '281204': (['Kommissarius ved'], r'Kommissarius ved', False),
    '281208': ([], None, False),
    '293101': (['Danmarks Meteorologiske Institut', 'DMI'], r'Danmarks Meteorologiske Institut|\bDMI\b', True),
    '294101': (['GEUS'], r'\bGEUS\b', True),
    '297101': (['Klimadatastyrelsen', 'Kort og Grunddata'], r'Klimadatastyrelsen|Kort og Grunddata', False),
}

LOEN_NAVN = {x['kode']: x['navn'] for x in sorted(LOEN, key=lambda x: x['periode']) if x['periode'].startswith(str(LOEN_AAR))}
_UNDERKONTI = {k for hoved, S in FLERE_KONTI.items() for k in S[SIDSTE] if k != hoved}

# En institution er en hovedkonto i den nyeste finanslov, hvor staten har ansatte
INSTITUTIONER = sorted({k for k in LOEN_NAVN if k in FL[SIDSTE].konto and k not in IKKE_INSTITUTION | _UNDERKONTI} | set(UDEN_LOENTAL))


def kildenavn(kode):
    return UDEN_LOENTAL.get(kode) or LOEN_NAVN[kode]


def er_departement(kode):
    return kildenavn(kode) == 'Departementet'


def soegeord(kode):
    """(ord til Folketingets søgning, mønster til efterkontrol). Departementet er for almindeligt til at søge på."""
    if er_departement(kode):
        return [], None, False
    if kode in SOEGEORD:
        return SOEGEORD[kode]
    navn = kildenavn(kode)
    return [navn], re.escape(navn), False


# ---------- samme konto bagud i tid

def norm(navn):
    return re.sub(r'[^a-zæøå0-9]', '', re.sub(r'\(.*?\)', '', navn).lower())


def ens_navn(a, b):
    """Finansloven forkorter lange navne, så det korteste navn skal være begyndelsen på det længste."""
    a, b = norm(a), norm(b)
    n = min(len(a), len(b))
    return a == b or (n > 5 and a[:n] == b[:n])


def stoerrelse(kode, aar):
    """Det største beløb på kontoen det år. Nul betyder, at kontoen kun findes på papiret."""
    x = [0.0]
    if aar in FL and kode in FL[aar].konto:
        h = FL[aar].konto[kode]
        x += [abs(v) for v in h['v'][:3]] + [abs(s[2]) for s in h['std'].values()]
    if aar in RG and kode in RG[aar].konto:
        h = RG[aar].konto[kode]
        x += [abs(v) for v in h['v']] + [sum(abs(s[-1]) for s in h['std'].values())]
    return max(x)


def kaede(kode, sidste=SIDSTE):
    """{år: konto} bagud fra det sidste år. Kæden stopper, når kontoen ikke kan genfindes sikkert."""
    K, navn = {sidste: kode}, fil(sidste).konto[kode]['navn']
    for y in range(sidste - 1, FOERSTE - 1, -1):
        foer, konti = K[y + 1], fil(y).konto
        n = konti.get(foer, {}).get('navn')
        if n and (ens_navn(n, navn) or (foer, y) in OMDOEBT) and (stoerrelse(foer, y) > 0 or navn == 'Departementet'):
            if stoerrelse(foer, y) == 0:
                break
            K[y], navn = foer, n
            continue
        if ens_navn(navn, 'Departementet'):
            break
        # Kontoen har fået nyt nummer: den skal findes præcis ét andet sted under samme navn
        andre = [q for q, h in konti.items() if q != foer and ens_navn(h['navn'], navn) and len(norm(h['navn'])) > 3 and stoerrelse(q, y) > 0]
        if len(andre) != 1:
            break
        K[y], navn = andre[0], konti[andre[0]]['navn']
    return K


def konti(kode):
    """{år: [konti]} for en institution."""
    return FLERE_KONTI.get(kode) or {y: [k] for y, k in kaede(kode).items()}


def loenkonti(kode):
    """{år: konti} i Lønoverblik, som skifter til et nyt kontonummer på et andet tidspunkt end finansloven.

    Mange af de gamle tal er flyttet til det nye nummer. Omvendt får en institution, der skifter ministerium midt i året,
    sit nye nummer med det samme, og det står først i det næste finanslovforslag.
    """
    S = konti(kode)
    nu = set(S[SIDSTE])
    nye = {k for k in forslag_konti(S[SIDSTE]) or [] if k not in FL[SIDSTE].konto}
    foer = nu.union(*(S.get(y, []) for y in range(int(LOEN_PERIODER[0][:4]), SIDSTE)))
    return {int(p[:4]): nu | nye if p.startswith(str(SIDSTE)) else foer for p in LOEN_PERIODER}


def glemte():
    """Konti med mindst 1 mio. kr. til løn, der hverken er med som institution eller valgt fra. Skal være tom."""
    med = {k for i in INSTITUTIONER for k in konti(i)[SIDSTE]} | IKKE_INSTITUTION
    loen = {k: sum(abs(v[2]) for s, v in h['std'].items() if s in LOENKONTI) for k, h in FL[SIDSTE].konto.items()}
    return [f"{k} {FL[SIDSTE].konto[k]['navn']}" for k, v in loen.items() if v >= 1 and k not in med]


# ---------- finanslovforslaget for 2027

def _bogstaver(s):
    return re.sub(r'[^a-zæøå]', '', s.lower())


def forslag_konti(konti_2026):
    """Kontiene i forslaget, eller None hvis en af dem ikke kan findes."""
    ud = []
    for k in konti_2026:
        h = FL[SIDSTE].konto[k]
        navn, bevilling = _bogstaver(h['navn']), h['v'][2]
        if k in FORSLAG_NYT_NUMMER:
            ud.append(FORSLAG_NYT_NUMMER[k])
        elif k in FFL.konto and (_bogstaver(FFL.konto[k]['navn']) == navn or abs(FFL.konto[k]['netto'][2] - bevilling) < 0.15):
            ud.append(k)
        else:
            q = [q for q, x in FFL.konto.items() if _bogstaver(x['navn']) == navn] if navn != 'departementet' else []
            if len(q) != 1:
                return None
            ud.append(q[0])
    return ud
