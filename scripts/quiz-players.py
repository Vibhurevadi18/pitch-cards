"""Builds src/data/players.json for Snow Goals: every footballer with 30+ Wikipedia editions, plus everyone in our roster.
usage: python3 scripts/quiz-players.py   (reads Wikidata, CC0, through the QLever mirror; needs nothing installed)"""
import json, re, unicodedata, urllib.parse, urllib.request
from collections import defaultdict

PFX = "".join(f"PREFIX {k}: <{v}> " for k, v in {
    "wd": "http://www.wikidata.org/entity/", "wdt": "http://www.wikidata.org/prop/direct/",
    "wikibase": "http://wikiba.se/ontology#", "rdfs": "http://www.w3.org/2000/01/rdf-schema#"}.items())
# any rank of occupation: a player who became a manager still counts
BASE = "?p <http://www.wikidata.org/prop/P106>/<http://www.wikidata.org/prop/statement/P106> wd:Q937857 . ?p wikibase:sitelinks ?n . FILTER(?n >= 30) "
def ask(sel, body):
    req = urllib.request.Request("https://qlever.dev/api/wikidata",
        data=urllib.parse.urlencode({"query": f"{PFX} SELECT {sel} WHERE {{ {BASE} {body} }}"}).encode(),
        headers={"User-Agent": "FootballQuizData/1.0", "Accept": "application/sparql-results+json"})
    rows = json.load(urllib.request.urlopen(req, timeout=55))["results"]["bindings"]
    return [[r[v[1:]]["value"].split("/entity/")[-1] for v in sel.split() if v != "DISTINCT"] for r in rows]
# a name that is the same everywhere is filed under "mul", with no English one
EN = '. BIND(lang(?l) AS ?g) FILTER(?g="en" || ?g="mul")'
def named(sel, body):
    """Rows of (…, label), one label per thing: English where there is one."""
    best = {}
    for *k, l, g in ask(f"DISTINCT {sel} ?l ?g", body + " rdfs:label ?l " + EN):
        if tuple(k) not in best or g == "en": best[tuple(k)] = l
    return [(*k, l) for k, l in best.items()]
people = {p: (l, int(n)) for p, n, l in named("?p ?n", "?p")}
teams = named("?p ?t", "?p wdt:P54|<http://www.wikidata.org/prop/P54>/<http://www.wikidata.org/prop/statement/P54> ?t . ?t")
sport = named("?p ?c", "?p wdt:P1532 ?c . ?c")
passport = named("?p ?c", "?p wdt:P27 ?c . ?c")
posts = named("?p ?c", "?p wdt:P413 ?c . ?c")
born = {p: b[:4] for p, b in ask("?p ?b", "?p wdt:P569 ?b") if b[:4].isdigit()}
women = {p for p, in ask("?p", "?p wdt:P21 wd:Q6581072")}
ballon = {p for p, in ask("?p", "?p wdt:P166 wd:Q166177")}

def norm(s):
    for a, b in {"ø": "o", "Ø": "O", "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ß": "ss", "ı": "i", "æ": "ae", "Æ": "AE"}.items(): s = s.replace(a, b)
    s = unicodedata.normalize("NFD", s)
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", "", "".join(c for c in s if not unicodedata.combining(c)).lower())).strip()
LAND = {"United States": "USA", "United States of America": "USA", "Republic of Ireland": "Ireland", "Türkiye": "Turkey", "Czech Republic": "Czechia",
        "Côte d'Ivoire": "Ivory Coast", "Bosnia and Herzegovina": "Bosnia", "Democratic Republic of the Congo": "DR Congo",
        "Kingdom of the Netherlands": "Netherlands", "Kingdom of Denmark": "Denmark", "The Gambia": "Gambia"}
