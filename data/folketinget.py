"""Henter de sager og spørgsmål i Folketinget, der nævner en institution, og gemmer dem i public/data/omtale.json.

    python3 data/folketinget.py           bruger det, der allerede er hentet i data/.hentet
    python3 data/folketinget.py --forfra  henter alt igen

Kilden er Folketingets åbne data (https://oda.ft.dk). Siden henter selv det nyeste oveni, når den bliver vist,
så filen behøver ikke at være dagsfrisk. Kør byg.py bagefter, så antallet af spørgsmål bliver talt med.
"""
import collections
import concurrent.futures as cf
import datetime
import hashlib
import json
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

import institutioner as inst
from kilder import UD

API = 'https://oda.ft.dk/api/'
GEMT = Path(__file__).resolve().parent / '.hentet'
FRA = '2025-10-07'  # første dag i den ældste af de tre samlinger
SAMLINGER = {165: '20251', 167: '20252', 168: '20261'}
NYESTE = 168

# Numre i Folketingets data
LOV, BESLUTNING, FORESPOERGSEL, AKTSTYKKE = 3, 5, 2, 8
SPOERGSMAAL, P20_SPOERGSMAAL, SVAR = 13, 16, 17
STILLER_ROLLER = (12, 6, 3)
SAGSTYPE = {LOV: 'lovforslag', BESLUTNING: 'beslutningsforslag', FORESPOERGSEL: 'forespoergsel', AKTSTYKKE: 'aktstykke'}

# Folketingets statusser i almindeligt sprog
STATUS = {
    '1. beh./Henvist til udvalg': 'Førstebehandlet, ligger i udvalg', '3.beh./Vedtaget': 'Vedtaget', '3. beh./Forkastet': 'Forkastet',
    '2. beh./Forkastet': 'Forkastet', '2. beh/Vedtaget': 'Vedtaget', '2. beh./Direkte til 3. beh.': 'Andenbehandlet',
    '1. (eneste) behandling/Vedtaget': 'Vedtaget', 'Eneste behandling/Vedtaget': 'Vedtaget', 'Delt': 'Delt i flere forslag',
    'Fremsat': 'Fremsat, ikke behandlet endnu',
}


def adresse(entitet, param):
    """(opslagets adresse, filen svaret gemmes i)"""
    url = API + urllib.parse.quote(entitet) + '?' + urllib.parse.urlencode({'$' + k: v for k, v in param.items()}, quote_via=urllib.parse.quote)
    return url, GEMT / (hashlib.sha1(url.encode()).hexdigest() + '.json')


def kald(entitet, **param):
    """Ét opslag. Svaret gemmes, så programmet kan køres igen uden at hente forfra."""
    url, fil = adresse(entitet, param)
    if fil.exists():
        return json.loads(fil.read_text(encoding='utf-8'))
    for forsoeg in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'Accept': 'application/json'}), timeout=90) as svar:
                d = json.loads(svar.read().decode('utf-8'))
            break
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
            if forsoeg == 4 or isinstance(e, urllib.error.HTTPError) and e.code == 400:
                raise RuntimeError(f'{entitet} {param}: {e}') from e
            time.sleep(2 * 2 ** forsoeg)
    fil.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
    return d


def alle_sider(entitet, **param):
    """Folketinget giver højst 100 rækker ad gangen."""
    foerste = kald(entitet, top=100, inlinecount='allpages', **param)
    rk, n = foerste['value'], int(foerste['odata.count'])
    for skip in range(100, n, 100):
        rk += kald(entitet, top=100, skip=skip, inlinecount='allpages', **param)['value']
    return rk


def parallelt(f, L):
    with cf.ThreadPoolExecutor(5) as ex:
        return list(ex.map(f, L))


def i_hold(L, n):
    return [L[i:i + n] for i in range(0, len(L), n)]


