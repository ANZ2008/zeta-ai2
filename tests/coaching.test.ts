import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseNumber,
  gradeAnswer,
  assessmentResult,
  nextQuestion,
  validateAssessment,
  type Assessment,
  type AssessmentQuestion,
  assessmentGenerationSchema,
} from "../lib/assessment";
import { validateSolution, artifactDraftSchema } from "../lib/coaching";
import { matchingPassage } from "../lib/source-navigation";
const q: AssessmentQuestion = {
  id: "a",
  type: "numeric",
  question: "القوة؟",
  options: [],
  answerIndex: -1,
  expected: "10",
  unit: "N",
  tolerance: 0.01,
  hint: "اضرب",
  explanation: "الكتلة في التسارع",
  concept: "نيوتن",
  difficulty: 2,
  page: 1,
};
const a: Assessment = {
  id: "test",
  title: "تجربة",
  subject: "فيزياء",
  mode: "diagnostic",
  durationSeconds: 120,
  questions: Array.from({ length: 5 }, (_, i) => ({ ...q, id: String(i) })),
};
test("Arabic digits, decimal and fractions are checked without evaluating code", () => {
  assert.equal(parseNumber("١٠٫٥"), 10.5);
  assert.equal(parseNumber("۱/۲"), 0.5);
  assert.equal(parseNumber("1/0"), null);
  assert.equal(parseNumber("10 N"), null);
  assert.equal(parseNumber("1+9"), null);
  assert.equal(gradeAnswer(q, "١٠"), true);
  assert.equal(gradeAnswer(q, "11"), false);
});
test("unanswered written questions never enter the automatic-score denominator", () => {
  const data = { ...a, questions: [q, { ...q, id: "short", type: "short" as const }] };
  const result = assessmentResult(data, { a: { answer: "10", hintUsed: false, seconds: 4 } }, ["a", "short"]);
  assert.equal(result.correct, 1);
  assert.equal(result.total, 1);
  assert.equal(result.manual, 1);
  assert.equal(result.unanswered, 1);
  assert.equal(result.concepts[0].total, 1);
});
test("adaptive selection responds to a wrong or hinted attempt without repeating questions", () => {
  const data = {
    ...a,
    questions: [q, { ...q, id: "easy", difficulty: 1 }, { ...q, id: "other", concept: "طاقة", difficulty: 3 }],
  };
  assert.equal(nextQuestion(data, { a: { answer: "0", hintUsed: false, seconds: 3 } }, ["a"])?.id, "easy");
  assert.equal(nextQuestion(data, { a: { answer: "10", hintUsed: false, seconds: 3 } }, ["a"])?.id, "other");
});
test("source pages and unique identifiers are enforced", () => {
  assert.throws(() => validateAssessment(a, [2]));
  assert.throws(() => validateAssessment({ ...a, questions: a.questions.map(() => q) }, [1]));
  assert.equal(validateAssessment(a, [1]).questions.length, 5);
  assert(!JSON.stringify(assessmentGenerationSchema).includes("maxLength"));
});
test("a solution cannot cite nonexistent steps or declare a first error while asking for clarification", () => {
  const review = {
    needsClarification: false,
    unclear: [],
    firstErrorStep: 3,
    lawCheck: "",
    unitsCheck: "",
    summary: "",
    nextHint: "",
    steps: [],
  };
  assert.throws(() => validateSolution(review, 2));
  assert.throws(() => validateSolution({ ...review, needsClarification: true }, 5));
});
test("draft export accepts manually edited sections without generated questions", () => {
  assert.equal(
    artifactDraftSchema.parse({
      title: "ملف",
      sections: [{ heading: "قسم", body: "نص", pages: [] }],
      questions: [],
      cards: [],
    }).sections.length,
    1,
  );
});
test("passage highlight is absent if no linguistic support exists", () => {
  assert.equal(matchingPassage("قانون نيوتن الثاني القوة والكتلة", "تاريخ الأدب").index, -1);
  assert(matchingPassage("فقرة أخرى.\n\nقانون نيوتن الثاني يربط القوة والكتلة.", "قانون نيوتن والقوة").index >= 0);
});

test("small numeric values use relative tolerance and reject nonfinite numbers", () => {
  assert.equal(gradeAnswer({ ...q, expected: "0.001" }, "0.011"), false);
  assert.equal(gradeAnswer({ ...q, expected: "0" }, "0"), true);
  assert.equal(parseNumber("9".repeat(1000)), null);
});