# our name for a club, where plain tidying of Wikidata's does not give it
CLUB = {"Inter Milan": "Inter", "Bayer 04 Leverkusen": "Bayer Leverkusen", "Parma Calcio 1913": "Parma", "Clube de Regatas do Flamengo": "Flamengo",
        "Club Atlético River Plate": "River Plate", "Club Atlético Boca Juniors": "Boca Juniors", "Olympique de Marseille": "Marseille", "Olympique Lyonnais": "Lyon",
        "Fenerbahçe Istanbul": "Fenerbahçe", "AC Milan": "AC Milan", "Wolverhampton Wanderers F.C.": "Wolves", "Brighton & Hove Albion F.C.": "Brighton",
        "Sporting Clube de Portugal": "Sporting CP", "Sporting CP": "Sporting CP", "RB Leipzig": "RB Leipzig", "Real Betis Balompié": "Real Betis", "FC Internazionale Milano": "Inter",
        "Paris Saint-Germain Football Club": "Paris Saint-Germain", "Tottenham Hotspur F.C.": "Tottenham Hotspur", "Inter Miami CF": "Inter Miami", "Al-Nassr FC": "Al Nassr",
        "Al-Hilal SFC": "Al Hilal", "Al-Ittihad Club": "Al Ittihad", "Real Madrid Club de Fútbol": "Real Madrid", "Lille OSC": "Lille", "Los Angeles Galaxy": "LA Galaxy", "Hamburger SV": "Hamburg", "RCD Espanyol de Barcelona": "Espanyol", "Udinese Calcio": "Udinese", "S.C. Corinthians Paulista": "Corinthians", "RC Celta de Vigo": "Celta Vigo", "Feyenoord Rotterdam": "Feyenoord", "1. FC Köln": "1. FC Köln", "VfB Stuttgart": "VfB Stuttgart", "Beşiktaş J.K.": "Beşiktaş", "Bologna F.C. 1909": "Bologna", "Club Brugge K.V.": "Club Brugge", "R.S.C. Anderlecht": "Anderlecht", "Stade Rennais F.C.": "Rennes", "Stade Rennais FC": "Rennes", "Sociedade Esportiva Palmeiras": "Palmeiras", "Grêmio FBPA": "Grêmio", "S.C. Internacional": "Internacional", "Clube Atlético Mineiro": "Atlético Mineiro", "Deportivo de A Coruña": "Deportivo La Coruña", "Real Club Deportivo de La Coruña": "Deportivo La Coruña", "GNK Dinamo Zagreb": "Dinamo Zagreb", "Crvena zvezda": "Red Star Belgrade", "Girondins de Bordeaux": "Bordeaux", "FC Girondins de Bordeaux": "Bordeaux", "FC Tokyo": "FC Tokyo", "TSG 1899 Hoffenheim": "Hoffenheim"}
AFFIX = r"F\.C\.|A\.F\.C\.|C\.F\.|S\.K\.|S\.L\.|U\.C\.|U\.S\.|A\.C\.|FC|CF|AFC|AS|SS|SSC|ACF|SV|VfB|VfL|SK|SC|BC|CFC|FK|NK|AC|RC|RCD|UD|CA|CD|PSV(?= E)"
def club(l):
    if l in CLUB: return CLUB[l]
    t = re.sub(rf"^(?:{AFFIX})\s+|\s+(?:{AFFIX})$", "", l)
    return re.sub(r"\s+(?:F\.C\.|FC)$", "", t).replace("Eindhoven", "PSV") if t == "Eindhoven" else t

rec = {}
caps = defaultdict(set); clubs = defaultdict(set)
for p, _, l in teams:
    if m := re.match(r"^(.*?)(?: men's| women's)? national (?:association )?(?:football|soccer) team$", l): caps[p].add(LAND.get(m[1], m[1]))
    elif not re.search(r"national|under-|Olympic|academy|Academy|youth|Youth|U-?\d\d", l): clubs[p].add(club(l))
own, cit, spot = defaultdict(set), defaultdict(set), defaultdict(str)
for p, _, l in sport: own[p].add(LAND.get(l, l))
for p, _, l in passport: cit[p].add(LAND.get(l, l))
KIND = [("goalkeeper", "G"), ("half", "M"), ("back", "D"), ("defender", "D"), ("sweeper", "D"), ("stopper", "D"), ("libero", "D"), ("midfield", "M"), ("playmaker", "M"),
        ("winger", "F"), ("forward", "F"), ("striker", "F"), ("attacker", "F")]
for p, _, l in posts:
    k = "D" if l == "full-back" else next((k for w, k in KIND if w in l), "")
    if k not in spot[p]: spot[p] += k
