/** Only turn an explicit, quoted initials clue into optional input shortcuts. Never infer the stored code. */
export function clueTokens(copy: string) {
  if (!/(?:first letter of each word|الحرف الأول من كل كلمة)/iu.test(copy)) return [];
  const phrase = /[“«"]([A-Za-z0-9 ]{7,120})[”»"]/u.exec(copy)?.[1]?.trim();
  if (!phrase) return [];
  const words = phrase.split(/ +/u);
  return words.length >= 4 && words.length <= 10 ? words : [];
}
