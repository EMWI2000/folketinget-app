"""Læser Finansministeriets finanslovforslag (PDF) og gemmer alle konti som CSV.

Brug:
    pdftotext -layout forslag.pdf forslag.txt
    python3 data/laes_finanslovforslag.py forslag.txt 2027 data/kilder/finanslovforslag-2027.csv

PDF'en er på 3.500 sider og ligger ikke i projektet. CSV-filen er den, resten af beregningerne bruger.
Programmet stopper, hvis kontiene ikke summer til forslagets egne oversigter for hvert aktivitetsområde.
"""
import collections
import csv
import re
import sys

# Beløb i dansk format, eller en streg for nul
TAL = re.compile(r'(?<![\w,.])-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d(?!\d)|(?<=\s)-(?=\s|$)')
KONTO = re.compile(r'^\s?(\d\d)\.(\d\d)\.(\d\d)\.\s+(\S.*)$')
BUDGET = re.compile(r'^\s*Budget(?:oversigt|specifikation):?\s*$')
SLUT = re.compile(r'^\s*(?:Hovedformål|Bemærkninger|Virksomhedsstruktur|Særlige bevillingsbestemmelser|Videreførsel)')
UNDERKONTO = re.compile(r'^\s*\d\d\.\s*(?:\S|$)')
TYPE = re.compile(r'\(([^()]*(?:bev\.|Lovbunden|Statsvirksomhed|bevilling))\)')
KOLONNER = 7  # R(y-3), R(y-2), B(y-1), F(y), BO1-BO3


def tal(s):
    return 0.0 if s == '-' else float(s.replace('.', '').replace(',', '.'))


def laes_linjer(sti):
    tekst = open(sti, encoding='utf-8').read().replace('\x0c', '\n')
    tekst = re.sub('[\u00ad\u200b\u200c\u2060\ufeff]', '', tekst)  # bløde bindestreger og usynlige tegn
    return tekst.replace('\u2011', '-').replace('\u2010', '-').split('\n')


def placeret(linje):
    """Alle beløb på linjen med deres placering, så de kan samles på tværs af to linjer."""
    s = re.sub(r'\.{4,}', lambda m: ' ' * len(m[0]), linje) + ' '
    return [(m.end(), tal(m[0])) for m in TAL.finditer(' ' + s)]


def beloeb(linje):
    """De syv beløb på linjen, eller None."""
    v = placeret(linje)
    return [x for _, x in v] if len(v) == KOLONNER else None


def tekstdel(linje):
    s = re.sub(r'\.{4,}', '    ', linje).strip()
    return re.sub(r'\s+', ' ', TAL.sub('', re.sub(r'\s{3,}.*$', '', s))).strip(' -')


def raekker(linjer):
    """Budgettabellens rækker: {tekst: [7 beløb]}.

    I PDF'en står hver række som en linje med prikker og en linje med tekst. Beløbene kan stå på den ene,
    på den anden eller fordelt på begge, så de to linjer læses som et par.
    """
    R, ventende = {}, None  # ventende = (har tekst, tekst, beløb)
    for s in linjer:
        if not s.strip() or re.match(r'^\s*(Mio\. kr\.|R\s+R\s+B)', s):
            continue
        prikker, tekst, v = bool(re.search(r'\.{4,}', s)), tekstdel(s), placeret(s)
        if prikker and tekst or not prikker and len(v) == KOLONNER and not ventende:
            R.setdefault(tekst, [x for _, x in v])
            continue
        if ventende and ventende[0] != bool(tekst):
            navn, alle = ventende[1] or tekst, sorted(ventende[2] + v)
            if len(alle) == KOLONNER:
                R.setdefault(navn, [x for _, x in alle])
            ventende = None
        else:
            ventende = (bool(tekst), tekst, v)
    return R


