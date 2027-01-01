// Short column codes for the class record: "Quiz 1" -> Q1, "Lab Activity 3" -> LA3, "Midterm Exam" -> ME.

export function itemCode(title) {
  const parts = String(title || '').match(/\p{L}+|\d+/gu) || [];
  const words = parts.filter((part) => !/^\d/.test(part));
  const number = parts.filter((part) => /^\d/.test(part)).join('.');
  if (!words.length) return number || '?';
  // A lone word with no number ("Midterm") stays recognisable as its first three letters.
  if (words.length === 1 && !number) return words[0].slice(0, 3).toUpperCase();
  return `${words.map((word) => word[0].toUpperCase()).join('').slice(0, 3)}${number}`;
}

/** Codes for a whole record, keyed by item id. A repeated code gets b, c, ... so columns stay distinct. */
export function itemCodes(items) {
  const seen = new Map();
  return new Map(items.map(({ id, title }) => {
    const base = itemCode(title);
    const count = (seen.get(base) || 0) + 1;
    seen.set(base, count);
    return [id, count === 1 ? base : `${base}${String.fromCharCode(96 + count)}`];
  }));
}