def eller(felt, ids):
    return '(' + ' or '.join(f'{felt} eq {i}' for i in ids) + ')'


# ---------- hentning

DOK_FELTER = ('id,titel,dato,typeid,spørgsmålsid,Fil/filurl,SagDokument/Sag/id,SagDokument/Sag/nummer,SagDokument/Sag/titelkort,'
              'SagDokument/Sag/statusid,SagDokument/Sag/periodeid,DokumentAktør/rolleid,DokumentAktør/Aktør/id,DokumentAktør/Aktør/navn')


def soeg(ord_):
    q = ord_.replace("'", "''")
    return alle_sider('Dokument', filter=f"(substringof('{q}',titel) or substringof('{q}',spørgsmålsordlyd)) and dato ge datetime'{FRA}' and offentlighedskode eq 'O'",
                      orderby='id', select='id,titel,dato,typeid,spørgsmålsordlyd,spørgsmålsid')


def dokumenter(ids):
    svar = parallelt(lambda b: kald('Dokument', filter=eller('id', b), expand='Fil,SagDokument/Sag,DokumentAktør/Aktør', select=DOK_FELTER, top=100)['value'],
                     i_hold(sorted(ids), 20))
    return {x['id']: x for r in svar for x in r}


def svar_paa(ids):
    svar = parallelt(lambda b: kald('Dokument', filter=f"typeid eq {SVAR} and {eller('spørgsmålsid', b)}", expand='Fil', select='id,titel,dato,typeid,spørgsmålsid,Fil', top=100)['value'],
                     i_hold(sorted(ids), 14))
    return [x for r in svar for x in r]


def hent_sager():
    def en(a):
        p, t = a
        ekstra = ',afstemningskonklusion,Sagstrin/titel,Sagstrin/dato' if t != AKTSTYKKE else ''
        return alle_sider('Sag', filter=f'periodeid eq {p} and typeid eq {t}', orderby='id', expand='Sagsstatus,Sagstrin' if ekstra else 'Sagsstatus',
                          select='id,typeid,periodeid,nummer,titel,titelkort,resume,paragrafnummer,opdateringsdato,Sagsstatus/status' + ekstra)
    return [x for r in parallelt(en, [(p, t) for p in SAMLINGER for t in SAGSTYPE]) for x in r]


def hent_partier(aktoerer):
    ud = {}
    for r in parallelt(lambda b: kald('Aktør', filter=eller('id', b), select='id,navn,biografi', top=100)['value'], i_hold(sorted(aktoerer), 15)):
        for p in r:
            m = re.search(r'<partyShortname>(.*?)</partyShortname>', p['biografi'] or '')
            ud[p['navn']] = m[1] if m else ''
    return ud


# ---------- tekst

