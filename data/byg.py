"""Beregner sidens datafiler ud fra kildefilerne og kontrollerer resultatet.

    python3 data/byg.py

Skriver public/data/institutioner.json, finanslov.json, konti/PARAGRAF.json og loen/OPDELING.json. Programmet stopper
med en fejl, hvis tallene ikke går op mod finanslovens egen gentagelse af dem.
"""
import collections
import json
import re
import sys

import institutioner as inst
from finanslov import byg_finanslov
from kilder import (BEV, F, FFL, FL, FORSLAG_AAR, INDTAEGT, LOEN, REGN, RG, SIDSTE, SR25, STANDARDKONTO, UD, B, R, r1, skriv,
                    udgifter_indtaegter)
from loen import byg_loen

LOEN_PERIODER = ['2024, 1. kvt.', '2024, 2. kvt.', '2024, 3. kvt.', '2024, 4. kvt.', '2026, 1. kvt.']


def ministerium(p):
    return FL[SIDSTE].paragraf[p]


def sum_eller_none(L):
    L = [x for x in L if x is not None]
    return sum(L) if L else None


def ui(konti, kol):
    """(udgifter, indtægter) for flere konti i alt."""
    par = [udgifter_indtaegter(h, kol) for h in konti]
    return r1(sum(u for u, _ in par)), r1(sum(i for _, i in par))


def beregn_aar(kode, S):
    """Ét punkt pr. år: vedtaget finanslov, ændring i årets løb, endelig bevilling og forbrug.

    S er {år: [konti]}. Den vedtagne finanslov står i filen for året efter (kolonne B). To år efter gentager
    finansloven beløbet, regnet om til den nye kontoplan (kolonne R). Forskellen viser, om opgaver er flyttet.
    """
    flere = kode in inst.FLERE_KONTI
    alle = {k for v in S.values() for k in v}
    punkter = []
    for y in sorted(S):
        a = {'aar': y, 'konti': S[y]}
        # Endelig bevilling. For 2020 findes den kun i regnskabet.
        kilde, kol = (FL[y], F) if y in FL else (RG[y], BEV)
        h = [kilde.konto[k] for k in S[y] if k in kilde.konto]
        a['endelig'] = r1(sum(x['v'][kol] for x in h))
        a['udgifter'], a['indtaegter'] = ui(h, kol)
        # Forbrug
        if y in RG:
            g = [RG[y].konto[k] for k in S[y] if k in RG[y].konto]
            if g:
                a['forbrug'] = r1(sum(x['v'][REGN] for x in g))
                a['forbrugUdgifter'], a['forbrugIndtaegter'] = ui(g, REGN)
        elif y == 2025:
            g = [SR25[k] for k in S[y] if k in SR25]
            if g:
                a['forbrug'] = r1(sum(x['regnskab'] for x in g))
                a['forbrugUdgifter'], a['forbrugIndtaegter'] = r1(sum(x['udgift'] for x in g)), r1(sum(x['indtægt'] for x in g))
        # Vedtaget finanslov og den senere omregning
        for navn, senere, kolonne in (('vedtaget', 1, B), ('omregnet', 2, R)):
            fil = FL.get(y + senere)
            if fil and (y + senere) in S:
                konti = set(S[y + senere]) if flere else alle
                h2 = [fil.konto[k] for k in sorted(konti) if k in fil.konto]
                a[navn] = r1(sum_eller_none([x['v'][kolonne] for x in h2]))
                if navn == 'vedtaget':
                    a['vedtagetUdgifter'] = ui(h2, kolonne)[0]
        if a.get('omregnet') is not None and y <= 2024:
            d = min((a['omregnet'] - x for x in (a['endelig'], a.get('forbrug')) if x is not None), key=abs)
            a['afvigelse'] = r1(d) if abs(d) > 0.15 else 0.0
        punkter.append(a)

    efter_aar = {a['aar']: a for a in punkter}

    def samme_opgaver(a):
        return a is not None and a.get('afvigelse') is not None and abs(a['afvigelse']) <= max(0.15, 0.002 * abs(a['endelig'] or 0))

    # Ændringen i årets løb kan kun regnes ud, når opgaverne er de samme i de to finanslove
    for a in punkter:
        if a.get('vedtaget') is not None and a['aar'] < SIDSTE and (samme_opgaver(a) or samme_opgaver(efter_aar.get(a['aar'] - 1))):
            a['aendret'] = r1(a['endelig'] - a['vedtaget'])
    return punkter


