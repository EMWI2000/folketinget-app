"""Alle finanslovens konti som tidsserier: public/data/finanslov.json og public/data/konti/PARAGRAF.json.

Kontonumre genbruges, når ministerier laves om. Derfor følges en konto bagud i tid med tre krav:
    1. samme nummer og samme navn, eller
    2. samme nummer og nyt navn, når finansloven to år senere gentager beløbet på kronen, eller
    3. nyt nummer og samme navn, når navnet kun findes ét sted, og finansloven to år senere passer.
Kan ingen af delene lade sig gøre, stopper serien dér.
"""
import collections

import institutioner as inst
from kilder import BEV, F, FFL, FL, FOERSTE, FORSLAG_AAR, INDTAEGT, REGN, RG, SIDSTE, SR25, STANDARDKONTO, R, fil, r1, skriv

AAR = list(range(FOERSTE, SIDSTE + 1))

# Hovedoversigt over statsbudgettet i finanslovforslaget for 2027 (mio. kr.). laes_finanslovforslag.py kontrollerer,
# at overskuddet passer med summen af kontiene.
HOVEDTAL_2027 = {'udgifter': 338791.3 + 348131.6 + 371884.2, 'indtaegter': 1091306.2, 'overskud': 32499.1}


def endelig(kode, y):
    if y in FL:
        h = FL[y].konto.get(kode)
        return h and h['v'][F]
    h = RG[y].konto.get(kode)
    return h and h['v'][BEV]


def forbrug(kode, y):
    if y in RG:
        h = RG[y].konto.get(kode)
        return h and h['v'][REGN]
    return SR25[kode]['regnskab'] if y == 2025 and kode in SR25 else None


def omregnet_passer(kode_senere, kode, y):
    """Gentager finansloven for år y+2 beløbet for år y? None, hvis det ikke kan undersøges."""
    if y + 2 not in FL or not kode_senere or kode_senere not in FL[y + 2].konto:
        return None
    r = FL[y + 2].konto[kode_senere]['v'][R]
    mulige = [x for x in (endelig(kode, y), forbrug(kode, y)) if x is not None]
    return any(abs(r - x) <= max(0.15, 0.002 * abs(x)) for x in mulige)


def find_kaeder():
    """Fordeler alle (konto, år) på kæder. Hver kæde er {år: konto}, nyeste først."""
    brugt, kaeder = set(), []
    navne = {y: collections.defaultdict(list) for y in AAR}
    for y in AAR:
        for k, h in fil(y).konto.items():
            navne[y][inst.norm(h['navn'])[:14]].append(k)
    for slut in reversed(AAR):
        for kode in sorted(fil(slut).konto):
            if (kode, slut) in brugt:
                continue
            K = {slut: kode}
            brugt.add((kode, slut))
            navn = fil(slut).konto[kode]['navn']
            for y in range(slut - 1, FOERSTE - 1, -1):
                foer, konti = K[y + 1], fil(y).konto
                senere = K.get(y + 2)
                fundet = None
                if foer in konti and (foer, y) not in brugt:
                    if inst.ens_navn(konti[foer]['navn'], navn) or (foer, y) in inst.OMDOEBT:
                        fundet = foer
                    elif abs(endelig(foer, y) or 0) > 1 and omregnet_passer(senere, foer, y):
                        fundet = foer
                if not fundet and len(inst.norm(navn)) > 8 and inst.norm(navn) != 'reserverogbudgetregulering':
                    andre = [q for q in navne[y][inst.norm(navn)[:14]] if q != foer and (q, y) not in brugt and inst.ens_navn(konti[q]['navn'], navn) and inst.stoerrelse(q, y) > 0]
                    if len(andre) == 1 and omregnet_passer(senere, andre[0], y) is not False:
                        # Det nye nummer må ikke allerede have været i brug samme år til noget andet med samme navn
                        fundet = andre[0]
                if not fundet:
                    break
                K[y] = fundet
                brugt.add((fundet, y))
                navn = konti[fundet]['navn']
            kaeder.append(K)
    return kaeder