def ren(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def emne(t):
    """'REU alm. del - svar på spm. 200 om opfølgning, fra justitsministeren' bliver til 'Opfølgning'."""
    t = re.sub(r'^[A-ZÆØÅ0-9]{2,5} alm\. del - ', '', ren(t))
    t = re.sub(r'^(foreløbigt |endeligt |supplerende )?svar på ', '', t, flags=re.I)
    t = re.sub(r'^((MFU|Samråds|Spm\./MFU|Ministersamråds)[- ]?)?\s*(spm\.?|spørgsmål)( nr\.)?(\s+[A-ZÆØÅ]{0,3}\s?\d+)?[,:]?\s*', '', t, flags=re.I)
    t = re.sub(r'^(om|:)[,:]?\s+', '', t, flags=re.I)
    t = re.sub(r',?\s*(til|fra) (den |det )?[a-zæøå,\- ]*(minister(en)?|udvalget)( og [a-zæøå,\- ]*ministeren)?\.?$', '', t).strip(' ,:;')
    t = re.sub(r'(?<!m\.v)(?<!mv)(?<!m\.m)(?<!mm)(?<!m\.fl)(?<!mfl)(?<!kr)\.$', '', t)
    return t[:1].upper() + t[1:]


def stillere(x):
    navne = []
    for rolle in STILLER_ROLLER:
        for a in x.get('DokumentAktør') or []:
            n = (a.get('Aktør') or {}).get('navn')
            if a['rolleid'] == rolle and n and n not in navne and not re.search(r'minister', n, re.I):
                navne.append(n)
        if navne:
            break
    personer = [n for n in navne if not re.search(r'udvalg', n, re.I)]
    return personer[:2] or (['Udvalget'] if navne else [])


def afstemning(sag):
    """{vedtaget, dato, for, imod, hverken} læst i sagens tekst om den afsluttende afstemning."""
    k = ren(sag.get('afstemningskonklusion'))
    vedtaget = True if re.search(r'er (enstemmigt )?vedtaget', k) else False if 'forkastet' in k else None
    tal = [re.search(rx + r' (\d+)', k) for rx in (r'For stemte', r'(?<!eller )imod stemte', r'hverken for eller imod stemte')]
    if vedtaget is None or not all(tal):
        return None
    datoer = [t['dato'][:10] for t in sag['Sagstrin'] if t['dato'] and re.match(r'3\. behandling|2\. \(sidste\)|Fortsættelse|Forhandling', t['titel'])]
    return {'vedtaget': vedtaget, 'dato': max(datoer) if datoer else sag['opdateringsdato'][:10], **{n: int(m[1]) for n, m in zip(('for', 'imod', 'hverken'), tal)}}


# ---------- samling

def main():
    if '--forfra' in sys.argv and GEMT.exists():
        shutil.rmtree(GEMT)
    GEMT.mkdir(exist_ok=True)
    start = time.time()

    ord_, moenster = {}, {}
    for k in inst.INSTITUTIONER:
        o, m, versaler = inst.soegeord(k)
        if m:
            ord_[k], moenster[k] = o, re.compile(m, 0 if versaler else re.I)
    unikke = sorted({o for L in ord_.values() for o in L})
    fund = dict(zip(unikke, parallelt(soeg, unikke)))
    print(f'{len(unikke)} søgeord, {round(time.time() - start)} s', flush=True)

    naevner = collections.defaultdict(set)  # {dokument: {institution}}
    fund_alle = {}
    for k, L in ord_.items():
        for x in (x for o in L for x in fund[o]):
            if moenster[k].search(f"{x['titel'] or ''} {x['spørgsmålsordlyd'] or ''}"):
                naevner[x['id']].add(k)
                fund_alle[x['id']] = x

    # Et spørgsmål og svaret på det er to dokumenter. De samles på spørgsmålets nummer.
    spoergsmaal = collections.defaultdict(set)
    for i, ks in naevner.items():
        x = fund_alle[i]
        if x['typeid'] in (SPOERGSMAAL, P20_SPOERGSMAAL) or x['typeid'] == SVAR:
            spoergsmaal[x['spørgsmålsid'] if x['typeid'] == SVAR and x['spørgsmålsid'] else i] |= ks
    D = dokumenter(set(naevner) | set(spoergsmaal))
    kendt_svar = {x['spørgsmålsid'] for x in D.values() if x['typeid'] == SVAR and x['spørgsmålsid']}
    svar = collections.defaultdict(list)
    for x in [x for x in D.values() if x['typeid'] == SVAR and x['spørgsmålsid']] + svar_paa(set(spoergsmaal) - kendt_svar):
        svar[x['spørgsmålsid']].append(x)
    print(f'{len(spoergsmaal)} spørgsmål, {round(time.time() - start)} s', flush=True)

    sager = hent_sager()
    statusnavn = {x['id']: x['status'] for x in alle_sider('Sagsstatus', select='id,status')}

    def svarstatus(x, sv, sag):
        if sv:
            return 'besvaret'
        if x and re.match(r'(?i)(minister)?samråd', x['titel']):
            return 'samraad'
        z = statusnavn.get(sag['statusid'], '') if sag else ''
        i_gang = sag and sag['periodeid'] == NYESTE
        if x and x['typeid'] == P20_SPOERGSMAAL:
            return 'mundtligt' if z.startswith('Besvaret') else 'trukket' if z == 'Tilbagetaget' else 'afventer' if i_gang else 'ubesvaret'
        return 'afventer' if (x or sv)['dato'] >= '2026-10-06' else 'ubesvaret'

    poster = []
    for q, ks in spoergsmaal.items():
        x = D.get(q) if D.get(q, {}).get('typeid') != SVAR else None
        sv = max(svar[q], key=lambda s: s['dato']) if svar.get(q) else (D.get(q) if x is None else None)
        y = x or sv
        kilder_ = [z for z in (sv, x) if z]
        sag = next((k['Sag'] for z in kilder_ for k in z.get('SagDokument') or [] if k.get('Sag')), None)
        url = next((f['filurl'] for z in kilder_ for f in z.get('Fil') or [] if f.get('filurl')), None)
        poster.append({'type': 'spoergsmaal', 'dok': q, 'dato': (sv or y)['dato'][:10], 'stillet': y['dato'][:10], 'emne': emne(y['titel']), 'svar': svarstatus(x, sv, sag),
                       'spoergere': (stillere(x) if x else []) or (stillere(sv) if sv else []), 'nr': (sag['nummer'] or sag['titelkort']) if sag else '',
                       'url': url, 'institutioner': sorted(ks)})
    for s in sager:
        tekst = ' '.join(str(s[f] or '') for f in ('titel', 'titelkort', 'resume'))
        ks = sorted(k for k, m in moenster.items() if m.search(tekst))
        if not ks and s['typeid'] != AKTSTYKKE:
            continue
        z = s['Sagsstatus']['status']
        p = {'type': SAGSTYPE[s['typeid']], 'dato': s['opdateringsdato'][:10], 'emne': emne(re.sub(r'^Aktstykke om ', '', s['titelkort'] or s['titel'])),
             'status': STATUS.get(z, z), 'nr': s['nummer'] or '', 'sag': s['id'], 'institutioner': ks}
        if s['typeid'] == AKTSTYKKE:
            p['paragraf'] = f"{s['paragrafnummer']:02d}"
        elif (v := afstemning(s)):
            p['afstemning'] = v
        poster.append(p)
    poster.sort(key=lambda r: (r['dato'], r['nr'], r['emne']), reverse=True)

    navne = {a['Aktør']['navn']: a['Aktør']['id'] for x in D.values() for a in x.get('DokumentAktør') or [] if a.get('Aktør')}
    spoergere = {n for p in poster for n in p.get('spoergere', []) if n != 'Udvalget'}
    partier = hent_partier({navne[n] for n in spoergere if n in navne})

    ud = {'hentet': datetime.date.today().isoformat(), 'fra': FRA,
          'medlemmer': {n: [navne.get(n), partier.get(n, '')] for n in sorted(spoergere)}}
    kort = lambda x: json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    tekst = kort(ud)[:-1] + ',"poster":[\n' + ',\n'.join(kort(p) for p in poster) + '\n]}\n'
    json.loads(tekst)
    UD.mkdir(parents=True, exist_ok=True)
    (UD / 'omtale.json').write_text(tekst, encoding='utf-8')
    print(dict(collections.Counter(p['type'] for p in poster)), len(tekst.encode()) // 1024, 'KB', round(time.time() - start), 's')
    print('uden link:', sum(1 for p in poster if p['type'] == 'spoergsmaal' and not p['url']), 'uden spørger:', sum(1 for p in poster if p['type'] == 'spoergsmaal' and not p['spoergere']),
          'uden parti:', [n for n, p in partier.items() if not p][:8])


if __name__ == '__main__':
    main()