def flyttede_aar(punkter):
    """År, hvor opgaver er flyttet bagefter: omregningen afviger mere end 1 procent (og mindst 1 mio. kr.)."""
    return [a['aar'] for a in punkter if a.get('afvigelse') and abs(a['afvigelse']) > max(1.0, 0.01 * abs(a['endelig'] or 0))]


def forslag(kode, konti_2026, endelig_2026):
    """Institutionens tal i finanslovforslaget for 2027.

    type: ens     samme bevilling for 2026 i forslaget som i finansloven, så opgaverne er de samme
          flyttet opgaver er flyttet, og forslaget regner 2026 om
          samlet  institutionen er lagt sammen med en anden
          nedlagt institutionen findes ikke i forslaget
    """
    if kode in inst.FORSLAG_NEDLAGT:
        return {'type': 'nedlagt'}
    if kode in inst.FORSLAG_DEL_AF:
        ny = inst.FORSLAG_DEL_AF[kode]
        h = FFL.konto[ny]
        return {'type': 'samlet', 'konti': [ny], 'navn': h['navn'], 'ministerium': FFL.paragraf[ny[:2]], 'sammenMed': [ny],
                'b2026': r1(h['netto'][2]), 'f2027': r1(h['netto'][3])}
    if kode in inst.FORSLAG_SAMLET:
        ny, med = inst.FORSLAG_SAMLET[kode]
        h = FFL.konto[ny]
        assert abs(sum(FL[SIDSTE].konto[k]['v'][F] for k in med) - h['netto'][2]) < 0.15, f'{kode}: sammenlægningen går ikke op'
        return {'type': 'samlet', 'konti': [ny], 'navn': h['navn'], 'ministerium': FFL.paragraf[ny[:2]],
                'sammenMed': [k for k in med if k != kode], 'b2026': r1(h['netto'][2]), 'f2027': r1(h['netto'][3])}
    if kode in inst.FORSLAG_UNDERKONTO:
        konti = [inst.FORSLAG_UNDERKONTO[kode]]
    else:
        konti = inst.forslag_konti(konti_2026)
        assert konti, f'{kode}: findes ikke i forslaget'
    n = [sum(FFL.konto[k]['netto'][j] for k in konti) for j in range(7)]
    u = [sum(FFL.konto[k]['brutto'][j] for k in konti) for j in range(7)]
    return {'type': 'ens' if abs(n[2] - endelig_2026) < 0.25 else 'flyttet', 'konti': konti, 'ministerium': FFL.paragraf[konti[0][:2]],
            'b2026': r1(n[2]), 'b2026Udgifter': r1(u[2]), 'f2027': r1(n[3]), 'f2027Udgifter': r1(u[3]),
            'overslag': [[FORSLAG_AAR + 1 + j, r1(n[4 + j]), r1(u[4 + j])] for j in range(3)]}