def par_med_forslaget(kaeder, kendte):
    """{nr. på kæde: konto i forslaget for 2027}. Navn og beløb for 2026 skal passe, når numrene er ændret.

    kendte er de par, der allerede er fundet for institutionerne: {konto i 2026: konto i forslaget}.
    """
    nu = {i: K[SIDSTE] for i, K in enumerate(kaeder) if SIDSTE in K}
    ledige, par = set(k for k in FFL.konto if len(k) == 6), {}

    def b26(k):
        return FFL.konto[k]['netto'][2]

    def tag(i, k):
        par[i] = k
        ledige.discard(k)

    for i, k in nu.items():
        if k in kendte:
            tag(i, kendte[k])
    for i, k in nu.items():  # samme nummer og samme navn
        if i not in par and k in ledige and inst.ens_navn(FFL.konto[k]['navn'], FL[SIDSTE].konto[k]['navn']):
            tag(i, k)
    efter_navn = collections.defaultdict(list)
    for k in FFL.konto:
        if len(k) == 6:
            efter_navn[inst.norm(FFL.konto[k]['navn'])[:14]].append(k)
    for i, k in nu.items():  # nyt nummer, samme navn og samme beløb
        if i in par:
            continue
        h = FL[SIDSTE].konto[k]
        q = [x for x in efter_navn[inst.norm(h['navn'])[:14]] if x in ledige and inst.ens_navn(FFL.konto[x]['navn'], h['navn'])]
        ens = [x for x in q if abs(b26(x) - h['v'][F]) < 0.15]
        if len(ens) == 1 and abs(h['v'][F]) > 0.04:
            tag(i, ens[0])
        elif len(q) == 1 and len(inst.norm(h['navn'])) > 8:
            tag(i, q[0])
    for i, k in nu.items():  # samme nummer, nyt navn og samme beløb
        if i not in par and k in ledige and abs(b26(k)) > 1 and abs(b26(k) - FL[SIDSTE].konto[k]['v'][F]) < 0.15:
            tag(i, k)
    return par, sorted(ledige)


def forslag_for(kode, endelig_2026):
    n, u = FFL.konto[kode]['netto'], FFL.konto[kode]['brutto']
    return {'type': 'ens' if endelig_2026 is not None and abs(n[2] - endelig_2026) < 0.25 else 'flyttet' if endelig_2026 is not None else 'ny',
            'konti': [kode], 'b2026': r1(n[2]), 'b2026Udgifter': r1(u[2]), 'f2027': r1(n[3]), 'f2027Udgifter': r1(u[3]),
            'overslag': [[FORSLAG_AAR + 1 + j, r1(n[4 + j]), r1(u[4 + j])] for j in range(3)]}


def underkonti(K):
    """[[nr, navn, {år: endelig bevilling}]], samlet på nummer og navn."""
    rk = {}
    for y in sorted(K):
        for kode, u in (fil(y).konto.get(K[y]) or {'under': {}})['under'].items():
            v = u['v'][F] if y in FL else u['v'][BEV]
            navn = next((n for (nr, n) in rk if nr == kode[6:] and inst.ens_navn(n, u['navn'])), u['navn'])
            if abs(v) > 0.04:
                rk.setdefault((kode[6:], navn), {})[y] = r1(v)
    return [[nr, navn, v] for (nr, navn), v in sorted(rk.items(), key=lambda t: (t[0][0], -max(t[1])))]


def standardkonti(K):
    """{standardkonto: {år: [bevilling, forbrug]}} med udgifter positive og indtægter negative."""
    rk = collections.defaultdict(dict)
    for y in sorted(K):
        a = fil(y).konto.get(K[y])
        b = RG[y].konto.get(K[y]) if y in RG else None
        kol = F if y in FL else BEV
        for s in sorted(set(a['std'] if a else ()) | set(b['std'] if b else ())):
            x = r1(a['std'][s][kol]) if a and s in a['std'] else 0.0
            z = r1(b['std'][s][REGN]) if b and s in b['std'] else (0.0 if b else None)
            if s != '74' and (abs(x) > 0.04 or abs(z or 0) > 0.04):
                rk[s][y] = [x, z]
    return dict(rk)


