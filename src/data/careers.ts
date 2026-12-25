/* Career paths for the Crest Quiz: senior clubs in order, with the years of each spell.
   Format:  name | nation | Club 2003-2009 ; Club 2009- ...   (a trailing "-" means still there)
   Club names must match src/data/clubs.ts / crests.json where the club exists there. */
export interface Spell { club: string; years: string }
export interface Career { name: string; nation: string; spells: Spell[] }

const RAW = `
Cristiano Ronaldo|Portugal|Sporting CP 2002-2003;Manchester United 2003-2009;Real Madrid 2009-2018;Juventus 2018-2021;Manchester United 2021-2022;Al Nassr 2023-
Lionel Messi|Argentina|Barcelona 2004-2021;Paris Saint-Germain 2021-2023;Inter Miami 2023-
Zlatan Ibrahimović|Sweden|Malmö FF 1999-2001;Ajax 2001-2004;Juventus 2004-2006;Inter 2006-2009;Barcelona 2009-2010;AC Milan 2010-2012;Paris Saint-Germain 2012-2016;Manchester United 2016-2018;LA Galaxy 2018-2019;AC Milan 2020-2023
Mohamed Salah|Egypt|El Mokawloon 2010-2012;Basel 2012-2014;Chelsea 2014-2016;Fiorentina 2015;Roma 2015-2017;Liverpool 2017-2026;Trabzonspor 2026-
Erling Haaland|Norway|Bryne 2016-2017;Molde 2017-2019;Red Bull Salzburg 2019-2020;Borussia Dortmund 2020-2022;Manchester City 2022-
Kylian Mbappé|France|Monaco 2015-2017;Paris Saint-Germain 2017-2024;Real Madrid 2024-
Neymar|Brazil|Santos 2009-2013;Barcelona 2013-2017;Paris Saint-Germain 2017-2023;Al Hilal 2023-2025;Santos 2025-
Robert Lewandowski|Poland|Znicz Pruszków 2006-2008;Lech Poznań 2008-2010;Borussia Dortmund 2010-2014;Bayern Munich 2014-2022;Barcelona 2022-2026;Chicago Fire 2026-
Luka Modrić|Croatia|Dinamo Zagreb 2003-2008;Tottenham Hotspur 2008-2012;Real Madrid 2012-2025;AC Milan 2025-
Kevin De Bruyne|Belgium|Genk 2008-2012;Chelsea 2012-2014;Werder Bremen 2012-2013;VfL Wolfsburg 2014-2015;Manchester City 2015-2025;Napoli 2025-
Harry Kane|England|Tottenham Hotspur 2011-2023;Bayern Munich 2023-
Antoine Griezmann|France|Real Sociedad 2009-2014;Atlético Madrid 2014-2019;Barcelona 2019-2021;Atlético Madrid 2021-2026;Orlando City 2026-
Karim Benzema|France|Lyon 2004-2009;Real Madrid 2009-2023;Al Ittihad 2023-2026;Al Hilal 2026
Luis Suárez|Uruguay|Nacional 2005-2006;Groningen 2006-2007;Ajax 2007-2011;Liverpool 2011-2014;Barcelona 2014-2020;Atlético Madrid 2020-2022;Nacional 2022;Grêmio 2023;Inter Miami 2024-
Gareth Bale|Wales|Southampton 2006-2007;Tottenham Hotspur 2007-2013;Real Madrid 2013-2022;LAFC 2022
Thierry Henry|France|Monaco 1994-1999;Juventus 1999;Arsenal 1999-2007;Barcelona 2007-2010;New York Red Bulls 2010-2014
Zinedine Zidane|France|Cannes 1989-1992;Bordeaux 1992-1996;Juventus 1996-2001;Real Madrid 2001-2006
Ronaldinho|Brazil|Grêmio 1998-2001;Paris Saint-Germain 2001-2003;Barcelona 2003-2008;AC Milan 2008-2011;Flamengo 2011-2012;Atlético Mineiro 2012-2014;Querétaro 2014-2015;Fluminense 2015
Ronaldo Nazário|Brazil|Cruzeiro 1993-1994;PSV 1994-1996;Barcelona 1996-1997;Inter 1997-2002;Real Madrid 2002-2007;AC Milan 2007-2008;Corinthians 2009-2011
Kaká|Brazil|São Paulo 2001-2003;AC Milan 2003-2009;Real Madrid 2009-2013;AC Milan 2013-2014;Orlando City 2015-2017
Andrea Pirlo|Italy|Brescia 1995-1998;Inter 1998-2001;AC Milan 2001-2011;Juventus 2011-2015;New York City FC 2015-2017
Romelu Lukaku|Belgium|Anderlecht 2009-2011;Chelsea 2011-2014;Everton 2014-2017;Manchester United 2017-2019;Inter 2019-2021;Chelsea 2021-2024;Napoli 2024-2026;Fenerbahçe 2026-
Ángel Di María|Argentina|Rosario Central 2005-2007;Benfica 2007-2010;Real Madrid 2010-2014;Manchester United 2014-2015;Paris Saint-Germain 2015-2022;Juventus 2022-2023;Benfica 2023-2025;Rosario Central 2025-
Alexis Sánchez|Chile|Cobreloa 2005-2006;Udinese 2006-2011;Barcelona 2011-2014;Arsenal 2014-2018;Manchester United 2018-2020;Inter 2019-2022;Marseille 2022-2023;Inter 2023-2024;Udinese 2024-2025;Sevilla 2025-2026;CF Montréal 2026-
Sergio Agüero|Argentina|Independiente 2003-2006;Atlético Madrid 2006-2011;Manchester City 2011-2021;Barcelona 2021
Edinson Cavani|Uruguay|Danubio 2005-2007;Palermo 2007-2010;Napoli 2010-2013;Paris Saint-Germain 2013-2020;Manchester United 2020-2022;Valencia 2022-2023;Boca Juniors 2023-2026
Gonzalo Higuaín|Argentina|River Plate 2005-2006;Real Madrid 2007-2013;Napoli 2013-2016;Juventus 2016-2020;Inter Miami 2020-2022
Fernando Torres|Spain|Atlético Madrid 2001-2007;Liverpool 2007-2011;Chelsea 2011-2014;AC Milan 2014;Atlético Madrid 2015-2018;Sagan Tosu 2018-2019
David Beckham|England|Manchester United 1992-2003;Real Madrid 2003-2007;LA Galaxy 2007-2012;Paris Saint-Germain 2013
Wayne Rooney|England|Everton 2002-2004;Manchester United 2004-2017;Everton 2017-2018;DC United 2018-2019;Derby County 2020-2021
Didier Drogba|Ivory Coast|Le Mans 1998-2002;Guingamp 2002-2003;Marseille 2003-2004;Chelsea 2004-2012;Shanghai Shenhua 2012;Galatasaray 2013-2014;Chelsea 2014-2015;Montreal Impact 2015-2016;Phoenix Rising 2017-2018
Samuel Eto'o|Cameroon|Real Madrid 1997-2000;Mallorca 2000-2004;Barcelona 2004-2009;Inter 2009-2011;Anzhi Makhachkala 2011-2013;Chelsea 2013-2014;Everton 2014-2015;Sampdoria 2015;Antalyaspor 2015-2018;Konyaspor 2018;Qatar SC 2018-2019
Arjen Robben|Netherlands|Groningen 2000-2002;PSV 2002-2004;Chelsea 2004-2007;Real Madrid 2007-2009;Bayern Munich 2009-2019;Groningen 2020-2021
Eden Hazard|Belgium|Lille 2007-2012;Chelsea 2012-2019;Real Madrid 2019-2023
Paul Pogba|France|Manchester United 2011-2012;Juventus 2012-2016;Manchester United 2016-2022;Juventus 2022-2024;Monaco 2025-2026
N'Golo Kanté|France|Boulogne 2011-2013;Caen 2013-2015;Leicester City 2015-2016;Chelsea 2016-2023;Al Ittihad 2023-2026;Fenerbahçe 2026-
Virgil van Dijk|Netherlands|Groningen 2011-2013;Celtic 2013-2015;Southampton 2015-2018;Liverpool 2018-
Riyad Mahrez|Algeria|Le Havre 2010-2014;Leicester City 2014-2018;Manchester City 2018-2023;Al Ahli 2023-2026;Al Shamal 2026-
Sadio Mané|Senegal|Metz 2011-2012;Red Bull Salzburg 2012-2014;Southampton 2014-2016;Liverpool 2016-2022;Bayern Munich 2022-2023;Al Nassr 2023-
Son Heung-min|South Korea|Hamburger SV 2010-2013;Bayer Leverkusen 2013-2015;Tottenham Hotspur 2015-2025;LAFC 2025-
Christian Pulisic|USA|Borussia Dortmund 2016-2019;Chelsea 2019-2023;AC Milan 2023-
Jude Bellingham|England|Birmingham City 2019-2020;Borussia Dortmund 2020-2023;Real Madrid 2023-
Declan Rice|England|West Ham United 2017-2023;Arsenal 2023-
Philippe Coutinho|Brazil|Vasco da Gama 2009-2010;Inter 2010-2013;Liverpool 2013-2018;Barcelona 2018-2022;Bayern Munich 2019-2020;Aston Villa 2022-2024;Vasco da Gama 2024-2026;Santos 2026-
Cesc Fàbregas|Spain|Arsenal 2003-2011;Barcelona 2011-2014;Chelsea 2014-2019;Monaco 2019-2022;Como 2022-2023
Xabi Alonso|Spain|Real Sociedad 2000-2004;Liverpool 2004-2009;Real Madrid 2009-2014;Bayern Munich 2014-2017
Mesut Özil|Germany|Schalke 04 2006-2008;Werder Bremen 2008-2010;Real Madrid 2010-2013;Arsenal 2013-2021;Fenerbahçe 2021-2022;İstanbul Başakşehir 2022-2023
Toni Kroos|Germany|Bayern Munich 2007-2014;Bayer Leverkusen 2009-2010;Real Madrid 2014-2024
Ousmane Dembélé|France|Rennes 2015-2016;Borussia Dortmund 2016-2017;Barcelona 2017-2023;Paris Saint-Germain 2023-
Achraf Hakimi|Morocco|Real Madrid 2017-2020;Borussia Dortmund 2018-2020;Inter 2020-2021;Paris Saint-Germain 2021-
Victor Osimhen|Nigeria|VfL Wolfsburg 2017-2019;Charleroi 2018-2019;Lille 2019-2020;Napoli 2020-2025;Galatasaray 2024-
Jack Grealish|England|Aston Villa 2013-2021;Manchester City 2021-2025;Everton 2025-
Alexander Isak|Sweden|AIK 2016-2017;Borussia Dortmund 2017-2019;Real Sociedad 2019-2022;Newcastle United 2022-2025;Liverpool 2025-
Viktor Gyökeres|Sweden|Brommapojkarna 2015-2018;Brighton 2018-2021;Coventry City 2021-2023;Sporting CP 2023-2025;Arsenal 2025-
Bruno Fernandes|Portugal|Novara 2012-2013;Udinese 2013-2016;Sampdoria 2016-2017;Sporting CP 2017-2020;Manchester United 2020-
Gianluigi Buffon|Italy|Parma 1995-2001;Juventus 2001-2018;Paris Saint-Germain 2018-2019;Juventus 2019-2021;Parma 2021-2023
Andriy Shevchenko|Ukraine|Dynamo Kyiv 1994-1999;AC Milan 1999-2006;Chelsea 2006-2009;Dynamo Kyiv 2009-2012
Radamel Falcao|Colombia|River Plate 2005-2009;Porto 2009-2011;Atlético Madrid 2011-2013;Monaco 2013-2019;Galatasaray 2019-2021;Rayo Vallecano 2021-2024;Millonarios 2024-2026
Kai Havertz|Germany|Bayer Leverkusen 2016-2020;Chelsea 2020-2023;Arsenal 2023-
Rodri|Spain|Villarreal 2015-2018;Atlético Madrid 2018-2019;Manchester City 2019-2026;Barcelona 2026-
Frank Lampard|England|West Ham United 1995-2001;Chelsea 2001-2014;Manchester City 2014-2015;New York City FC 2015-2016
Raphinha|Brazil|Vitória Guimarães 2016-2018;Sporting CP 2018-2019;Rennes 2019-2020;Leeds United 2020-2022;Barcelona 2022-
Cole Palmer|England|Manchester City 2020-2023;Chelsea 2023-
Ivan Rakitić|Croatia|Basel 2005-2007;Schalke 04 2007-2011;Sevilla 2011-2014;Barcelona 2014-2020;Sevilla 2020-2024;Al Shabab 2024;Hajduk Split 2024-2025
Sunil Chhetri|India|Mohun Bagan 2002-2005;JCT 2005-2008;East Bengal 2008-2009;Dempo 2009-2010;Kansas City Wizards 2010;Chirag United 2011;Mohun Bagan 2011-2012;Sporting CP B 2012-2013;Churchill Brothers 2013;Bengaluru 2013-2015;Mumbai City 2015-2016;Bengaluru 2016;Bengaluru 2017-
`;