def laes_konti(L):
    """{kode: {navn, type, raekker}} for alle hovedkonti. En konto uden bevillingslinjer får ingen rækker."""
    H = {}
    # En rigtig overskrift står efter en tom linje. Ellers er det en henvisning midt i teksten.
    hoveder = [i for i, s in enumerate(L) if KONTO.match(s) and not L[i - 1].strip()]
    for n, i in enumerate(hoveder):
        slut = hoveder[n + 1] if n + 1 < len(hoveder) else len(L)
        b = next((j for j in range(i + 1, slut) if BUDGET.match(L[j])), None)
        if b is None:
            continue
        m = KONTO.match(L[i])
        kode, navn, j = m[1] + m[2] + m[3], m[4].strip(), i + 1
        while j < min(i + 4, b) and L[j].strip() and not L[j].startswith('  '):
            navn += ' ' + L[j].strip()
            j += 1
        type_ = TYPE.search(navn)
        tabel = []
        for s in L[b + 1:slut]:
            if SLUT.match(s) or UNDERKONTO.match(s):
                break
            tabel.append(s)
        navn = re.split(r',? CVR-nr\.', navn)[0]
        navn = re.split(r'\s*\((?:tekstanm|Driftsbev|Reservationsbev|Anlægsbev|Lovbunden|Statsvirksomhed|Selvejebev)', navn)[0].strip()
        if not re.search(r'\b(m\.?v|m\.?m|m\.?fl)\.$', navn):
            navn = navn.rstrip(' .')
        H.setdefault(kode, {'navn': navn,
                            'type': type_[1] if type_ else '', 'raekker': raekker(tabel)})
    return H


def netto(h):
    r = h['raekker']
    if 'Nettoudgiftsbevilling' in r:
        return r['Nettoudgiftsbevilling']
    if 'Nettoindtægtsbevilling' in r:
        return [-x for x in r['Nettoindtægtsbevilling']]
    nul = [0.0] * KOLONNER
    return [u - i for u, i in zip(r.get('Udgiftsbevilling', nul), r.get('Indtægtsbevilling', nul))]


def brutto(h):
    r = h['raekker']
    return r.get('Udgift') or r.get('Udgiftsbevilling') or [0.0] * KOLONNER


def nettotal(h):
    """Forslagets oversigter regner udgifter minus indtægter, altså uden 'Årets resultat'."""
    r = h['raekker']
    if 'Udgift' in r and 'Indtægt' in r:
        return [u - i for u, i in zip(r['Udgift'], r['Indtægt'])]
    return netto(h)


def specifikation(L):
    """{aktivitetsområde (4 cifre): [7 nettobeløb]} fra hver paragrafs egen 'Specifikation af nettotal'.

    En paragraf har én tabel for hvert udgiftsloft og én for indtægtsbudgettet, hvor fortegnet er omvendt.
    """
    R = collections.defaultdict(lambda: [0.0] * KOLONNER)
    fortegn = 1
    for i, s in enumerate(L):
        if re.match(r'^\s*(Udgifter (under|uden)|Indtægtsbudget).*:\s*$', s):
            fortegn = -1 if 'Indtægtsbudget' in s else 1
        if not s.startswith('Specifikation af nettotal'):
            continue
        kode = None
        for t in L[i + 1:i + 400]:
            if re.match(r'^\s*(Artsoversigt|Standardkontooversigt|Udgifter (under|uden)|Indtægtsbudget|A\. Oversigter|B\. Bevillinger)', t):
                break
            m = re.match(r'^\s*(\d\d)\.(\d\d)\.(?!\d)', t)
            kode = m[1] + m[2] if m else kode
            v = beloeb(re.sub(r'^\s*\d\d\.\d\d\.', ' ', t))
            if kode and v:
                R[kode] = [x + fortegn * y for x, y in zip(R[kode], v)]
                kode = None
    return dict(R)


def udgiftsbudget(L):
    """{aktivitetsområde: [B, F, BO1, BO2, BO3]} fra den samlede oversigt bagerst i forslaget."""
    i = next(i for i, s in enumerate(L) if s.startswith('Oversigt over udgiftsbudgettet'))
    R, kode = {}, None
    for s in L[i + 1:]:
        if s.startswith('Om finanslovforslagets opbygning') or s.startswith('Tabel 1'):
            break
        m = re.match(r'^\s*(\d\d)\.(\d\d)\.(?!\d)', s)
        kode = m[1] + m[2] if m else kode
        v = [x for _, x in placeret(re.sub(r'^\s*\d\d\.\d\d\.', ' ', s))]
        if kode and len(v) == 5:
            R.setdefault(kode, v)
            kode = None
    return R


def paragraffer(L):
    """{paragraf: navn} fra indholdsfortegnelsen forrest."""
    R = {}
    for s in L[:120]:
        m = re.match(r'^§ (\d{1,2})\. (.+?)\s*$', s)
        if m:
            R.setdefault(m[1].zfill(2), m[2])
    return R


