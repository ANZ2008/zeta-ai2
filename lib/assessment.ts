import { z } from "zod";
export const assessmentQuestionSchema = z.object({
  id: z.string().min(1).max(80),
  type: z.enum(["choice", "boolean", "numeric", "short"]),
  question: z.string().min(1).max(800),
  options: z.array(z.string().max(400)).max(4),
  answerIndex: z.number().int().min(-1).max(3),
  expected: z.string().max(1500),
  unit: z.string().max(50),
  tolerance: z.number().min(0).max(1),
  hint: z.string().max(500),
  explanation: z.string().max(1800),
  concept: z.string().min(1).max(120),
  difficulty: z.number().int().min(1).max(3),
  page: z.number().int().positive(),
});
export const assessmentSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(160),
  subject: z.string().min(1).max(80),
  mode: z.enum(["practice", "diagnostic", "exam"]),
  durationSeconds: z.number().int().min(60).max(7200),
  questions: z.array(assessmentQuestionSchema).min(5).max(25),
});
export type Assessment = z.infer<typeof assessmentSchema>;
export type AssessmentQuestion = z.infer<typeof assessmentQuestionSchema>;
export type AnswerRecord = {
  answer: string;
  hintUsed: boolean;
  seconds: number;
  cause?: "concept" | "calculation" | "time" | "unknown";
};
export type AssessmentResult = {
  id: string;
  at: string;
  subject: string;
  mode: string;
  correct: number;
  total: number;
  unanswered: number;
  manual: number;
  hints: number;
  concepts: { name: string; correct: number; total: number }[];
  recommendation: "beginner" | "intermediate" | "advanced";
  wrong: AssessmentQuestion[];
};
export function parseNumber(text: string) {
  const s = text
    .trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/٫/g, ".")
    .replace(/−/g, "-")
    .replace(/٬/g, "");
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) return Number.isFinite(Number(s)) ? Number(s) : null;
  const fraction = s.match(/^([+-]?\d+(?:\.\d+)?)\s*\/\s*([+-]?\d+(?:\.\d+)?)$/);
  if (fraction && Number(fraction[2]) !== 0) {
    const value = Number(fraction[1]) / Number(fraction[2]);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}
export function gradeAnswer(q: AssessmentQuestion, answer: string): boolean | null {
  if (!answer.trim()) return false;
  if (q.type === "short") return null;
  if (q.type === "choice" || q.type === "boolean") return Number(answer) === q.answerIndex;
  const actual = parseNumber(answer),
    expected = parseNumber(q.expected);
  return (
    actual !== null &&
    expected !== null &&
    Math.abs(actual - expected) <= Math.max(1e-8, q.tolerance * Math.abs(expected))
  );
}
export function validateAssessment(value: unknown, pages: number[]) {
  const a = assessmentSchema.parse(value),
    ids = new Set<string>();
  for (const q of a.questions) {
    if (ids.has(q.id) || !pages.includes(q.page)) throw new Error("تكرار سؤال أو مرجع صفحة غير صالح.");
    ids.add(q.id);
    if (new Set(q.options.map((o) => o.trim())).size !== q.options.length)
      throw new Error("خيارات متكررة. أعد التوليد.");
    if (
      (q.type === "choice" && q.options.length !== 4) ||
      (q.type === "boolean" && q.options.length !== 2) ||
      (["choice", "boolean"].includes(q.type) && (q.answerIndex < 0 || q.answerIndex >= q.options.length)) ||
      (q.type === "numeric" && parseNumber(q.expected) === null)
    )
      throw new Error("صيغة الإجابة غير صالحة. أعد التوليد.");
  }
  return a;
}
export function nextQuestion(a: Assessment, records: Record<string, AnswerRecord>, used: string[]) {
  const remaining = a.questions.filter((q) => !used.includes(q.id));
  if (!remaining.length) return null;
  const previous = a.questions.find((q) => q.id === used.at(-1)),
    r = previous && records[previous.id],
    weak = previous && r && (gradeAnswer(previous, r.answer) !== true || r.hintUsed);
  if (weak)
    return (
      remaining.find((q) => q.concept === previous.concept && q.difficulty <= previous.difficulty) ||
      remaining.sort((x, y) => x.difficulty - y.difficulty)[0]
    );
  return (
    remaining.find((q) => q.concept !== previous?.concept && q.difficulty >= (previous?.difficulty || 1)) ||
    remaining[0]
  );
}
export function assessmentResult(
  a: Assessment,
  records: Record<string, AnswerRecord>,
  asked: string[],
): AssessmentResult {
  const qs = a.questions.filter((q) => asked.includes(q.id));
  let correct = 0,
    manual = 0,
    unanswered = 0,
    hints = 0;
  const concepts = new Map<string, { name: string; correct: number; total: number }>(),
    wrong: AssessmentQuestion[] = [];
  for (const q of qs) {
    const r = records[q.id];
    if (q.type === "short") manual++;
    if (!r?.answer.trim()) {
      unanswered++;
      wrong.push(q);
    } else {
      const grade = gradeAnswer(q, r.answer);
      if (grade === true) correct++;
      else if (grade === false) wrong.push(q);
    }
    if (r?.hintUsed) hints++;
    const c = concepts.get(q.concept) || { name: q.concept, correct: 0, total: 0 };
    if (q.type !== "short") {
      c.total++;
      if (r && gradeAnswer(q, r.answer) === true) c.correct++;
      concepts.set(q.concept, c);
    }
  }
  const total = qs.length - manual,
    ratio = total ? correct / total : 0;
  return {
    id: a.id,
    at: new Date().toISOString(),
    subject: a.subject,
    mode: a.mode,
    correct,
    total,
    manual,
    unanswered,
    hints,
    concepts: [...concepts.values()],
    recommendation:
      total === 0
        ? "intermediate"
        : ratio >= 0.8 && hints === 0
          ? "advanced"
          : ratio >= 0.5
            ? "intermediate"
            : "beginner",
    wrong,
  };
}
const str = { type: "string" },
  num = { type: "number" },
  int = { type: "integer" };
const properties = {
  id: str,
  type: { type: "string", enum: ["choice", "boolean", "numeric", "short"] },
  question: str,
  options: { type: "array", items: str },
  answerIndex: int,
  expected: str,
  unit: str,
  tolerance: num,
  hint: str,
  explanation: str,
  concept: str,
  difficulty: int,
  page: int,
};
export const assessmentGenerationSchema = {
  type: "object",
  properties: {
    questions: { type: "array", items: { type: "object", properties, required: Object.keys(properties) } },
  },
  required: ["questions"],
};
