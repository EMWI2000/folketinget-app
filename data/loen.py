"""Løn og årsværk til lønsiden: public/data/loen/OPDELING.json.

Lønoverblik kan deles op på syv måder. Hver opdeling er sin egen fil, for grupper med under tre årsværk er udeladt i kilden:
jo finere opdeling, jo flere små grupper mangler. Tal fra to opdelinger må derfor aldrig lægges sammen.

En arbejdsplads er en institution fra resten af siden eller, når kontoen ikke hører til en, kontoen selv.
"""
import collections
import csv
import re

import institutioner as inst
from kilder import FL, PUBLIC, SIDSTE, r1, skriv

OPDELINGER = ['pkat', 'pkat_klasse', 'pkat_stilling', 'pkat_loentrin', 'pkat_klasse_loentrin', 'pkat_stilling_loentrin', 'stilling']
# Kolonner i kilden: {kolonne: navn i datafilen}
DIMENSIONER = {'Personalekategori': 'gruppe', 'Klasse/Lønramme': 'klasse', 'Stilling': 'stilling', 'Løntrin': 'trin'}
DELE = {'Basisløn': 'basis', 'Pension': 'pension', 'Faste/midl. tillæg (Centrale)': 'centrale', 'Faste tillæg (Lokale)': 'lokale',
        'Midlert. tillæg (Lokale)': 'midlertidige', 'Engangs-vederlag': 'engangs', 'Plustid': 'plustid', 'Andre tillæg': 'andre'}
STAVEFEJL = {'Institutiions': 'Institutions'}
NAVN = {'281150': 'Naviair'}  # hedder "Omdannelse af Naviair" i kilden


def laes(opdeling):
    """Rækkerne i én af kildens filer med kontonummer, kvartal som "2026 K1" og tal i stedet for tekst."""
    raekker = []
    with open(PUBLIC / f'loendata/{opdeling}.csv', encoding='utf-8-sig') as f:
        for x in csv.DictReader(f):
            konto = re.match(r'^§(\d{1,2})\.(\d\d)\.(\d\d)\s*-\s*(.*)$', x['Hovedkonto'])
            aar, kvartal = re.match(r'^(\d{4}), (\d)\. kvt\.$', x['Periode']).groups()
            raekker.append({
                'kode': f'{int(konto[1]):02d}{konto[2]}{konto[3]}', 'kontonavn': konto[4].strip(), 'omraade': x['Ministerområde'].split(' - ', 1)[1],
                'type': x['Type'], 'periode': f'{aar} K{kvartal}',
                'aarsvaerk': float(x['Årsværk']), 'samlet': float(x['Samlet løn']), **{ny: float(x[k] or 0) for k, ny in DELE.items()},
                **{ny: ' '.join(x[k].split()) for k, ny in DIMENSIONER.items() if k in x},
            })
    return raekker


def visningsnavn(tekst):
    """"46 - Jurister/økonomer" bliver til "Jurister/økonomer (46)". Flere grupper har samme navn, så nummeret skal med."""
    for fejl, rigtig in STAVEFEJL.items():
        tekst = tekst.replace(fejl, rigtig)
    m = re.match(r'^(\d+)\s*-\s*(.+)$', tekst)
    if m:
        return f'{m[2]} ({m[1]})'
    return 'Uden stilling' if tekst in ("'-", '-', '') else tekst


def navneliste(raekker, dim):
    """{kildens tekst: visningsnavn}. Samme navn er stavet med store og små bogstaver i forskellige kvartaler; det nyeste bruges."""
    nyeste = {}
    for x in sorted(raekker, key=lambda x: x['periode']):
        nyeste[x[dim].lower()] = visningsnavn(x[dim])
    return {x[dim]: nyeste[x[dim].lower()] for x in raekker}


def arbejdspladser(raekker, institutioner):
    """{(konto, år): arbejdsplads}. En gammel konto følger med til den institution, der har opgaven nu."""
    ejer = {}
    for r in institutioner:
        S = inst.konti(r['kode'])
        nu = set(S[SIDSTE])
        for aar in sorted({int(x['periode'][:4]) for x in raekker}):
            for k in nu if aar == SIDSTE else nu.union(*(S.get(y, []) for y in (2024, 2025))):
                assert ejer.setdefault((k, aar), r['kode']) == r['kode'], f'{k} hører til både {ejer[k, aar]} og {r["kode"]} i {aar}'
    return ejer


def gennemsnit(raekker):
    a = sum(x['aarsvaerk'] for x in raekker)
    return [r1(a), round(sum(x['aarsvaerk'] * x['samlet'] for x in raekker) / a)] if a else None


