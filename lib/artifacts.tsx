import React from "react";
import { Document as PdfDocument, Page, Text, View, Font, renderToBuffer, StyleSheet } from "@react-pdf/renderer";
import { Document as WordDocument, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } from "docx";
import PptxGenJS from "pptxgenjs";
import ExcelJS from "exceljs";
import path from "node:path";
import type { LearningPack } from "./learning";
export const artifactTypes = {
  pdf: { mime: "application/pdf", ext: "pdf" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "docx" },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ext: "pptx" },
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: "xlsx" },
};
export type ArtifactKind = keyof typeof artifactTypes;
const plain = (text: string) =>
  text
    .replace(/\*\*|__|^#{1,6}\s/gm, "")
    .replace(/\$+/g, "")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    .replace(/\\(?:text|mathrm)\{([^}]+)\}/g, "$1")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\sqrt\{([^}]+)\}/g, "√($1)")
    .replace(/\\(?:left|right)/g, "");
export function packFromText(title: string, text: string): LearningPack {
  const paragraphs = text.split(/\n\s*\n/).filter(Boolean);
  return {
    title: title.slice(0, 160),
    sections: paragraphs
      .slice(0, 30)
      .map((body, i) => ({ heading: i ? "متابعة" : "المحتوى", body: body.slice(0, 4000), pages: [] })),
    questions: [],
    cards: [],
  };
}
export async function createArtifact(kind: ArtifactKind, pack: LearningPack, answerKey = false): Promise<Buffer> {
  const sections = answerKey
    ? pack.questions.map((q, i) => ({
        heading: `${i + 1}. ${q.question}`,
        body: `الإجابة: ${q.options[q.answer]}\n${q.explanation}`,
        pages: [q.page],
      }))
    : pack.sections;
  const title = answerKey ? "مفتاح الإجابات — " + pack.title : pack.title;
  if (kind === "pdf") {
    Font.register({ family: "Cairo", src: path.join(process.cwd(), "public/fonts/Cairo-Regular.ttf") });
    Font.registerHyphenationCallback((word) => [word]);
    const s = StyleSheet.create({
      page: { fontFamily: "Cairo", fontSize: 11, lineHeight: 1.8, padding: 40, color: "#142c45", direction: "rtl" },
      head: { fontSize: 23, color: "#0f766e", marginBottom: 18, textAlign: "right" },
      section: { marginBottom: 14 },
      h: { fontSize: 14, marginBottom: 6, textAlign: "right", color: "#0f766e" },
      body: { textAlign: "right" },
      foot: { position: "absolute", bottom: 18, left: 40, right: 40, fontSize: 8, color: "#64748b" },
    });
    const document = (
      <PdfDocument title={title}>
        <Page size="A4" style={s.page}>
          <View style={{ backgroundColor: "#0f766e", height: 5, marginBottom: 12 }} />
          <Text style={{ fontSize: 9, color: "#64748b", marginBottom: 8, textAlign: "right" }}>
            ZETA × MASARI · مساحة التعلم
          </Text>
          <Text style={s.head}>{title}</Text>
          {sections.map((section, i) => (
            <View key={i} style={[s.section, { backgroundColor: "#f1f5f9", padding: 12, borderRadius: 7 }]}>
              <Text style={s.h} minPresenceAhead={45}>
                {section.heading}
              </Text>
              <Text style={s.body}>{plain(section.body)}</Text>
              {section.pages.length > 0 && (
                <Text style={{ fontSize: 8, textAlign: "right" }}>المصدر: ص {section.pages.join("، ")}</Text>
              )}
            </View>
          ))}
          {!answerKey && pack.questions.length > 0 && (
            <View break>
              <Text style={s.head}>اختبر فهمك</Text>
              {pack.questions.map((q, i) => (
                <View key={i} style={s.section} wrap={false}>
                  <Text style={s.h}>
                    {i + 1}. {q.question}
                  </Text>
                  {q.options.map((o, j) => (
                    <Text key={j}>
                      {j + 1}) {o}
                    </Text>
                  ))}
                  <Text>
                    تلميح: {q.hint} · ص {q.page}
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Text
            fixed
            style={s.foot}
            render={({ pageNumber, totalPages }) =>
              `Zeta × Masari · ${pageNumber} / ${totalPages} · محتوى مساعد يحتاج مراجعة`
            }
          />
        </Page>
      </PdfDocument>
    );
    return await renderToBuffer(document);
  }
  if (kind === "docx") {
    const para = (text: string, heading = false) =>
      new Paragraph({
        bidirectional: true,
        alignment: AlignmentType.RIGHT,
        heading: heading ? HeadingLevel.HEADING_2 : undefined,
        spacing: { after: 180 },
        children: [new TextRun({ text: plain(text), font: "Cairo", rightToLeft: true, size: heading ? 28 : 24 })],
      });
    const children = [
      para(title, true),
      ...sections.flatMap((s) => [
        para(s.heading, true),
        ...s.body.split("\n").map((t) => para(t)),
        ...(s.pages.length ? [para("المصدر: ص " + s.pages.join("، "))] : []),
      ]),
    ];
    if (!answerKey)
      children.push(
        ...pack.questions.flatMap((q, i) => [
          para(`${i + 1}. ${q.question}`, true),
          ...q.options.map((o, j) => para(`${j + 1}) ${o}`)),
          para("تلميح: " + q.hint),
        ]),
      );
    return await Packer.toBuffer(new WordDocument({ sections: [{ properties: {}, children }] }));
  }
  if (kind === "pptx") {
    const pptx = new PptxGenJS();
    pptx.layout = "LAYOUT_WIDE";
    pptx.author = "Zeta × Masari";
    pptx.subject = title;
    pptx.title = title;
    pptx.theme = { headFontFace: "Cairo", bodyFontFace: "Cairo" };
    function slide(heading: string, body: string) {
      const s = pptx.addSlide();
      s.background = { color: "0B1628" };
      s.addShape(pptx.ShapeType.rect, {
        x: 12.8,
        y: 0,
        w: 0.53,
        h: 7.5,
        fill: { color: "2DD4BF" },
        line: { color: "2DD4BF" },
      });
      s.addText(heading, {
        x: 0.6,
        y: 0.45,
        w: 11.5,
        h: 1,
        fontFace: "Cairo",
        fontSize: 28,
        color: "5EEAD4",
        align: "right",
        rtlMode: true,
        breakLine: false,
        fit: "shrink",
      });
      s.addText(plain(body), {
        x: 0.7,
        y: 1.6,
        w: 11.3,
        h: 4.9,
        fontSize: 21,
        color: "F8FAFC",
        align: "right",
        rtlMode: true,
        fit: "shrink",
        valign: "top",
      });
      s.addText("ZETA × MASARI", { x: 0.7, y: 7, w: 4, h: 0.2, fontSize: 9, color: "94A3B8" });
    }
    slide(title, "دليل دراسي قابل للتعديل");
    for (const sec of sections) {
      for (let i = 0; i < sec.body.length; i += 850)
        slide(
          sec.heading,
          sec.body.slice(i, i + 850) + (sec.pages.length ? "\nالمصدر: ص " + sec.pages.join("، ") : ""),
        );
    }
    return Buffer.from((await pptx.write({ outputType: "nodebuffer" })) as ArrayBuffer);
  }
  const book = new ExcelJS.Workbook();
  book.creator = "Zeta × Masari";
  const sheet = book.addWorksheet("ملخص", { views: [{ rightToLeft: true }] });
  sheet.columns = [
    { header: "العنوان", key: "heading", width: 30 },
    { header: "المحتوى", key: "body", width: 90 },
    { header: "الصفحات", key: "pages", width: 20 },
  ];
  for (const s of sections) sheet.addRow({ heading: s.heading, body: plain(s.body), pages: s.pages.join("، ") });
  const quiz = book.addWorksheet("مراجعة", { views: [{ rightToLeft: true }] });
  quiz.columns = [
    { header: "السؤال", width: 60 },
    { header: "إجابتي", width: 30 },
    { header: "الإجابة الصحيحة", width: 35 },
    { header: "صحيح (1/0)", width: 18 },
  ];
  pack.questions.forEach((q, i) =>
    quiz.addRow([
      q.question,
      "",
      answerKey ? q.options[q.answer] : "",
      ...(answerKey ? [{ formula: `IF(B${i + 2}=C${i + 2},1,0)` }] : []),
    ]),
  );
  if (answerKey && pack.questions.length)
    quiz.addRow(["مجموع الصحيح", "", "", { formula: `SUM(D2:D${pack.questions.length + 1})` }]);
  for (const sh of book.worksheets) {
    sh.getRow(1).font = { name: "Cairo", bold: true, color: { argb: "FFFFFFFF" } };
    sh.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
    sh.eachRow((row, n) => {
      row.alignment = { vertical: "top", horizontal: "right", wrapText: true };
      if (n > 1) row.font = { name: "Cairo", size: 12 };
    });
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}