for p, (name, fame) in people.items():
    if not clubs[p] and not caps[p]: continue
    land = caps[p] or own[p] or ({*cit[p]} if len(cit[p]) == 1 else set())
    # famous for something else: known, but not for his football
    rec[p] = dict(name=name, fame=fame if caps[p] else min(fame, 45), land=land - {"United Kingdom"}, pos=spot[p], born=born.get(p, ""), clubs=clubs[p],
                  w=p in women, b=p in ballon, caps=bool(caps[p]))

# our own roster: the names we print, the club today, and everybody Wikipedia is quieter about
ALIAS = {"Ronaldo Nazário": "Ronaldo", "Alisson": "Alisson Becker", "Antony": "Antony dos Santos", "Marcelo": "Marcelo Vieira", "Xavi": "Xavi Hernández"}
def same(p, n, land):
    r = rec[p]
    return not r["w"] and (n in ALIAS or land in r["land"] | cit[p] or r["born"] == bio.get(n) or r["fame"] >= 60)
src = open("src/data/roster.ts").read()
by = defaultdict(list)
for p, r in rec.items(): by[norm(r["name"])].append(p)
bio = dict(re.findall(r"^(.+?)\|(\d{4})-\d\d-\d\d\|\d+$", open("src/data/bio.ts").read(), re.M))
new = []
for line in src.splitlines():
    f = line.split("|")
    if len(f) < 10 or "Format:" in line: continue
    n, c, land, pos = f[:4]
    hit = [p for p in by.get(norm(ALIAS.get(n, n)), []) if same(p, n, land)]
    # filed under a longer or shorter name: same surname, country and birth year
    hit = hit or [p for p, r in rec.items() if n in bio and r["born"] == bio[n] and land in r["land"] and norm(n).split()[-1] in norm(r["name"]).split()][:1]
    if not hit:
        new.append(n); hit = [n]
        rec[n] = dict(name=n, fame=28, land=set(), pos="", born=bio.get(n, ""), clubs=set(), w=False, b=False, caps=False)
        by[norm(n)].append(n)
    r = rec[max(hit, key=lambda p: rec[p]["fame"])]
    r["name"] = n
    r["land"].add(land)
    if c != "Icons": r["clubs"].add(c)
    k = "G" if "GK" in pos else "D" if re.search("B", pos.split("/")[0]) else "M" if "M" in pos.split("/")[0] else "F"
    if k not in r["pos"]: r["pos"] += k
for line in open("src/data/careers.ts").read().splitlines():
    f = line.split("|")
    if len(f) == 3 and re.search(r" \d{4}", f[2]):
        for p in by.get(norm(ALIAS.get(f[0], f[0])), []):
            if f[1] in rec[p]["land"]: rec[p]["clubs"] |= {re.sub(r" \d{4}(-\d{0,4})?$", "", s.strip()) for s in f[2].split(";")}

rows = sorted(rec.values(), key=lambda r: (-r["fame"], r["name"]))
seen = set()
for r in rows:  # two men of one name: the lesser known wears his birth year
    if norm(r["name"]) in seen and r["born"]: r["name"] += f" ({r['born']})"
    seen.add(norm(r["name"]))
count = defaultdict(int)
for r in rows:
    for c in r["clubs"]: count[c] += 1
# full club lists only for the men the "name a club" questions are about; big clubs for everybody
star = [r for r in rows if r["caps"] and not r["w"]][:260]
keep = {c for c, n in count.items() if n >= 40} | {c for r in star for c in r["clubs"]}
names = sorted(keep, key=lambda c: (-count[c], c))
idx = {c: i for i, c in enumerate(names)}
lands = sorted({l for r in rows for l in r["land"]})
li = {l: i for i, l in enumerate(lands)}
ids = {id(r) for r in star}
out = {"clubs": names, "counts": [count[c] for c in names], "lands": lands, "players": [
    "|".join([r["name"], str(r["fame"]), ",".join(str(li[l]) for l in sorted(r["land"])), r["pos"], r["born"], ",".join(str(i) for i in sorted(idx[c] for c in r["clubs"] if c in idx)),
              "s" * (id(r) in ids) + "b" * r["b"] + "w" * r["w"]]) for r in rows]}
json.dump(out, open("src/data/players.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(len(rows), "players,", len(names), "clubs,", len(lands), "countries; only in our roster:", len(new), new)
