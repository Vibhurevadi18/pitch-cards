/* Nation name (as written in the roster) -> flagcdn.com code (ISO 3166-1 alpha-2, lowercase;
   UK home nations use flagcdn's gb-xxx codes). Real flag images replace the stripe fallback. */
export const NATION_CODES: Record<string, string> = {
  England: "gb-eng", Scotland: "gb-sct", Wales: "gb-wls", "Northern Ireland": "gb-nir",
  Spain: "es", France: "fr", Germany: "de", Brazil: "br", Netherlands: "nl", Argentina: "ar",
  Italy: "it", Portugal: "pt", Belgium: "be", Senegal: "sn", Denmark: "dk", Uruguay: "uy",
  Turkey: "tr", Sweden: "se", Norway: "no", Croatia: "hr", USA: "us", Switzerland: "ch",
  Romania: "ro", "Costa Rica": "cr", Serbia: "rs", Morocco: "ma", Japan: "jp", Colombia: "co", Ukraine: "ua", Slovakia: "sk",
  "Ivory Coast": "ci", Austria: "at", Algeria: "dz", Nigeria: "ng", Mexico: "mx", "South Korea": "kr",
  Ireland: "ie", Hungary: "hu", Ghana: "gh", Ecuador: "ec", Cameroon: "cm", Slovenia: "si",
  Russia: "ru", Poland: "pl", Georgia: "ge", Gabon: "ga", Egypt: "eg", Czechia: "cz",
  Canada: "ca", Uzbekistan: "uz", "South Africa": "za", "New Zealand": "nz", Mali: "ml",
  Iceland: "is", "Guinea-Bissau": "gw", Guinea: "gn", Greece: "gr", Gambia: "gm",
  "DR Congo": "cd", "Burkina Faso": "bf", Haiti: "ht", Armenia: "am",
  // not in the roster today, kept so the stripe table and this map cover the same nations
  Jamaica: "jm", Kosovo: "xk", Bosnia: "ba", Paraguay: "py", Peru: "pe", Chile: "cl", Venezuela: "ve",
  Albania: "al",
  Liberia: "lr", Bulgaria: "bg", India: "in",
};

export function flagUrl(nation: string): string | null {
  const code = NATION_CODES[nation];
  return code ? `https://flagcdn.com/w160/${code}.png` : null;
}