def ansatte(S):
    """(årsværk og løn pr. kvartal, de samme tal pr. personalegruppe i det nyeste kvartal). S er {år: [konti]}."""
    nu = set(S[SIDSTE])
    kvartaler = []
    for p in LOEN_PERIODER:
        # Lønoverblik har allerede flyttet mange af de gamle tal til de nye kontonumre
        konti = nu if p.startswith(str(SIDSTE)) else nu.union(S.get(2024, []), S.get(2025, []))
        rk = [x for x in LOEN if x['periode'] == p and x['kode'] in konti]
        if rk:
            a = sum(x['aarsvaerk'] for x in rk)
            kvartaler.append([f'{p[:4]} K{p[6]}', r1(a), round(sum(x['aarsvaerk'] * x['loen'] for x in rk) / a)])
    grupper = collections.defaultdict(lambda: [0.0, 0.0])
    for x in LOEN:
        if x['periode'] == inst.LOEN_PERIODE and x['kode'] in nu:
            g = grupper[re.sub(r'^\d+\s*-\s*', '', x['gruppe']).strip().replace('Institutiions', 'Institutions')]
            g[0] += x['aarsvaerk']
            g[1] += x['aarsvaerk'] * x['loen']
    return kvartaler, sorted(([n, r1(a), round(b / a)] for n, (a, b) in grupper.items()), key=lambda t: -t[1])


def soegning(kode):
    """Søgeord og mønster, så siden selv kan hente det nyeste fra Folketinget. None, når navnet er for almindeligt."""
    ord_, moenster, versaler = inst.soegeord(kode)
    if not ord_:
        return None
    return {'ord': ord_, 'moenster': re.sub(r'\\([ \-&])', r'\1', moenster), 'versaler': versaler}


def byg_institution(kode, omtale):
    S = inst.konti(kode)
    punkter = beregn_aar(kode, S)
    nu = punkter[-1]
    fl = FL[SIDSTE]

    std = collections.Counter()
    for k in S[SIDSTE]:
        for s, v in fl.konto[k]['std'].items():
            if s != '74':
                std[s] += v[F]
    std = {s: r1(v) for s, v in std.items() if abs(v) > 0.04}
    udgift = sorted(([STANDARDKONTO[s], v] for s, v in std.items() if s not in INDTAEGT), key=lambda t: -t[1])

    # Andre konti i samme aktivitetsområde, som ikke er regnet med
    andre = []
    for q, h in fl.konto.items():
        if q[:4] == kode[:4] and q not in S[SIDSTE] and any(abs(x) > 0.04 for x in h['v'][1:3]):
            v, n = r1(h['v'][F]), h['navn']
            i_forslaget = FFL.konto.get(q)
            if i_forslaget and abs(i_forslaget['netto'][2] - v) < 0.15 and i_forslaget['navn'][:3].lower() == n[:3].lower():
                n = i_forslaget['navn']  # forslaget har det fulde navn, finanslovsfilen forkorter
            andre.append([q, n, v])

    z = forslag(kode, S[SIDSTE], nu['endelig'])
    m26 = ministerium(kode[:2])
    m = z.pop('ministerium', None) or f'{m26} (nedlagt)'
    dep = inst.er_departement(kode)
    navn = inst.NAVN.get(kode) or inst.kildenavn(kode)
    alias, note = inst.ANDET_NAVN.get(kode, ''), inst.NOTE.get(kode, '')
    if dep:
        navn = f'{m26 if kode in inst.FORSLAG_NEDLAGT else m}, departementet'
        if kode in inst.FORSLAG_NEDLAGT:
            note = f'Ministeriet findes ikke i finanslovforslaget for {FORSLAG_AAR}.'
        elif m != m26:
            alias, note = m26, f'Hed {m26} i finansloven for {SIDSTE}.'
    kvartaler, grupper = ansatte(S)
    return {
        'kode': kode, 'navn': navn, 'alias': alias, 'note': note, 'ministerium': m, 'ministerium2026': m26,
        'aar': punkter, 'forslag': z, 'udgifter': udgift, 'andreKonti': andre, 'flyttet': flyttede_aar(punkter),
        'indtaegtsdaekket': nu['udgifter'] > 1 and abs(nu['endelig']) < 0.1 * nu['udgifter'],  # lever næsten kun af egne indtægter
        'loen': kvartaler, 'grupper': grupper, 'departement': dep,
        'spoergsmaal': omtale.get(kode, 0), 'soeg': soegning(kode),
    }