export const CAREERS: Career[] = RAW.trim().split("\n").map((line) => {
  const [name, nation, path] = line.split("|");
  return { name, nation, spells: path.split(";").map((s) => { const m = s.trim().match(/^(.*) (\d{4}(?:-\d{0,4})?)$/)!; return { club: m[1], years: m[2] }; }) };
});

/** Lower-case, accents and punctuation stripped: "Mbappé" and "mbappe" match. */
const PLAIN: Record<string, string> = { ø: "o", ł: "l", đ: "d", ß: "ss", ı: "i", æ: "ae" };
export const norm = (s: string) => s.toLowerCase().replace(/[øłđßıæ]/g, (c) => PLAIN[c]).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();

/** Full name, or the surname alone ("Haaland", "van Dijk"). */
export const isRight = (guess: string, c: Career) => {
  const g = norm(guess), n = norm(c.name);
  return !!g && (g === n || (g.length >= 3 && n.endsWith(` ${g}`)));
};

/** Up to `n` names where some word starts with the typed text ("isa" → Alexander Isak). Needs 2+ letters. */
export function suggest(q: string, names: string[], n = 6) {
  const g = norm(q); if (g.length < 2) return [];
  const starts: string[] = [], words: string[] = [];
  for (const name of names) {
    const v = norm(name);
    if (v.startsWith(g)) starts.push(name); else if (v.split(" ").some((w) => w.startsWith(g)) || v.includes(` ${g}`)) words.push(name);
  }
  return [...starts, ...words].slice(0, n);
}

const isL = (ch: string) => /\p{L}/u.test(ch);
/** The name as board tiles: letters hidden as ■, spaces and punctuation shown; `initials` reveals each word's
    first letter, `shown` reveals letters at those positions. */
export const maskName = (name: string, initials: boolean, shown: number[] = []) =>
  [...name.toUpperCase()].map((ch, i, a) => (!isL(ch) || shown.includes(i) || (initials && (i === 0 || !isL(a[i - 1]))) ? ch : "■")).join("");

/** Positions of letters still hidden (for the "reveal a letter" hint). */
export const hiddenLetters = (name: string, initials: boolean, shown: number[]) =>
  [...maskName(name, initials, shown)].flatMap((ch, i) => (ch === "■" ? [i] : []));
