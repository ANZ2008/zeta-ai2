"use client";
import { useEffect, useState } from "react";
import type { LearningPack } from "../lib/learning";
import Markdown from "./markdown";
export default function FileEditor({
  initial,
  onCreate,
  onRewrite,
  rewrite,
}: {
  initial: LearningPack;
  onCreate: (kind: string, draft: LearningPack) => void;
  onRewrite: (body: string, instruction: string) => void;
  rewrite?: { id: string; body: string };
}) {
  const [draft, setDraft] = useState(initial),
    [section, setSection] = useState(0),
    [instruction, setInstruction] = useState("اختصر هذا الجزء مع الحفاظ على الحقائق"),
    [rewriteSection, setRewriteSection] = useState(0),
    [mode, setMode] = useState<"edit" | "preview">("edit");
  useEffect(() => {
    setDraft(initial);
    setSection(0);
  }, [initial]);
  function edit(body: string) {
    setDraft((d) => ({ ...d, sections: d.sections.map((s, i) => (i === section ? { ...s, body } : s)) }));
  }
  return (
    <article className="masari-panel file-editor">
      <header>
        <h2>محرر الملف ومعاينة المحتوى</h2>
        <div className="masari-actions">
          <button aria-pressed={mode === "edit"} onClick={() => setMode("edit")}>
            تحرير
          </button>
          <button aria-pressed={mode === "preview"} onClick={() => setMode("preview")}>
            معاينة المحتوى
          </button>
        </div>
      </header>
      <p>هذه معاينة المحتوى؛ توزيع صفحات PDF النهائي قد يختلف، وملفات Office قابلة للتعديل.</p>
      {mode === "edit" ? (
        <>
          <label>
            عنوان الملف
            <input
              maxLength={160}
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
            />
          </label>
          <label>
            القسم
            <select value={section} onChange={(e) => setSection(Number(e.target.value))}>
              {draft.sections.map((s, i) => (
                <option key={i} value={i}>
                  {s.heading}
                </option>
              ))}
            </select>
          </label>
          <label>
            عنوان القسم
            <input
              value={draft.sections[section]?.heading || ""}
              maxLength={160}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  sections: d.sections.map((s, i) => (i === section ? { ...s, heading: e.target.value } : s)),
                }))
              }
            />
          </label>
          <label>
            نص القسم
            <textarea
              rows={7}
              value={draft.sections[section]?.body || ""}
              maxLength={4000}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <label>
            تعديل بمساعدة الذكاء الاصطناعي
            <input maxLength={600} value={instruction} onChange={(e) => setInstruction(e.target.value)} />
          </label>
          <button
            disabled={!instruction.trim() || !draft.sections[section]?.body.trim()}
            onClick={() => {
              setRewriteSection(section);
              onRewrite(draft.sections[section].body, instruction);
            }}
          >
            اقترح تعديل هذا القسم
          </button>
          {rewrite && (
            <details open>
              <summary>اقتراح تعديل؛ لن يطبق حتى تختاره</summary>
              <Markdown>{rewrite.body}</Markdown>
              <button
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    sections: d.sections.map((s, i) => (i === rewriteSection ? { ...s, body: rewrite.body } : s)),
                  }))
                }
              >
                تطبيق الاقتراح على القسم المطلوب
              </button>
            </details>
          )}
        </>
      ) : (
        <div className="file-preview" dir="rtl">
          <h1>{draft.title}</h1>
          {draft.sections.map((s, i) => (
            <section key={i}>
              <h2>{s.heading}</h2>
              <Markdown>{s.body}</Markdown>
              {s.pages.length > 0 && <small>المصدر: ص {s.pages.join("، ")}</small>}
            </section>
          ))}
        </div>
      )}
      <div className="masari-actions">
        {["pdf", "docx", "pptx", "xlsx"].map((kind) => (
          <button
            key={kind}
            disabled={!draft.title.trim() || draft.sections.some((s) => !s.heading.trim() || !s.body.trim())}
            onClick={() => onCreate(kind, draft)}
          >
            تنزيل النسخة المعدلة {kind.toUpperCase()}
          </button>
        ))}
      </div>
      <small>عدّل الأقسام ثم أنشئ نسخة جديدة؛ الملف السابق لا يُستبدل.</small>
    </article>
  );
}
