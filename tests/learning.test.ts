import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import JSZip from "jszip";
import ExcelJS from "exceljs";
import type { Task, Mistake } from "../lib/study";
import { packGenerationSchema, retrievePages, validatePack, adaptReview, type LearningPack } from "../lib/learning";
import { createArtifact } from "../lib/artifacts";
const pack: LearningPack = {
  title: "قانون نيوتن الثاني",
  sections: [
    {
      heading: "القانون",
      body: "القوة تساوي الكتلة في التسارع. F = m × a\nكتلة 5 كجم وتسارع 2 م/ث² تعطي قوة 10 نيوتن.",
      pages: [4],
    },
  ],
  questions: [
    {
      question: "ما مقدار القوة؟",
      options: ["10 نيوتن", "5 نيوتن", "2 نيوتن", "20 نيوتن"],
      answer: 0,
      hint: "اضرب الكتلة في التسارع",
      explanation: "5 × 2 = 10 نيوتن",
      page: 4,
    },
  ],
  cards: [{ question: "ما قانون نيوتن الثاني؟", answer: "القوة = الكتلة × التسارع", page: 4 }],
};
test("retrieval selects the matching source pages under a strict character budget", () => {
  const pages = Array.from({ length: 20 }, (_, i) => ({
    page: i + 1,
    text: i === 14 ? "قانون نيوتن القوة الكتلة" : "درس آخر",
  }));
  assert(retrievePages(pages, "ما قانون نيوتن؟").some((p) => p.page === 15));
  assert(retrievePages(pages, "قانون", 12).reduce((n, p) => n + p.text.length, 0) <= 12);
  assert.throws(() =>
    validatePack({ ...pack, cards: [{ ...pack.cards[0], page: 99 }] }, [{ page: 4, text: "القانون" }]),
  );
});
test("wrong answers become review tasks once, without mutating the workspace", () => {
  const state: { tasks: Task[]; mistakes: Mistake[] } = { tasks: [], mistakes: [] };
  const next = adaptReview(state, "فيزياء", pack.questions);
  assert.equal(state.tasks.length, 0);
  assert.equal(next.tasks.length, 1);
  assert.equal(next.mistakes[0].correction, "10 نيوتن");
  assert.equal(adaptReview(next, "فيزياء", pack.questions).tasks.length, 1);
});
test("PDF, editable Word and PowerPoint, and Excel formulas are real valid files", async () => {
  const pdf = await createArtifact("pdf", pack);
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  assert(pdf.length > 4000);
  await fs.mkdir("qa-output", { recursive: true });
  await fs.writeFile("qa-output/sample.pdf", pdf);
  const word = await JSZip.loadAsync(await createArtifact("docx", pack));
  const xml = await word.file("word/document.xml")!.async("string");
  assert(xml.includes("قانون نيوتن الثاني"));
  assert(xml.includes("w:bidi"));
  const slides = await JSZip.loadAsync(await createArtifact("pptx", pack));
  assert(slides.file("ppt/slides/slide1.xml"));
  assert((await slides.file("ppt/slides/slide2.xml")!.async("string")).includes("القوة"));
  const excel = new ExcelJS.Workbook();
  await excel.xlsx.load((await createArtifact("xlsx", pack, true)) as never);
  assert.equal(excel.getWorksheet("مراجعة")!.getCell("D2").formula, "IF(B2=C2,1,0)");
  assert.equal(excel.getWorksheet("مراجعة")!.views[0].rightToLeft, true);
  const quizPdf = await createArtifact("pdf", pack, false),
    keyPdf = await createArtifact("pdf", pack, true);
  assert.notDeepEqual(quizPdf, keyPdf);
});

test("provider schema uses portable fields while local validation enforces structure", () => {
  const json = JSON.stringify(packGenerationSchema);
  assert(!json.includes("maxLength"));
  assert(!json.includes("additionalProperties"));
  assert.throws(() =>
    validatePack({ ...pack, questions: [{ ...pack.questions[0], answer: 9 }] }, [{ page: 4, text: "test" }]),
  );
});