def byg_finanslov(institutioner):
    from byg import beregn_aar, flyttede_aar  # byg.py bruger dette modul, så importen må vente

    kaeder = find_kaeder()
    kendte = {a: b for r in institutioner if r['forslag']['type'] in ('ens', 'flyttet') and r['kode'] not in inst.FORSLAG_UNDERKONTO
              for a, b in zip(r['aar'][-1]['konti'], r['forslag']['konti'])}
    par, nye = par_med_forslaget(kaeder, kendte)
    institution = {k: r['kode'] for r in institutioner for k in r['aar'][-1]['konti']}

    oversigt, detaljer, fejl = [], collections.defaultdict(list), []
    set_id = set()
    for i, K in enumerate(kaeder):
        slut = max(K)
        kode = K[slut]
        punkter = beregn_aar('', {y: [k] for y, k in K.items()})
        z = forslag_for(par[i], punkter[-1]['endelig']) if i in par else None
        if not any(abs(a.get(x) or 0) > 0.04 for a in punkter for x in ('endelig', 'forbrug', 'vedtaget', 'udgifter')) and not (z and any(abs(z[x]) > 0.04 for x in ('b2026', 'f2027'))):
            continue  # kontoen har aldrig haft et beløb i perioden
        ident = kode if slut == SIDSTE else f'{kode}-{slut}'
        assert ident not in set_id, ident
        set_id.add(ident)
        navn = fil(slut).konto[kode]['navn']
        if z and inst.ens_navn(FFL.konto[par[i]]['navn'], navn):
            navn = FFL.konto[par[i]]['navn']  # forslaget har det fulde navn, finanslovsfilerne forkorter
        type_ = FFL.konto[par[i]]['type'] if z else SR25.get(kode, {}).get('type', '') if 2025 in K and K[2025] == kode else ''
        fl = flyttede_aar(punkter)
        o = {'id': ident, 'navn': navn, 'kode': kode, 'slut': slut,
             'endelig': [next((a['endelig'] for a in punkter if a['aar'] == y), None) for y in AAR],
             'forbrug': [next((a.get('forbrug') for a in punkter if a['aar'] == y), None) for y in AAR[:-1]]}
        andre = {str(y): k for y, k in K.items() if k != kode}
        if andre:
            o['andreKoder'] = andre
        if z:
            o['forslag'] = [z['konti'][0], z['b2026'], z['f2027']]
        if slut == SIDSTE and kode in institution:
            o['institution'] = institution[kode]
        oversigt.append(o)
        d = {'id': ident, 'navn': navn, 'type': type_, 'aar': punkter, 'flyttet': fl, 'under': underkonti(K), 'standard': standardkonti(K)}
        if z:
            d['forslag'] = z
        for a in d['aar']:  # felter, der gentager et andet tal, udelades
            for x, y in (('vedtagetUdgifter', 'vedtaget'), ('forbrugUdgifter', 'forbrug')):
                if x in a and a[x] == a.get(y):
                    del a[x]
        detaljer[kode[:2]].append(d)
    for k in nye:  # konti, der først findes i forslaget
        z = forslag_for(k, None)
        if all(abs(x) < 0.05 for x in [z['b2026'], z['f2027'], z['f2027Udgifter']] + [b for o in z['overslag'] for b in o[1:]]):
            continue
        ident = f'{k}-{FORSLAG_AAR}'
        oversigt.append({'id': ident, 'navn': FFL.konto[k]['navn'], 'kode': k, 'slut': FORSLAG_AAR, 'endelig': [None] * len(AAR),
                         'forbrug': [None] * (len(AAR) - 1), 'forslag': [k, z['b2026'], z['f2027']]})
        detaljer[k[:2]].append({'id': ident, 'navn': FFL.konto[k]['navn'], 'type': FFL.konto[k]['type'], 'aar': [], 'flyttet': [],
                                'under': [], 'standard': {}, 'forslag': z})

    # Kontrol: summen af kæderne skal være den samme som summen i kildefilerne for hvert år
    for j, y in enumerate(AAR):
        kilde = sum((h['v'][F] if y in FL else h['v'][BEV]) for h in fil(y).konto.values())
        mine = sum(o['endelig'][j] or 0 for o in oversigt)
        if abs(kilde - mine) > 1:
            fejl.append(f'finansloven {y}: konti summer til {mine:.1f}, kilden til {kilde:.1f}')
    kilde = [sum(h['netto'][j] for k, h in FFL.konto.items() if len(k) == 6) for j in (2, 3)]
    mine = [sum(o['forslag'][j] for o in oversigt if 'forslag' in o) for j in (1, 2)]
    if any(abs(a - b) > 1 for a, b in zip(kilde, mine)):
        fejl.append(f'forslaget: konti summer til {mine}, kilden til {kilde}')
    def sum_paragraf(y):
        S = collections.defaultdict(lambda: [0.0, 0.0])
        for k, h in fil(y).konto.items():
            S[k[:2]][0] += h['v'][F] if y in FL else h['v'][BEV]
            S[k[:2]][1] += forbrug(k, y) or 0
        return {p: [r1(a), r1(b) if y < SIDSTE else None] for p, (a, b) in sorted(S.items())}

    sum_2027 = collections.defaultdict(lambda: [0.0, 0.0])
    for k, h in FFL.konto.items():
        if len(k) == 6:
            sum_2027[k[:2]][0] += h['netto'][2]
            sum_2027[k[:2]][1] += h['netto'][3]
    brugte = {str(y): {k[:4] for k in fil(y).konto} for y in AAR}
    ud = {
        'aar': AAR + [FORSLAG_AAR],
        'hovedtal': {k: r1(v) for k, v in HOVEDTAL_2027.items()},
        'standardkonti': STANDARDKONTO,
        'indtaegtskonti': sorted(INDTAEGT),
        'paragraffer': {**{str(y): fil(y).paragraf for y in AAR}, str(FORSLAG_AAR): FFL.paragraf},
        'omraader': {**{str(y): {k: n for k, n in fil(y).omraade.items() if k in brugte[str(y)]} for y in AAR}, str(FORSLAG_AAR): FFL.omraade},
        'summer': {**{str(y): sum_paragraf(y) for y in AAR}, str(FORSLAG_AAR): {p: [r1(a), r1(b)] for p, (a, b) in sorted(sum_2027.items())}},
        'konti': sorted(oversigt, key=lambda o: (o['kode'], -o['slut'])),
    }
    i_2026 = sum(SIDSTE in K for K in kaeder)
    print(f'{len(oversigt)} konti i alt, {len(par)} af {i_2026} konti i finansloven for 2026 er genfundet i forslaget for 2027')
    foelges = [K for K in kaeder if SIDSTE in K and inst.stoerrelse(K[SIDSTE], SIDSTE) > 0]
    print(f'{sum(1 for K in foelges if FOERSTE in K)} af {len(foelges)} konti i 2026 kan følges tilbage til 2020, {sum(1 for K in foelges if len(set(K.values())) > 1)} har skiftet nummer')
    print('finanslov.json', skriv('finanslov.json', ud) // 1024, 'KB')
    ialt = sum(skriv(f'konti/{p}.json', sorted(L, key=lambda d: d['id']), linjevis=True) for p, L in detaljer.items())
    print(f'konti/*.json {ialt // 1024} KB i {len(detaljer)} filer')
    return fejl, {'ens': len(par), 'ialt': i_2026}
