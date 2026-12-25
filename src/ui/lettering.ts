/** Letter widths in 1/100 em, read from the shirt font, so a name can be fitted before the font has loaded. */
const KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ØÆÐŁ-'. ";
const STRIKE =
  "59 58 50 60 50 47 55 58 28 42 56 47 74 64 59 57 59 58 52 52 57 57 85 56 57 51 64 38 51 50 58 50 57 49 57 57 59 75 60 47 30 24 30 25";
const strike = STRIKE.split(" ").map(Number);

/** Width of a name in capitals, in em. Accents do not change a letter's width. */
export function nameEm(text: string) {
  let sum = 0;
  for (const c of text.toUpperCase().normalize("NFD").replace(/\p{M}/gu, "")) sum += strike[KEYS.indexOf(c)] ?? 80;
  return sum / 100;
}