def byg_loen(institutioner):
    """Skriver de syv filer og returnerer en liste med fejl."""
    data = {o: laes(o) for o in OPDELINGER}
    alle = [x for raekker in data.values() for x in raekker]
    ejer = arbejdspladser(alle, institutioner)
    kendt = {r['kode']: r for r in institutioner}
    enhed = lambda x: ejer.get((x['kode'], int(x['periode'][:4])), x['kode'])
    fejl = []

    # Hver arbejdsplads med navn, ministerium, type og de konti, tallene kommer fra
    samlet = collections.defaultdict(lambda: {'konti': set(), 'navn': '', 'omraade': '', 'type': '', 'periode': ''})
    for x in alle:
        e = samlet[enhed(x)]
        e['konti'].add(x['kode'])
        if x['periode'] >= e['periode']:
            e.update(periode=x['periode'], navn=x['kontonavn'], omraade=x['omraade'], type=x['type'])
    enheder = []
    for k in sorted(samlet):
        e = samlet[k]
        # Samme ministerium som på resten af siden. Skoler, Folkekirken og DSB er med i kilden, men har ingen paragraf i finansloven.
        ministerium = next((kendt[x]['ministerium'] for x in (k, f'{k[:2]}1101') if x in kendt), None)
        ministerium = ministerium or FL[SIDSTE].paragraf.get(k[:2], e['omraade']).replace(' f. ', ' for ')
        navn = kendt[k]['navn'] if k in kendt else e['navn']
        enheder.append({'nr': len(enheder), 'kode': k, 'navn': NAVN.get(k, navn), 'ministerium': ministerium, 'type': e['type'],
                        'side': k in kendt, 'konti': sorted(e['konti'])})
    nummer = {e['kode']: e['nr'] for e in enheder}

    # Den groveste opdeling har flest med, så den er målestokken for, hvor meget der mangler i de andre
    grov = data['pkat']
    grove_perioder = sorted({x['periode'] for x in grov})
    ialt = {p: gennemsnit([x for x in grov if x['periode'] == p]) for p in grove_perioder}
    typer = {t: gennemsnit([x for x in grov if x['periode'] == grove_perioder[-1] and enheder[nummer[enhed(x)]]['type'] == t]) for t in ('Departement', 'Styrelse', 'Andet')}
    pr_enhed = collections.defaultdict(float)
    for x in grov:
        pr_enhed[nummer[enhed(x)], x['periode']] += x['aarsvaerk']
    daekning = {p: [r1(pr_enhed.get((i, p), 0)) for i in range(len(enheder))] for p in grove_perioder}

    for o, raekker in data.items():
        afvig = sum(abs(sum(x[d] for d in DELE.values()) - x['samlet']) > 5 for x in raekker)
        if afvig:
            fejl.append(f'{o}: delene giver ikke den samlede løn i {afvig} rækker')
        dimensioner = [d for d in DIMENSIONER.values() if d in raekker[0]]
        perioder = sorted({x['periode'] for x in raekker})
        navne, kolonner = {}, {}
        raekker.sort(key=lambda x: (nummer[enhed(x)], x['periode'], *(x[d] for d in dimensioner)))
        for d in dimensioner:
            nye = navneliste(raekker, d)
            navne[d] = sorted(set(nye.values()), key=str.lower)
            plads = {n: i for i, n in enumerate(navne[d])}
            kolonner[d] = [plads[nye[x[d]]] for x in raekker]
        heltal = lambda v: int(v) if v == int(v) else v
        ud = {
            'perioder': perioder, 'dimensioner': dimensioner, 'navne': navne, 'enheder': enheder, 'ialt': ialt, 'typer': typer, 'daekning': daekning,
            'raekker': {
                'enhed': [nummer[enhed(x)] for x in raekker], 'periode': [perioder.index(x['periode']) for x in raekker], **kolonner,
                **{felt: [heltal(x[felt]) for x in raekker] for felt in ('aarsvaerk', 'samlet', *DELE.values())},
            },
        }
        print(f'loen/{o}.json', skriv(f'loen/{o}.json', ud) // 1024, f'KB, {len(raekker)} rækker')
    med = sum(e['side'] for e in enheder)
    print(f'{len(enheder)} arbejdspladser i løndata, {med} af dem er institutioner på siden; i alt {ialt[grove_perioder[-1]]} i {grove_perioder[-1]}, {typer}')

    # Institutionssiderne og lønsiden skal vise det samme
    for r in institutioner:
        for periode, aarsvaerk, _ in r['loen']:
            if abs(pr_enhed.get((nummer[r['kode']], periode), 0) - aarsvaerk) > 0.06:
                fejl.append(f"{r['navn']}: årsværk i {periode} er forskellige på institutionssiden og lønsiden")
    return fejl
