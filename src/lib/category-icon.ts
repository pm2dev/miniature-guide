/** First match wins, so put specific words before general ones. */
const GUESSES: [RegExp, string][] = [
  [/grocer|supermarket/i, "🛒"],
  [/dining|restaurant|eating|takeout|lunch|food/i, "🍽️"],
  [/coffee|cafe/i, "☕"],
  [/\bgas\b|fuel/i, "⛽"],
  [/\bcar\b|auto|parking|transport|transit|commut/i, "🚗"],
  [/vacation|travel|trip|flight|holiday/i, "✈️"],
  [/gift|christmas|birthday/i, "🎁"],
  [/emergency|rainy/i, "🛟"],
  [/debt|loan|credit card/i, "💳"],
  [/fun|entertain|hobb|game/i, "🎉"],
  [/household|home|house|furniture/i, "🏠"],
  [/rent|mortgage/i, "🔑"],
  [/cloth|shoe|shopping/i, "🛍️"],
  [/health|doctor|medic|dent(al|ist)|pharmac/i, "🩺"],
  [/\bgym|fitness|\bsport/i, "🏋️"],
  [/kid|child|baby|daycare|school/i, "🧸"],
  [/educat|college|tuition|book/i, "📚"],
  [/\b(pets?|dogs?|cats?|vet)\b/i, "🐾"],
  [/\bhair|beauty|personal|\bself/i, "💈"],
  [/phone|internet|wifi/i, "📱"],
  [/electric|power|utilit/i, "💡"],
  [/water/i, "💧"],
  [/insur/i, "🛡️"],
  [/stream|netflix|subscri|music|\btv\b/i, "📺"],
  [/invest|retire/i, "📈"],
  [/sav|fund|goal/i, "🐷"],
  [/donat|charit|church|tithe/i, "🤝"],
  [/\btax(es)?\b/i, "🧾"],
];

/** The emoji shown beside a category, goal or bill: the one chosen, or one guessed from the name. */
export function iconFor(name: string, chosen?: string | null, fallback = "🏷️"): string {
  return chosen || (GUESSES.find(([re]) => re.test(name))?.[1] ?? fallback);
}

/**
 * Reads an emoji typed into a form. Returns null for blank, undefined for
 * anything that is not a single emoji.
 */
export function parseIcon(input: unknown): string | null | undefined {
  const text = String(input ?? "").trim();
  if (!text) return null;
  const graphemes = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)];
  // Some emoji are long joined sequences, but none come close to this.
  if (graphemes.length !== 1 || text.length > 32) return undefined;
  return /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(text) ? text : undefined;
}