def omraadenavne(L):
    """{aktivitetsområde: navn} fra overskrifterne i anmærkningerne."""
    R = {}
    for i, s in enumerate(L):
        m = re.match(r'^(\d\d)\.(\d\d)\.\s+([A-ZÆØÅ][^.].*?)\s*$', s)
        if m and not L[i - 1].strip():
            navn = m[3]
            if L[i + 1].strip() and not L[i + 1].startswith(' ') and not L[i + 1].startswith(m[1]):
                navn += ' ' + L[i + 1].strip()
            R[m[1] + m[2]] = navn
    return R


def underkonto(L, hoved, nr):
    """De syv beløb for én underkonto, fx Døvefilm, der ligger på en konto med flere tilskud."""
    i = next(i for i, s in enumerate(L) if s.startswith(hoved) and any(BUDGET.match(t) for t in L[i:i + 80]))
    j = next(j for j in range(i, len(L)) if re.match(rf'^\s*{nr}\. \S', L[j]))
    return re.sub(r'^\s*\d\d\.\s*', '', L[j]).strip(), raekker(L[j + 1:j + 6])['Udgift']


def main(tekst, aar, ud):
    aar = int(aar)
    L = laes_linjer(tekst)
    H, P, O = laes_konti(L), paragraffer(L), omraadenavne(L)

    omraade = collections.defaultdict(lambda: [0.0] * KOLONNER)
    netto_omraade = collections.defaultdict(lambda: [0.0] * KOLONNER)
    for k, h in H.items():
        for j, (x, y) in enumerate(zip(nettotal(h), netto(h))):
            omraade[k[:4]][j] += x
            netto_omraade[k[:4]][j] += y
    foran, bagerst = specifikation(L), udgiftsbudget(L)

    def ens(a, b):
        return a is not None and all(abs(x - y) <= 0.35 for x, y in zip(a, b))

    fejl = [q for q in sorted(set(foran) | set(bagerst))
            if not any(ens(f, s[q][2:]) for s in (omraade, netto_omraade)
                       for f in (foran[q][2:] if q in foran else None, bagerst.get(q)))]
    print(f'{len(H)} hovedkonti i {len(P)} paragraffer')
    print(f'{len(set(foran) | set(bagerst)) - len(fejl)} aktivitetsområder stemmer med forslagets oversigter, {len(fejl)} gør ikke')
    for q in fejl:
        print('  ', q, 'forrest', foran.get(q), 'bagerst', bagerst.get(q), 'konti', [round(x, 1) for x in omraade[q]])
    i = next(i for i, s in enumerate(L) if s.startswith('Hovedoversigt over statsbudgettet'))
    officielt = next(placeret(s)[-1][1] for s in L[i:i + 140] if re.match(r'^Drifts-,\s+anlægs- og udlånsbudget', s))
    overskud = -sum(nettotal(h)[3] for k, h in H.items() if int(k[:2]) <= 38)
    print(f'drifts-, anlægs- og udlånsbudgettet: {overskud:.1f} i kontiene, {officielt:.1f} i hovedoversigten')
    # Oversigten forrest udelader to indtægter (22,1 på 07.16.04 og 16,9 på 27.21.05), som er med i oversigten bagerst
    if fejl or abs(overskud - 39.0 - officielt) > 1:
        sys.exit(1)

    with open(ud, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f, delimiter=';', lineterminator='\n')
        kol = [f'R{aar - 3}', f'R{aar - 2}', f'B{aar - 1}', f'F{aar}', f'BO{aar + 1}', f'BO{aar + 2}', f'BO{aar + 3}']
        w.writerow(['kode', 'navn', 'type'] + kol + ['udgift_' + k for k in kol])
        rk = lambda v: [f'{x + 0.0:.1f}'.replace('-0.0', '0.0') for x in v]
        for p in sorted(P):
            w.writerow([p, P[p], 'paragraf'] + [''] * 14)
            for q in sorted({k[:4] for k in H if k[:2] == p}):
                w.writerow([q, O.get(q, ''), 'aktivitetsområde'] + [''] * 14)
                for k in sorted(k for k in H if k[:4] == q):
                    h = H[k]
                    w.writerow([k, h['navn'], h['type']] + rk(netto(h)) + rk(brutto(h)))
                    for nr in UNDER.get(k, []):
                        navn, v = underkonto(L, f'{k[:2]}.{k[2:4]}.{k[4:]}.', nr)
                        w.writerow([k + nr, navn, 'underkonto'] + rk(v) + rk(v))
    print('skrevet til', ud)


# Underkonti, der er institutioner i sig selv
UNDER = {'156473': ['70']}

if __name__ == '__main__':
    main(*sys.argv[1:4])
