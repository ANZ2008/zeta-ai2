import { z } from "zod";
export type SourcePage = { page: number; text: string };
export type SourceDocument = {
  id: string;
  title: string;
  subject: string;
  pages: SourcePage[];
  source_path?: string | null;
};
export const pageSchema = z.object({ page: z.number().int().min(1).max(10000), text: z.string().max(12000) });
const sectionSchema = z.object({
  heading: z.string().min(1).max(160),
  body: z.string().min(1).max(4000),
  pages: z.array(z.number().int().positive()).max(30),
});
export const packSchema = z.object({
  title: z.string().min(1).max(160),
  sections: z.array(sectionSchema).min(1).max(20),
  questions: z
    .array(
      z.object({
        question: z.string().min(1).max(600),
        options: z.array(z.string().min(1).max(300)).length(4),
        answer: z.number().int().min(0).max(3),
        hint: z.string().min(1).max(500),
        explanation: z.string().min(1).max(1200),
        page: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(15),
  cards: z
    .array(
      z.object({
        question: z.string().min(1).max(600),
        answer: z.string().min(1).max(1200),
        page: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(20),
});
export type LearningPack = z.infer<typeof packSchema>;
export type LearningJob = {
  id: string;
  document_id: string | null;
  kind: string;
  status: string;
  input: { title?: string };
  result?: LearningPack | { pages: SourcePage[]; model?: string; durationMs?: number } | null;
  artifact_path?: string | null;
  error?: string | null;
  attempts: number;
  updated_at: string;
};
export function validatePack(value: unknown, pages: SourcePage[]) {
  const p = packSchema.parse(value);
  if (p.questions.some((q) => new Set(q.options.map((o) => o.trim())).size !== 4))
    throw new Error("اختيارات متكررة؛ أعد توليد الاختبار.");
  const valid = new Set(pages.map((x) => x.page));
  if (
    p.sections.some((s) => s.pages.some((n) => !valid.has(n))) ||
    p.questions.some((q) => !valid.has(q.page)) ||
    p.cards.some((c) => !valid.has(c.page))
  )
    throw new Error("أرقام صفحات خارج المصدر؛ أعد المحاولة.");
  return p;
}
function terms(text: string) {
  return [
    ...new Set(
      text
        .toLowerCase()
        .replace(/[إأآ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/ة/g, "ه")
        .replace(/[\u064B-\u065F]/g, "")
        .split(/[^\p{L}\p{N}]+/u)
        .filter((t) => t.length > 1),
    ),
  ];
}
export function retrievePages(pages: SourcePage[], query: string, maxChars = 20000) {
  const tokens = terms(query);
  const scored = pages
    .map((p, i) => ({ p, i, score: terms(p.text).filter((t) => tokens.includes(t)).length }))
    .sort((a, b) => b.score - a.score || a.i - b.i);
  let used = 0;
  const selected: { p: SourcePage; i: number }[] = [];
  for (const { p, i } of scored) {
    if (used >= maxChars || selected.length >= 8) break;
    const text = p.text.slice(0, maxChars - used);
    used += text.length;
    selected.push({ p: { ...p, text }, i });
  }
  return selected.sort((a, b) => a.i - b.i).map((x) => x.p);
}
export function sourceText(pages: SourcePage[], max = 60000) {
  let total = 0;
  return pages
    .map((p) => {
      const text = p.text.slice(0, Math.max(0, max - total));
      total += text.length;
      return text ? `[صفحة ${p.page}]\n${text}` : "";
    })
    .filter(Boolean)
    .join("\n\n");
}
export function adaptReview<
  T extends {
    tasks: { id: string; title: string; subject: string; date: string; minutes: number; done: boolean }[];
    mistakes: {
      id: string;
      subject: string;
      title: string;
      correction: string;
      explanation: string | null;
      resolved: boolean;
    }[];
  },
>(state: T, subject: string, wrong: LearningPack["questions"]) {
  const next = structuredClone(state);
  const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  for (const q of wrong) {
    if (next.mistakes.some((m) => m.subject === subject && m.title === q.question && !m.resolved)) continue;
    next.mistakes.push({
      id: crypto.randomUUID(),
      subject,
      title: q.question,
      correction: q.options[q.answer],
      explanation: q.explanation,
      resolved: false,
    });
    next.tasks.push({
      id: crypto.randomUUID(),
      title: "راجع: " + q.question.slice(0, 140),
      subject,
      date: tomorrow,
      minutes: 15,
      done: false,
    });
  }
  return next;
}
// Keep provider schema in the portable JSON subset; enforce lengths/ranges locally.
const textType = { type: "string" },
  integerType = { type: "integer" };
const objectType = (properties: Record<string, unknown>) => ({
  type: "object",
  properties,
  required: Object.keys(properties),
});
const arrayType = (items: unknown) => ({ type: "array", items });
export const packGenerationSchema = objectType({
  title: textType,
  sections: arrayType(objectType({ heading: textType, body: textType, pages: arrayType(integerType) })),
  questions: arrayType(
    objectType({
      question: textType,
      options: arrayType(textType),
      answer: integerType,
      hint: textType,
      explanation: textType,
      page: integerType,
    }),
  ),
  cards: arrayType(objectType({ question: textType, answer: textType, page: integerType })),
});
