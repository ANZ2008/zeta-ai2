export function normalized(text: string) {
  return text
    .toLowerCase()
    .replace(/[أإآ]/g, "ا")
    .replace(/[\u064B-\u065F]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function matchingPassage(text: string, context: string) {
  const parts = text.split(/\n+|(?<=[.!؟])\s+/).filter(Boolean),
    tokens = new Set(
      normalized(context)
        .split(" ")
        .filter((t) => t.length > 2),
    );
  let score = 0,
    best = -1;
  parts.forEach((part, i) => {
    const n = normalized(part)
      .split(" ")
      .filter((t) => tokens.has(t)).length;
    if (n > score) {
      score = n;
      best = i;
    }
  });
  return { parts, index: score >= 2 ? best : -1 };
}
