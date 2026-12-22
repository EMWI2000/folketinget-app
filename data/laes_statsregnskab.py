"""Læser Statsregnskabets budget- og regnskabsspecifikation (PDF) og gemmer alle hovedkonti som CSV.

Brug:
    pdftotext -layout specifikation.pdf specifikation.txt
    pdftotext -layout statsregnskab.pdf statsregnskab.txt
    python3 data/laes_statsregnskab.py specifikation.txt statsregnskab.txt 2025 data/kilder/statsregnskab-2025.csv

Den anden fil bruges kun til kontrol: forbruget på kontiene i hver paragraf skal svare til hovedoversigten.
Bevillingerne kontrolleres i byg.py mod Finanslovsdatabasens fil for samme år.
"""
import collections
import csv
import re
import sys

TAL = r'(?:-?\d{1,3}(?:\.\d{3})*,\d|-)'
RAEKKER = {
    'nettoudgiftsbevilling/-regnskab': 'netto', 'nettoindtægtsbevilling/-regnskab': 'nettoind',
    'udgiftsbevilling/-regnskab': 'udg', 'indtægtsbevilling/-regnskab': 'ind',
    'udgift': 'u', 'indtægt': 'i', 'årets resultat': 'res',
}
# Hovedoversigten skriver afdraget på statsgælden på en måde, som ikke kan læses maskinelt
FACIT_42 = -12963.3


def tal(s):
    return 0.0 if s == '-' else float(s.replace('.', '').replace(',', '.'))


def laes(sti):
    konti, cur, raekke, top = [], None, None, True
    tekst = open(sti, encoding='utf-8').read().replace('\u200b', '').replace('\x0c', '\n')
    for raa in tekst.split('\n'):
        s = re.sub(r'\s+', ' ', re.sub(r'\.{4,}', ' ', raa)).strip()
        if not s:
            continue
        m = re.match(r'^(\d\d)\.(\d\d)\.(\d\d)\. (.+)$', s)
        if m:
            kode = m[1] + m[2] + m[3]
            if cur is None or cur['kode'] != kode:
                t = re.search(r'\(([^()]*(?:bev|bunden|inst|anlæg)[^()]*)\)\s*$', m[4], re.I)
                navn = re.sub(r'\s*\([^()]*\)\s*$', '', m[4]) if t else m[4]
                cur = {'kode': kode, 'navn': navn, 'type': t[1] if t else '', 'v': {}}
                konti.append(cur)
                top = True
            raekke = None
            continue
        if cur is None:
            continue
        if re.match(r'^\d\d\. ', s):  # første underkonto: resten hører ikke til hovedkontoens egne linjer
            top, raekke = False, None
            continue
        n = re.search(rf'(?:^|\s)({TAL})\s+({TAL})$', s)
        t = (s[:n.start()] if n else s).strip().lower()
        if t in RAEKKER:
            raekke = RAEKKER[t]
        elif t:
            raekke = None
        if n and raekke and top and raekke not in cur['v']:
            cur['v'][raekke] = (tal(n[1]), tal(n[2]))
            raekke = None
    return konti


def netto(v):
    if 'netto' in v:
        return v['netto']
    if 'nettoind' in v:
        return tuple(-x for x in v['nettoind'])
    u, i = v.get('udg', (0.0, 0.0)), v.get('ind', (0.0, 0.0))
    return u[0] - i[0], u[1] - i[1]


def regnskab(v):
    """Forbruget er udgifter minus indtægter, også når kontoen har et over- eller underskud."""
    if 'u' in v:
        return v['u'][1] - v.get('i', (0, 0))[1]
    return netto(v)[1]


def hovedoversigt(sti):
    """{paragraf: beløbene i hovedoversigten}: først bevilling, så regnskab, fordelt på udgiftslofter."""
    side = next(s for s in open(sti, encoding='utf-8').read().replace('\u200b', '').split('\x0c')
                if '§ 1.' in s and '§ 36.' in s and 'I alt' in s and 'indtægter' in s.lower())
    s = re.sub(r'\s+', ' ', re.sub(r'\.{4,}', ' ', side)).split('Total')[0]
    return {m[1].zfill(2): [tal(x) for x in re.findall(r'-?\d{1,3}(?:\.\d{3})*,\d', m[2])]
            for m in re.finditer(r'§ (\d+)\. (.+?)(?= § \d+\.| I alt|$)', s)}


def main(spec, hoved, aar, ud):
    R = laes(spec)
    facit = hovedoversigt(hoved)
    S = collections.defaultdict(float)
    for h in R:
        S[h['kode'][:2]] += regnskab(h['v'])
    fejl = 0
    for p in sorted(S):
        t = facit.get(p, [])
        kol = t[len(t) // 2:] if p != '42' else [FACIT_42]  # anden halvdel af tallene er regnskabet
        # den sidste kolonne kan være indtægter, som skal trækkes fra
        mulige = [sum(kol), sum(kol[:-1]) - kol[-1]] if kol else [float('inf')]
        if min(abs(S[p] - m) for m in mulige) > 1.0:
            fejl += 1
            print(f'§ {p}: konti {S[p]:.1f}, hovedoversigt {[round(m, 1) for m in mulige]}')
    print(f'{len(R)} hovedkonti. Forbruget stemmer i {len(S) - fejl} af {len(S)} paragraffer (inden for 1 mio. kr.)')
    if fejl:
        sys.exit(1)
    with open(ud, 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f, delimiter=';', lineterminator='\n')
        w.writerow(['kode', 'navn', 'type', 'bevilling', 'regnskab', 'udgift', 'indtægt'])
        for h in R:
            v = h['v']
            u, i = v.get('u') or v.get('udg') or (0, 0), v.get('i') or v.get('ind') or (0, 0)
            w.writerow([h['kode'], h['navn'], h['type']] + [f'{x + 0.0:.1f}'.replace('-0.0', '0.0') for x in (netto(v)[0], regnskab(v), u[1], i[1])])
    print('skrevet til', ud)


if __name__ == '__main__':
    main(*sys.argv[1:5])
