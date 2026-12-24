/** Letter widths in 1/100 em, read from the two card fonts, so a name can be fitted before the font has loaded. */
const KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ØÆÐŁ-'. ";
const STRIKE =
  "59 58 50 60 50 47 55 58 28 42 56 47 74 64 59 57 59 58 52 52 57 57 85 56 57 51 64 38 51 50 58 50 57 49 57 57 59 75 60 47 30 24 30 25";
const BEVAN =
  "86 82 81 86 78 73 86 92 47 65 86 73 115 92 85 79 87 86 76 83 87 87 131 90 84 77 68 47 62 63 66 63 66 61 68 66 85 117 86 73 40 29 30 21";
const [strike, bevan] = [STRIKE, BEVAN].map((s) => s.split(" ").map(Number));

/** Width of a name in capitals, in em. Accents do not change a letter's width. */
export function nameEm(text: string, engraved: boolean) {
  const w = engraved ? bevan : strike;
  let sum = 0;
  for (const c of text.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "")) sum += w[KEYS.indexOf(c)] ?? 80;
  return sum / 100;
}