def kontroller(I):
    """Regnskab over, hvor godt tallene passer sammen. Kendte tal, der ikke må ændre sig, kontrolleres enkeltvis.
    Returnerer (fejl, de tal siden Om tallene viser)."""
    fejl = [f'{x} har lønudgifter, men er hverken institution eller valgt fra i institutioner.py' for x in inst.glemte()]
    punkter = [a for r in I for a in r['aar']]
    kontrolleret = [a for a in punkter if a.get('afvigelse') is not None]
    paa_kronen = sum(a['afvigelse'] == 0 for a in kontrolleret)
    fulgt = sum('aendret' in a for a in punkter)
    print(f'{len(I)} institutioner, {sum(1 for r in I if r["flyttet"])} med flyttede opgaver, {sum(1 for r in I if not r["grupper"])} uden løntal for {SIDSTE}')
    flyttet = sum(bool(a.get('afvigelse')) and a['aar'] in r['flyttet'] for r in I for a in r['aar'])
    print(f'{len(kontrolleret)} institutionsår kan kontrolleres mod finansloven to år senere, {paa_kronen} stemmer på kronen, {flyttet} har flyttede opgaver')
    print(f'ændringen i årets løb kan regnes ud for {fulgt} af {sum(a["aar"] < SIDSTE for a in punkter)} institutionsår')
    print('forslaget for 2027:', dict(collections.Counter(r['forslag']['type'] for r in I)))
    if paa_kronen < 0.85 * len(kontrolleret):
        fejl.append('for få institutionsår stemmer')
    # Bevillingen for 2025 skal være den samme i finanslovsfilen og statsregnskabet
    afvig = [k for k, h in SR25.items() if abs(h['bevilling'] - (FL[2025].konto[k]['v'][F] if k in FL[2025].konto else 0)) > 0.15]
    print(f'bevilling 2025: {len(SR25) - len(afvig)} af {len(SR25)} konti er ens i finanslovsfilen og statsregnskabet (afviger: {", ".join(afvig)})')
    if len(afvig) > 5:
        fejl.append('for mange konti har forskellig bevilling i 2025')
    # Stikprøver læst i de trykte kilder
    by = {r['kode']: {a['aar']: a for a in r['aar']} for r in I}
    for kode, aar, felt, facit in (('113101', 2024, 'vedtaget', 4302.5), ('113101', 2025, 'endelig', 4842.5), ('113101', 2026, 'endelig', 5473.4),
                                   ('112301', 2026, 'endelig', 11151.8), ('112301', 2025, 'vedtaget', 12409.4)):
        if by[kode][aar].get(felt) != facit:
            fejl.append(f'{kode} {aar} {felt}: {by[kode][aar].get(felt)}, men {facit} i kilden')
    return fejl, {
        'institutionsaar': {'ens': paa_kronen, 'flyttet': flyttet, 'ialt': len(kontrolleret)},
        'bevilling2025': {'ens': len(SR25) - len(afvig), 'ialt': len(SR25)},
    }


def main():
    sti = UD / 'omtale.json'
    omtale = collections.Counter()
    if sti.exists():
        for x in json.loads(sti.read_text(encoding='utf-8'))['poster']:
            if x['type'] == 'spoergsmaal':
                omtale.update(x['institutioner'])
    I = [byg_institution(k, omtale) for k in inst.INSTITUTIONER]

    def raekkefoelge(r):
        z = r['forslag']
        konto = r['kode'] if z['type'] == 'nedlagt' else z['konti'][0]
        return 'nedlagt' in r['ministerium'], konto[:2], not r['departement'], konto

    I.sort(key=raekkefoelge)
    fejl, kontrol = kontroller(I)
    print('institutioner.json', skriv('institutioner.json', I, linjevis=True) // 1024, 'KB')
    flere_fejl, genfundet = byg_finanslov(I)
    fejl += flere_fejl + byg_loen(I)
    skriv('kontrol.json', {**kontrol, 'genfundet2027': genfundet})
    if fejl:
        print('\nFEJL:', *fejl, sep='\n  ')
        sys.exit(1)


if __name__ == '__main__':
    main()
