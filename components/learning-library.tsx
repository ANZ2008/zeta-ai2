"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBrowserSupabase } from "../lib/supabase";
import type { LearningPack, LearningJob, SourceDocument, SourcePage } from "../lib/learning";
import Markdown from "./markdown";
import FileEditor from "./file-editor";
import AssessmentRunner from "./assessment-runner";
import { assessmentSchema, type Assessment } from "../lib/assessment";
import { solutionReviewSchema } from "../lib/coaching";
import UsagePanel from "./usage-panel";
import type { OpenSource } from "./source-reader";
export type FileCapture = { id: string; text: string };
export default function LearningLibrary({
  onUsePack,
  onAsk,
  capture,
  active,
  accountId,
  onOpenSource,
  onAssessmentResult,
}: {
  onAssessmentResult: (result: import("../lib/assessment").AssessmentResult) => void;
  accountId: string;
  onOpenSource: (value: OpenSource) => void;
  onUsePack: (pack: LearningPack, subject: string) => void;
  onAsk: (doc: SourceDocument) => void;
  capture?: FileCapture | null;
  active?: boolean;
}) {
  const [editor, setEditor] = useState<LearningPack | null>(null),
    [rewriteId, setRewriteId] = useState(""),
    [assessment, setAssessment] = useState<Assessment | null>(null),
    [problem, setProblem] = useState(""),
    [solution, setSolution] = useState(""),
    [reviewId, setReviewId] = useState(""),
    [level, setLevel] = useState("intermediate"),
    [duration, setDuration] = useState(20);
  const [docs, setDocs] = useState<SourceDocument[]>([]),
    [jobs, setJobs] = useState<LearningJob[]>([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const [title, setTitle] = useState(""),
    [subject, setSubject] = useState("عام"),
    [pages, setPages] = useState<SourcePage[]>([]),
    [sourcePath, setSourcePath] = useState<string | null>(null),
    [query, setQuery] = useState(""),
    [fileText, setFileText] = useState(""),
    [format, setFormat] = useState("pdf");
  const uploadRef = useRef<HTMLInputElement>(null),
    resuming = useRef(new Set<string>()),
    ocrApplied = useRef(new Set<string>()),
    pendingOcr = useRef("");
  const client = getBrowserSupabase();
  async function api(url: string, body?: unknown) {
    const {
      data: { session },
    } = await client.auth.getSession();
    if (!session) throw new Error("انتهت الجلسة. أعد تسجيل الدخول.");
    const r = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + session.access_token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const value = await r.json();
    if (!r.ok) throw new Error(value.error || "تعذّر الاتصال.");
    return value;
  }
  const refresh = useCallback(async () => {
    try {
      const value = await api("/api/library");
      setDocs(value.documents);
      setJobs(value.jobs);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر فتح المكتبة.");
    }
  }, []);
  useEffect(() => {
    if (active !== false) void refresh();
  }, [refresh, active]);
  useEffect(() => {
    const active = jobs.some((j) => j.status === "queued" || j.status === "running");
    if (!active) return;
    const id = setInterval(() => void refresh(), 2500);
    return () => clearInterval(id);
  }, [jobs, refresh]);
  useEffect(() => {
    for (const job of jobs) {
      if (
        (job.status === "queued" || (job.status === "running" && Date.now() - Date.parse(job.updated_at) > 185000)) &&
        !resuming.current.has(job.id)
      ) {
        resuming.current.add(job.id);
        void api("/api/jobs/" + job.id, {}).catch(() => resuming.current.delete(job.id));
      }
      if (
        job.kind === "ocr" &&
        job.id === pendingOcr.current &&
        job.status === "completed" &&
        job.result &&
        "pages" in job.result &&
        !ocrApplied.current.has(job.id)
      ) {
        ocrApplied.current.add(job.id);
        setPages(job.result.pages);
        setNotice("اكتملت قراءة الصورة. راجع النص ورموز المعادلات قبل حفظه كدرس.");
      }
    }
  }, [jobs]);
  useEffect(() => {
    if (capture) {
      setFileText(capture.text.slice(0, 16000));
      setTitle("مستند من المحادثة");
      if (capture.text.length > 16000) setNotice("نُقلت أول 16 ألف حرف. قسّم المحتوى الطويل إلى ملفات منفصلة.");
    }
  }, [capture]);
  async function start(kind: string, input: Record<string, unknown>, docId?: string) {
    setBusy(true);
    setError("");
    try {
      const created = await api("/api/jobs", { kind, input, document_id: docId || null });
      setNotice(
        created.reused
          ? "استُخدمت الحزمة المحفوظة؛ لم يُرسل طلب جديد للذكاء الاصطناعي."
          : "بدأت المهمة. يمكنك الانتقال للدردشة؛ النتيجة تظهر هنا.",
      );
      await refresh();
      return created.id as string;
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر بدء المهمة.");
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    setBusy(true);
    setError("");
    setNotice("جارٍ قراءة الملف…");
    setPages([]);
    setSourcePath(null);
    setTitle(file.name.replace(/\.[^.]+$/, ""));
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("حد الملف 10 ميجابايت، والصورة 5 ميجابايت.");
      const {
        data: { session },
      } = await client.auth.getSession();
      if (!session) throw new Error("أعد تسجيل الدخول.");
      const path =
        session.user.id +
        "/sources/" +
        crypto.randomUUID() +
        "." +
        (file.name.split(".").pop()?.toLowerCase() || "bin");
      if (/\.(jpe?g|png|webp)$/i.test(file.name)) {
        if (file.size > 5 * 1024 * 1024) throw new Error("حد الصورة 5 ميجابايت.");
        const { error } = await client.storage.from("zeta-private").upload(path, file);
        if (error) throw new Error("تعذّر رفع الصورة.");
        setSourcePath(path);
        const ocrJob = await api("/api/jobs", { kind: "ocr", input: { path, title: file.name } });
        pendingOcr.current = ocrJob.id;
        setNotice("جارٍ استخراج النص من الصورة. سيظهر هنا للمراجعة.");
        await refresh();
        return;
      }
      let extracted: SourcePage[] = [];
      if (/\.pdf$/i.test(file.name)) {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
        const pdf = await loadingTask.promise;
        try {
          if (pdf.numPages > 100) throw new Error("قسّم الملف إلى أجزاء من 100 صفحة أو أقل.");
          let total = 0;
          for (let n = 1; n <= pdf.numPages; n++) {
            const page = await pdf.getPage(n);
            const content = await page.getTextContent();
            const text = content.items.map((item) => ("str" in item ? item.str : "")).join(" ");
            total += text.length;
            if (total > 120000) throw new Error("قسّم الملف؛ حد النص 120 ألف حرف.");
            extracted.push({ page: n, text: text.slice(0, 12000) });
          }
        } finally {
          await loadingTask.destroy();
        }
        if (!extracted.some((p) => p.text.trim().length > 20)) {
          if (extracted.length > 10)
            throw new Error("للدقة وتكلفة القراءة، قسّم PDF المصور إلى أجزاء من 10 صفحات أو أقل.");
          const { error } = await client.storage
            .from("zeta-private")
            .upload(path, file, { contentType: "application/pdf" });
          if (error) throw new Error("تعذّر رفع PDF المصور.");
          setSourcePath(path);
          const ocrJob = await api("/api/jobs", { kind: "ocr", input: { path, title: file.name } });
          pendingOcr.current = ocrJob.id;
          await refresh();
          setNotice("جارٍ استخراج نص PDF المصور. راجعه قبل حفظ الدرس.");
          return;
        }
        const { error } = await client.storage
          .from("zeta-private")
          .upload(path, file, { contentType: "application/pdf" });
        if (error) throw new Error("تعذّر حفظ ملف PDF.");
        setSourcePath(path);
      } else if (/\.(txt|md)$/i.test(file.name)) {
        const text = await file.text();
        if (text.length > 120000) throw new Error("حد النص 120 ألف حرف.");
        extracted = text.match(/[\s\S]{1,10000}/g)?.map((text, i) => ({ page: i + 1, text })) || [];
      } else throw new Error("اختر PDF أو TXT أو MD أو صورة JPG/PNG/WebP.");
      setPages(extracted);
      setNotice("راجع النص المستخرج قبل حفظ الدرس. صفحات النصوص الطويلة مقاطع اصطلاحية.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّرت قراءة الملف.");
      setNotice("");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!pages.some((p) => p.text.trim())) return;
    setBusy(true);
    try {
      const doc = await api("/api/library", { title: title || "درس جديد", subject, pages, source_path: sourcePath });
      setSelected(doc.id);
      setPages([]);
      setSourcePath(null);
      setNotice("حُفظ الدرس في مكتبتك الخاصة.");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر الحفظ.");
    } finally {
      setBusy(false);
    }
  }
  async function download(job: LearningJob) {
    try {
      const { url } = await api("/api/jobs/" + job.id);
      const a = document.createElement("a");
      a.href = url;
      a.rel = "noopener";
      a.click();
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذّر التنزيل.");
    }
  }
  const rewriteJob = jobs.find((j) => j.id === rewriteId && j.status === "completed"),
    rewriteValue = rewriteJob?.result as unknown as { body: string } | undefined;
  const reviewJob = jobs.find((j) => j.id === reviewId && j.status === "completed"),
    reviewValue = solutionReviewSchema.safeParse(reviewJob?.result);
  const doc = docs.find((d) => d.id === selected),
    packs = jobs.filter((j) => j.kind === "pack" && j.status === "completed" && j.document_id === selected),
    pack = packs[0]?.result as LearningPack | undefined;
  return (
    <section className="learning-space" dir="rtl">
      <header className="learning-hero">
        <span className="masari-tag">ZETA LEARNING STUDIO</span>
        <h1>من الدرس إلى الفهم والإنجاز</h1>
        <p>مصادرك، مراجعتك، وملفاتك في مساحة خاصة بك.</p>
        <div className="learning-steps">
          <span>١ أضف مصدرًا</span>
          <span>٢ افهم واختبر</span>
          <span>٣ نزّل ملفك</span>
        </div>
      </header>
      {error && (
        <p className="account-error" role="alert">
          {error}
          <button onClick={() => void refresh()}>إعادة الاتصال</button>
        </p>
      )}
      {notice && (
        <p className="masari-notice" role="status">
          {notice}
        </p>
      )}
      <div className="learning-columns">
        <aside className="masari-panel">
          <h2>دروسي</h2>
          <button disabled={busy} onClick={() => uploadRef.current?.click()}>
            إضافة PDF أو صورة أو نص
          </button>
          <input
            hidden
            ref={uploadRef}
            type="file"
            accept=".pdf,.txt,.md,.jpg,.jpeg,.png,.webp"
            onChange={(e) => {
              if (e.target.files?.[0]) void upload(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <p>حتى 30 درسًا · 100 صفحة و120 ألف حرف لكل درس. قراءة الكتابة اليدوية تحتاج مراجعتك.</p>
          {docs.map((d) => (
            <button
              className="lesson-item"
              aria-pressed={selected === d.id}
              key={d.id}
              onClick={() => {
                setSelected(d.id);
                setQuery("");
              }}
            >
              <strong>{d.title}</strong>
              <small>
                {d.subject} · {d.pages.length} صفحة
              </small>
            </button>
          ))}
        </aside>
        <div className="learning-main">
          {pages.length > 0 && (
            <article className="masari-panel">
              <h2>راجع المصدر قبل الحفظ</h2>
              <label>
                عنوان الدرس
                <input value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <label>
                المادة
                <input value={subject} maxLength={80} onChange={(e) => setSubject(e.target.value)} />
              </label>
              {pages.map((p, i) => (
                <details key={i} open={pages.length === 1}>
                  <summary>
                    صفحة {p.page} {p.text.length < 20 ? "— نص قليل؛ تحقق من الأصل" : ""}
                  </summary>
                  <textarea
                    aria-label={"نص صفحة " + p.page}
                    rows={5}
                    maxLength={12000}
                    value={p.text}
                    onChange={(e) => setPages((v) => v.map((x, n) => (n === i ? { ...x, text: e.target.value } : x)))}
                  />
                </details>
              ))}
              <button disabled={busy || !title.trim()} onClick={() => void save()}>
                حفظ الدرس الخاص
              </button>
            </article>
          )}
          {doc && (
            <article className="masari-panel">
              <h2>{doc.title}</h2>
              <button onClick={() => onOpenSource({ document: doc })}>افتح الدرس وأكمل القراءة</button>
              <label>
                مستوى التدريب
                <select value={level} onChange={(e) => setLevel(e.target.value)}>
                  <option value="beginner">تأسيس</option>
                  <option value="intermediate">متوسط</option>
                  <option value="advanced">متقدم</option>
                </select>
              </label>
              <label>
                مدة المحاكاة بالدقائق
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={duration}
                  onChange={(e) => setDuration(Math.min(120, Math.max(1, Number(e.target.value) || 20)))}
                />
              </label>
              <div className="masari-actions">
                {(["diagnostic", "practice", "exam"] as const).map((mode) => (
                  <button
                    key={mode}
                    disabled={busy}
                    onClick={() =>
                      void start(
                        "assessment",
                        { mode, durationSeconds: duration * 60, title: doc.title, level },
                        doc.id,
                      )
                    }
                  >
                    {{ diagnostic: "تشخيص من 5 أسئلة", practice: "تدريب متنوع", exam: "محاكاة اختبار مؤقت" }[mode]}
                  </button>
                ))}
              </div>
              <div className="masari-actions">
                <button disabled={busy} onClick={() => void start("pack", { title: doc.title }, doc.id)}>
                  أنشئ ملخصًا واختبارًا وبطاقات
                </button>
                <button onClick={() => onAsk(doc)}>اسأل المساعد عن هذا الدرس</button>
              </div>
              <label>
                بحث داخل المصدر
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن مفهوم أو قانون" />
              </label>
              <div className="source-pages">
                {doc.pages
                  .filter((p) => !query || p.text.includes(query))
                  .map((p) => (
                    <details key={p.page}>
                      <summary>صفحة {p.page}</summary>
                      <p>{p.text}</p>
                      <button onClick={() => onOpenSource({ document: doc, page: p.page, context: query })}>
                        فتح هذه الصفحة
                      </button>
                    </details>
                  ))}
              </div>
            </article>
          )}
          {pack && (
            <article className="masari-panel">
              <h2>{pack.title}</h2>
              <p>
                ملخص مولّد؛ راجعه مع المصدر. عند طول الدرس تُعالج أول 60 ألف حرف في الحزمة؛ البحث في الدردشة ينتقي صفحات
                السؤال.
              </p>
              {pack.sections.map((s, i) => (
                <div key={i}>
                  <h3>{s.heading}</h3>
                  <Markdown
                    onCitation={doc ? (page, context) => onOpenSource({ document: doc, page, context }) : undefined}
                  >
                    {s.body}
                  </Markdown>
                  <div className="masari-actions">
                    {s.pages.map((page) => (
                      <button key={page} onClick={() => doc && onOpenSource({ document: doc, page, context: s.body })}>
                        المصدر ص {page}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <div className="masari-actions">
                <button
                  onClick={() => {
                    setEditor(pack);
                    setRewriteId("");
                  }}
                >
                  حرر وعاين قبل التنزيل
                </button>
                <button onClick={() => onUsePack(pack, doc?.subject || "عام")}>
                  ابدأ الاختبار وأضف البطاقات لمساري
                </button>
                {["pdf", "docx", "pptx", "xlsx"].map((kind) => (
                  <button
                    disabled={busy}
                    key={kind}
                    onClick={() => void start(kind, { packId: packs[0].id, answers: false, title: pack.title })}
                  >
                    إنشاء {kind.toUpperCase()}
                  </button>
                ))}
                <button
                  disabled={busy}
                  onClick={() => void start("pdf", { packId: packs[0].id, answers: true, title: "مفتاح الإجابات" })}
                >
                  ملف الحلول PDF منفصل
                </button>
                <button
                  disabled={busy}
                  onClick={() => void start("xlsx", { packId: packs[0].id, answers: true, title: "التصحيح بمعادلات" })}
                >
                  جدول تصحيح Excel بمعادلات
                </button>
              </div>
            </article>
          )}
          {assessment && (
            <AssessmentRunner
              key={assessment.id}
              accountId={accountId}
              assessment={assessment}
              onFinish={(result) => {
                onAssessmentResult(result);
                void api("/api/assessment-results", { result })
                  .then(() => setNotice("حُفظ تقرير المحاولة في حسابك."))
                  .catch(() =>
                    setError("التقرير محفوظ على هذا الجهاز، وتعذّرت مزامنته. افتح التقرير مجددًا لإعادة المحاولة."),
                  );
              }}
            />
          )}
          {editor && (
            <FileEditor
              initial={editor}
              rewrite={rewriteValue ? { id: rewriteId, body: rewriteValue.body } : undefined}
              onCreate={(kind, draft) => void start(kind, { draft, title: draft.title })}
              onRewrite={(text, instruction) => {
                setRewriteId("");
                void start("rewrite", { text, instruction, title: "تحرير قسم" }).then((id) => id && setRewriteId(id));
              }}
            />
          )}
          <article className="masari-panel">
            <h2>راجع خطوات حلك</h2>
            <p>
              للصور: أضف الصورة من زر إضافة مصدر، راجع النص المستخرج ثم انسخه هنا. لا نعتبر الرموز المقروءة آليًا صحيحة
              دون مراجعتك.
            </p>
            <label>
              المسألة
              <textarea rows={3} maxLength={8000} value={problem} onChange={(e) => setProblem(e.target.value)} />
            </label>
            <label>
              حلك — خطوة في كل سطر
              <textarea rows={5} maxLength={8000} value={solution} onChange={(e) => setSolution(e.target.value)} />
            </label>
            <button
              disabled={busy || !problem.trim() || !solution.trim()}
              onClick={() =>
                void start("solution", { problem, solution, title: "مراجعة خطوات الحل" }).then(
                  (id) => id && setReviewId(id),
                )
              }
            >
              راجع القانون والوحدات والخطوات
            </button>
            {reviewValue.success && (
              <div>
                <p>{reviewValue.data.summary}</p>
                <p>القانون: {reviewValue.data.lawCheck}</p>
                <p>الوحدات: {reviewValue.data.unitsCheck}</p>
                {reviewValue.data.needsClarification ? (
                  <p>يلزم توضيح: {reviewValue.data.unclear.join("، ")}</p>
                ) : (
                  <p>
                    {reviewValue.data.firstErrorStep
                      ? "أول خطوة تحتاج مراجعة: " + reviewValue.data.firstErrorStep
                      : "لم يحدد المراجع خطأ مؤكدًا."}
                  </p>
                )}
                {reviewValue.data.steps.map((s) => (
                  <p key={s.index}>
                    الخطوة {s.index}: {s.feedback}
                  </p>
                ))}
                <details>
                  <summary>التلميح التالي</summary>
                  <Markdown>{reviewValue.data.nextHint}</Markdown>
                </details>
                <small>مراجعة بالذكاء الاصطناعي؛ لم تُتحقق الحسابات بأداة مستقلة.</small>
              </div>
            )}
          </article>
          <UsagePanel active={active} refreshKey={jobs.filter((j) => j.status === "completed").length} />
          <article className="masari-panel">
            <h2>اصنع ملفًا من محتواك</h2>
            <label>
              العنوان
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} />
            </label>
            <label>
              المحتوى
              <textarea
                rows={6}
                value={fileText}
                maxLength={16000}
                onChange={(e) => setFileText(e.target.value)}
                placeholder="الصق محتوى جاهزًا، أو انقل ردًا من المحادثة لإنشاء ملف قابل للتنزيل…"
              />
            </label>
            <label>
              نوع الملف
              <select value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="pdf">PDF</option>
                <option value="docx">Word</option>
                <option value="pptx">PowerPoint</option>
                <option value="xlsx">Excel</option>
              </select>
            </label>
            <button
              disabled={busy || !fileText.trim()}
              onClick={() => void start(format, { title: title || "مستند Zeta", text: fileText })}
            >
              إنشاء الملف
            </button>
            <button
              disabled={!fileText.trim()}
              onClick={() => {
                setRewriteId("");
                setEditor({
                  title: title || "مستند Zeta",
                  sections: (fileText.match(/[\s\S]{1,4000}/g) || []).map((body, i) => ({
                    heading: "قسم " + (i + 1),
                    body,
                    pages: [],
                  })),
                  questions: [],
                  cards: [],
                });
              }}
            >
              تحرير ومعاينة المحتوى أولًا
            </button>
            <small>
              ينسق المحتوى كما هو؛ لا يراجع صحته تلقائيًا. ملفات Office قابلة للتعديل، وقد تحتاج تثبيت Cairo على جهازك.
            </small>
          </article>
          <article className="masari-panel">
            <h2>مهامي وملفاتي</h2>
            <button onClick={() => void refresh()}>تحديث</button>
            <p>تستمر المهمة بعد الانتقال. إذا توقف التنفيذ، ارجع هنا لاستئنافه؛ حتى 3 محاولات. 8 مهام كل 15 دقيقة.</p>
            {jobs.map((j) => (
              <div className="learning-job" key={j.id}>
                <div>
                  <strong>{j.input.title || j.kind.toUpperCase()}</strong>
                  <small>
                    {
                      (
                        {
                          queued: "في الانتظار",
                          running: "جارٍ الإنشاء",
                          completed: "اكتملت",
                          failed: "تعثرت",
                        } as Record<string, string>
                      )[j.status]
                    }{" "}
                    · {j.kind.toUpperCase()}
                  </small>
                  {j.error && <p role="alert">{j.error}</p>}
                </div>
                {j.kind === "assessment" && j.status === "completed" && (
                  <button
                    onClick={() => {
                      const parsed = assessmentSchema.safeParse(j.result);
                      if (parsed.success) setAssessment(parsed.data);
                      else setError("تعذّر فتح الاختبار. أعد توليده.");
                    }}
                  >
                    فتح الاختبار والتقرير
                  </button>
                )}
                {j.kind === "solution" && j.status === "completed" && (
                  <button onClick={() => setReviewId(j.id)}>عرض مراجعة الحل</button>
                )}
                {j.kind === "ocr" && j.status === "completed" && j.result && "pages" in j.result && (
                  <button
                    onClick={() => {
                      if (j.result && "pages" in j.result) {
                        setPages(j.result.pages);
                        setTitle(j.input.title || "درس مستخرج");
                        setSourcePath(null);
                      }
                    }}
                  >
                    مراجعة النص المستخرج
                  </button>
                )}
                {j.status === "completed" && j.artifact_path && (
                  <button onClick={() => void download(j)}>تنزيل الملف</button>
                )}
                {(j.status === "failed" ||
                  (j.status === "running" && Date.now() - Date.parse(j.updated_at) > 185000)) &&
                  j.attempts < 3 && (
                    <button
                      onClick={() =>
                        void api("/api/jobs/" + j.id, {})
                          .then(refresh)
                          .catch((e) => setError(e.message))
                      }
                    >
                      استئناف المهمة
                    </button>
                  )}
              </div>
            ))}
          </article>
        </div>
      </div>
    </section>
  );
}
