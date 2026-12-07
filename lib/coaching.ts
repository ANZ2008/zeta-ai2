import { z } from "zod";
import { packSchema } from "./learning";
export const artifactDraftSchema = packSchema.extend({
  questions: z.array(packSchema.shape.questions.element).max(15),
  cards: z.array(packSchema.shape.cards.element).max(20),
});
export const solutionReviewSchema = z.object({
  needsClarification: z.boolean(),
  unclear: z.array(z.string().max(200)).max(10),
  firstErrorStep: z.number().int().min(0).max(30),
  lawCheck: z.string().max(1500),
  unitsCheck: z.string().max(1000),
  summary: z.string().max(1800),
  nextHint: z.string().max(700),
  steps: z
    .array(
      z.object({
        index: z.number().int().min(1).max(30),
        verdict: z.enum(["correct", "incorrect", "uncertain"]),
        feedback: z.string().max(700),
      }),
    )
    .max(30),
});
export type SolutionReview = z.infer<typeof solutionReviewSchema> & { calculationChecked?: boolean };
const s = { type: "string" },
  b = { type: "boolean" },
  i = { type: "integer" };
const fields = {
  needsClarification: b,
  unclear: { type: "array", items: s },
  firstErrorStep: i,
  lawCheck: s,
  unitsCheck: s,
  summary: s,
  nextHint: s,
  steps: {
    type: "array",
    items: {
      type: "object",
      properties: { index: i, verdict: { type: "string", enum: ["correct", "incorrect", "uncertain"] }, feedback: s },
      required: ["index", "verdict", "feedback"],
    },
  },
};
export const solutionGenerationSchema = { type: "object", properties: fields, required: Object.keys(fields) };
export function validateSolution(value: unknown, lineCount: number) {
  const review = solutionReviewSchema.parse(value);
  if (review.firstErrorStep > lineCount || review.steps.some((s) => s.index > lineCount))
    throw new Error("رقم خطوة غير موجود في الحل. أعد المحاولة.");
  if (review.needsClarification && review.firstErrorStep !== 0)
    throw new Error("يلزم توضيح الخطوات قبل الحكم على أول خطأ.");
  return review;
}
