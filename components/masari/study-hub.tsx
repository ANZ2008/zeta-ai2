"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { adaptReview, type LearningPack } from "../../lib/learning";
import Markdown from "../markdown";
import StudyLab from "./study-lab";
import {
  dateKey,
  restoreStudy,
  studyCommand,
  studyStats,
  validQuestion,
  type StudyState,
  type QuizQuestion,
} from "../../lib/study";
import { getBrowserSupabase } from "../../lib/supabase";
import { readChatStream } from "../../lib/chat-stream";

export type StudyCapture = {
  id: string;
  kind: "task" | "cards" | "quiz" | "pack" | "assessment-result";
  result?: import("../../lib/assessment").AssessmentResult;
  content: string;
  pack?: LearningPack;
  subject?: string;
};
type Timer = { id: string; seconds: number; remaining: number; endsAt: number | null; subject: string };

export default function StudyHub({
  initial,
  onChange,
  accountId,
  capture,
  onBusyChange,
}: {
  initial: unknown;
  onChange: (value: StudyState) => void;
  accountId: string;
  capture?: StudyCapture | null;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [data, setData] = useState<StudyState>(() => restoreStudy(initial));
  const latest = useRef(data);
  const [view, setView] = useState<"today" | "lab" | "quiz" | "report">("today");
  const [notice, setNotice] = useState("");
  const [lesson, setLesson] = useState("");
  const [subject, setSubject] = useState(data.subjects[0]?.name || "");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const processed = useRef("");
  const [timer, setTimer] = useState<Timer>({ id: "", seconds: 1500, remaining: 1500, endsAt: null, subject: "" });
  const [timerReady, setTimerReady] = useState(false);
  const [clock, setClock] = useState(Date.now());
  const importRef = useRef<HTMLInputElement>(null);
  const stats = studyStats(data);
  function update(next: StudyState) {
    latest.current = next;
    setData(next);
    onChange(next);
  }
  useEffect(() => {
    onBusyChange?.(aiBusy);
    return () => onBusyChange?.(false);
  }, [aiBusy, onBusyChange]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("zeta:focus:" + accountId) || "null") as Timer | null;
      if (
        saved &&
        typeof saved.id === "string" &&
        Number.isFinite(saved.seconds) &&
        saved.seconds >= 300 &&
        saved.seconds <= 5400 &&
        Number.isFinite(saved.remaining) &&
        saved.remaining >= 0 &&
        saved.remaining <= saved.seconds &&
        typeof saved.subject === "string"
      ) {
        setTimer({
          ...saved,
          remaining: saved.endsAt ? Math.max(0, Math.ceil((saved.endsAt - Date.now()) / 1000)) : saved.remaining,
        });
      }
    } catch {}
    setTimerReady(true);
  }, [accountId]);
  useEffect(() => {
    if (timerReady)
      try {
        localStorage.setItem("zeta:focus:" + accountId, JSON.stringify(timer));
      } catch {}
  }, [timer, timerReady, accountId]);
  useEffect(() => {
    if (!timer.endsAt) return;
    const id = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timer.endsAt]);
  const remaining = timer.endsAt ? Math.max(0, Math.ceil((timer.endsAt - clock) / 1000)) : timer.remaining;
  useEffect(() => {
    if (timer.endsAt && remaining === 0) {
      setTimer((t) => ({ ...t, endsAt: null, remaining: 0 }));
      setNotice("انتهت جلسة التركيز. احفظ الجلسة لتُضاف إلى تقدمك.");
    }
  }, [remaining, timer.endsAt]);
  useEffect(() => {
    if (!capture || processed.current === capture.id) return;
    processed.current = capture.id;
    if (capture.kind === "assessment-result" && capture.result) {
      const r = capture.result;
      if (!latest.current.attempts.some((a) => a.id === r.id)) {
        const wrong = r.wrong
          .filter((q) => q.type !== "short")
          .map((q) => ({
            question: q.question,
            options: q.type === "choice" || q.type === "boolean" ? q.options : [q.expected],
            answer: q.type === "choice" || q.type === "boolean" ? q.answerIndex : 0,
            hint: q.hint,
            explanation: q.explanation,
            page: q.page,
          }));
        const next = adaptReview(latest.current, r.subject, wrong);
        update({
          ...next,
          attempts: [
            ...latest.current.attempts,
            { id: r.id, at: r.at, subject: r.subject, correct: r.correct, total: r.total },
          ].slice(-100),
        });
      }
      return;
    }
    if (capture.kind === "pack" && capture.pack) {
      const pack = capture.pack,
        subjectName = capture.subject || "عام";
      let next = latest.current;
      if (!next.subjects.some((s) => s.name === subjectName))
        next = {
          ...next,
          subjects: [...next.subjects, { id: crypto.randomUUID(), name: subjectName, color: "#57c6bb" }],
        };
      for (const card of pack.cards) {
        if (!next.flashcards.some((c) => c.question === card.question && c.subject === subjectName))
          next = studyCommand(next, "POST", {
            kind: "flashcard",
            subject: subjectName,
            question: card.question,
            answer: card.answer + " (ص " + card.page + ")",
          });
      }
      update({
        ...next,
        quiz: {
          id: crypto.randomUUID(),
          subject: subjectName,
          questions: pack.questions.map((q) => ({ ...q, explanation: q.explanation + " (ص " + q.page + ")" })),
        },
      });
      setSubject(subjectName);
      setView("quiz");
      setNotice("أُضيفت البطاقات والاختبار من الدرس. أخطاؤك ستدخل خطة المراجعة.");
      return;
    }
    setLesson(capture.content.slice(0, 12000));
    setView(capture.kind === "task" ? "today" : "quiz");
    if (capture.kind === "task") {
      update({
        ...latest.current,
        tasks: [
          ...latest.current.tasks,
          {
            id: crypto.randomUUID(),
            title: capture.content.slice(0, 180),
            subject: subject || "عام",
            date: dateKey(),
            minutes: 25,
            done: false,
          },
        ].slice(-500),
      });
      setNotice("أضيف الرد كمهمة قابلة للتعديل في مسارك اليومي.");
    } else
      setNotice(
        "نُقل الرد إلى حقل المحتوى. اختر المادة ثم أنشئ " +
          (capture.kind === "cards" ? "بطاقات" : "اختبارًا") +
          " من النص.",
      );
    // Capture is a one-shot user action. State is read through latest to avoid repeats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capture]);

  async function command(method: string, body?: unknown, url?: string) {
    const next = studyCommand(latest.current, method, body, url);
    update(next);
    return true;
  }
  function addSubject(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const name = String(fd.get("name") || "")
      .trim()
      .slice(0, 60);
    if (!name || data.subjects.some((x) => x.name === name)) {
      setNotice("اكتب مادة جديدة.");
      return;
    }
    update({
      ...data,
      subjects: [
        ...data.subjects,
        { id: crypto.randomUUID(), name, color: String(fd.get("color") || "#57c6bb") },
      ].slice(-50),
    });
    setSubject(name);
    form.reset();
  }
  function addTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      fd = new FormData(form);
    const title = String(fd.get("title") || "").trim();
    if (!title) return;
    update({
      ...data,
      tasks: [
        ...data.tasks,
        {
          id: crypto.randomUUID(),
          title: title.slice(0, 180),
          subject: String(fd.get("subject") || "عام"),
          date: String(fd.get("date") || dateKey()),
          minutes: Math.max(5, Math.min(180, Number(fd.get("minutes")) || 25)),
          done: false,
        },
      ].slice(-500),
    });
    form.reset();
  }
  function saveFocus() {
    const spent = Math.floor((timer.seconds - remaining) / 60);
    if (!timer.id || spent < 1) {
      setNotice("أكمل دقيقة فعلية على الأقل قبل حفظ الجلسة.");
      return;
    }
    if (latest.current.sessions.some((s) => s.id === timer.id)) {
      setNotice("هذه الجلسة محفوظة بالفعل.");
      return;
    }
    update({
      ...latest.current,
      sessions: [
        ...latest.current.sessions,
        { id: timer.id, subject: timer.subject || subject || "عام", minutes: spent, at: new Date().toISOString() },
      ].slice(-500),
    });
    setTimer({ id: "", seconds: timer.seconds, remaining: timer.seconds, endsAt: null, subject: "" });
    setNotice("حُفظت " + spent + " دقيقة تركيز في حسابك.");
  }
  function exportData() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ format: "zeta-masari-v1", study: data }, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "zeta-masari.json";
    a.click();
    URL.revokeObjectURL(url);
  }
  async function importData(file: File) {
    if (file.size > 2 * 1024 * 1024) {
      setNotice("حد ملف الاستيراد 2 ميجابايت.");
      return;
    }
    try {
      const parsed = JSON.parse(await file.text());
      const source = parsed.study || parsed.data || parsed;
      if (
        !Array.isArray(source.subjects) ||
        !source.subjects.every((s: unknown) => s && typeof s === "object" && "name" in s && typeof s.name === "string")
      )
        throw Error();
      if (!confirm("سيستبدل الاستيراد بيانات الدراسة الحالية. صدّر نسختك أولًا. هل تتابع؟")) return;
      const restored = restoreStudy(source);
      update(restored);
      setSubject(restored.subjects[0]?.name || "");
      setNotice("تم استيراد بيانات مساري إلى حسابك.");
    } catch {
      setNotice("تعذّر استيراد الملف. اختر تصدير JSON من مساري أو Zeta.");
    }
  }
  async function generate(kind: "quiz" | "cards") {
    if (aiBusy) return;
    if (!subject || !lesson.trim()) {
      setAiError("اختر مادة واكتب نص الدرس أولًا.");
      return;
    }
    setAiBusy(true);
    setAiError("");
    const controller = new AbortController();
    abort.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 55000);
    try {
      const {
        data: { session },
      } = await getBrowserSupabase().auth.getSession();
      if (!session) throw new Error("انتهت الجلسة. سجّل الدخول مجددًا.");
      const instruction =
        kind === "quiz"
          ? 'أعد JSON فقط بالشكل {"questions":[{"question":"سؤال","options":["أ","ب","ج","د"],"answer":0,"hint":"تلميح دون كشف الإجابة","explanation":"الشرح"}]}. أنشئ 5 إلى 10 أسئلة اختيار من متعدد من النص فقط. answer فهرس صحيح بين 0 و3. كل سؤال له إجابة واحدة. لا تستخدم Markdown.'
          : 'أعد JSON فقط بالشكل {"cards":[{"question":"السؤال","answer":"الإجابة"}]}. أنشئ 5 إلى 10 بطاقات من النص فقط، دون اختلاق معلومات أو استخدام Markdown.';
      const response = await fetch("/api/chat", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token },
        body: JSON.stringify({
          messages: [{ role: "user", content: "المادة: " + subject + "\nالنص:\n" + lesson.slice(0, 12000) }],
          systemPrompt: instruction,
          webSearch: false,
        }),
      });
      let result = "";
      await readChatStream(response, (text) => {
        result += text;
      });
      const value = JSON.parse(
        result
          .trim()
          .replace(/^\x60{3}(?:json)?\s*/i, "")
          .replace(/\x60{3}\s*$/, ""),
      );
      if (kind === "quiz") {
        if (
          !Array.isArray(value.questions) ||
          value.questions.length < 1 ||
          value.questions.length > 20 ||
          !value.questions.every(validQuestion)
        )
          throw new Error("صيغة الأسئلة غير صالحة. حاول مجددًا.");
        update({ ...latest.current, quiz: { id: crypto.randomUUID(), subject, questions: value.questions } });
        setNotice("أُنشئ الاختبار من نصك. راجع صحة الأسئلة عند الحاجة.");
      } else {
        if (
          !Array.isArray(value.cards) ||
          !value.cards.length ||
          value.cards.length > 20 ||
          !value.cards.every(
            (c: { question?: unknown; answer?: unknown }) =>
              typeof c.question === "string" && typeof c.answer === "string",
          )
        )
          throw new Error("صيغة البطاقات غير صالحة. حاول مجددًا.");
        let next = latest.current;
        for (const card of value.cards) next = studyCommand(next, "POST", { kind: "flashcard", subject, ...card });
        update(next);
        setNotice("أضيفت البطاقات للمراجعة المتباعدة في مختبر مساري.");
      }
    } catch (e) {
      setAiError(
        controller.signal.aborted
          ? "انتهت مهلة الاتصال. النص محفوظ؛ أعد المحاولة."
          : e instanceof Error
            ? e.message
            : "تعذّر توليد المحتوى.",
      );
    } finally {
      clearTimeout(timeout);
      setAiBusy(false);
      abort.current = null;
    }
  }
  const tasksToday = data.tasks.filter((t) => !t.done && t.date <= dateKey());
  const nextExam = [...data.exams]
    .filter((e) => new Date(e.examAt) > new Date())
    .sort((a, b) => +new Date(a.examAt) - +new Date(b.examAt))[0];

  return (
    <div className="masari-surface" dir="rtl">
      <header className="masari-header">
        <div>
          <span className="masari-tag">ZETA × MASARI</span>
          <h1>مسارك الدراسي، خطوة بخطوة</h1>
          <p>خطة واضحة، تركيز، مراجعة، وتقدم محفوظ في حسابك.</p>
        </div>
        <div className="masari-actions">
          <button onClick={exportData}>تصدير بيانات الدراسة</button>
          <button onClick={() => importRef.current?.click()}>استيراد بيانات مساري</button>
          <input
            ref={importRef}
            hidden
            type="file"
            accept=".json"
            onChange={(e) => {
              if (e.target.files?.[0]) void importData(e.target.files[0]);
              e.target.value = "";
            }}
          />
        </div>
      </header>
      <nav className="masari-tabs" aria-label="أدوات مساري">
        {(
          [
            ["today", "مساري اليوم"],
            ["lab", "مختبر الدراسة"],
            ["quiz", "الاختبارات الذكية"],
            ["report", "تقدمي الأسبوعي"],
          ] as const
        ).map(([key, label]) => (
          <button key={key} aria-pressed={view === key} onClick={() => setView(key)}>
            {label}
          </button>
        ))}
      </nav>
      {notice && (
        <div className="masari-notice" role="status">
          {notice}
          <button aria-label="إغلاق التنبيه" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {view === "today" && (
        <section className="masari-content">
          <div className="masari-stats">
            <article>
              <small>تركيز اليوم</small>
              <strong>
                {stats.today} / {data.dailyGoal}
              </strong>
              <span>دقيقة</span>
            </article>
            <article>
              <small>تركيز آخر 7 أيام</small>
              <strong>{stats.weekly}</strong>
              <span>دقيقة مسجلة</span>
            </article>
            <article>
              <small>سلسلة الاستمرار</small>
              <strong>{stats.streak}</strong>
              <span>يوم</span>
            </article>
            <article>
              <small>نقاط مساري</small>
              <strong>{stats.points}</strong>
              <span>من مهام وجلسات منجزة</span>
            </article>
          </div>
          <div className="masari-columns">
            <article className="masari-panel">
              <span className="masari-tag">خطوتك الآن</span>
              <h2>{tasksToday[0]?.title || "ابدأ بمهمة صغيرة اليوم"}</h2>
              <p>
                {tasksToday[0]
                  ? tasksToday[0].subject + " · " + tasksToday[0].minutes + " دقيقة"
                  : "أضف مادة ومهمة لتبني مسار اليوم."}
              </p>
              {tasksToday[0] && (
                <button
                  className="masari-primary"
                  onClick={() =>
                    update({
                      ...data,
                      tasks: data.tasks.map((t) => (t.id === tasksToday[0].id ? { ...t, done: true } : t)),
                    })
                  }
                >
                  أنجزت هذه الخطوة
                </button>
              )}
              {nextExam && (
                <p>
                  الاختبار القادم: {nextExam.subject} — {nextExam.title} ·{" "}
                  {new Date(nextExam.examAt).toLocaleDateString("ar-SA", { calendar: "gregory" })}
                </p>
              )}
            </article>
            <article className="masari-panel">
              <h2>جلسة تركيز</h2>
              <div className="focus-time" role="timer" aria-label="وقت التركيز المتبقي">
                {Math.floor(remaining / 60)
                  .toString()
                  .padStart(2, "0")}
                :{(remaining % 60).toString().padStart(2, "0")}
              </div>
              <div className="masari-form-row">
                <label>
                  المادة
                  <select disabled={Boolean(timer.id)} value={subject} onChange={(e) => setSubject(e.target.value)}>
                    <option value="">اختر المادة</option>
                    {data.subjects.map((s) => (
                      <option key={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  دقائق
                  <input
                    type="number"
                    min={5}
                    max={90}
                    value={timer.seconds / 60}
                    disabled={Boolean(timer.id)}
                    onChange={(e) => {
                      const seconds = Math.max(5, Math.min(90, Number(e.target.value) || 25)) * 60;
                      setTimer({ ...timer, seconds, remaining: seconds });
                    }}
                  />
                </label>
              </div>
              <div className="masari-actions">
                <button
                  onClick={() => {
                    setClock(Date.now());
                    setTimer((t) => ({
                      ...t,
                      id: t.id || crypto.randomUUID(),
                      subject: t.subject || subject,
                      remaining,
                      endsAt: t.endsAt ? null : Date.now() + remaining * 1000,
                    }));
                  }}
                  disabled={!remaining}
                >
                  {timer.endsAt ? "إيقاف مؤقت" : "بدء / متابعة"}
                </button>
                <button onClick={saveFocus}>حفظ الوقت المنجز</button>
                <button
                  onClick={() => {
                    if (confirm("إلغاء الجلسة دون حفظ؟"))
                      setTimer({ ...timer, id: "", remaining: timer.seconds, endsAt: null });
                  }}
                >
                  إلغاء
                </button>
              </div>
              <small>يُحفظ الوقت المنقضي فعليًا. الجلسة المكتملة تنتظر تأكيدك للحفظ.</small>
            </article>
          </div>
          <article className="masari-panel">
            <h2>موادي الدراسية</h2>
            <div className="subject-tags">
              {data.subjects.map((s) => (
                <span key={s.id} style={{ borderColor: s.color }}>
                  {s.name}
                </span>
              ))}
            </div>
            <form className="masari-form-row" onSubmit={addSubject}>
              <input
                name="name"
                aria-label="اسم المادة الجديدة"
                required
                maxLength={60}
                placeholder="أضف مادة، مثل الفيزياء"
              />
              <input type="color" name="color" defaultValue="#57c6bb" aria-label="لون المادة" />
              <button>إضافة مادة</button>
            </form>
          </article>
          <article className="masari-panel">
            <h2>أهدافي الدراسية</h2>
            <form
              className="masari-form-row"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  fd = new FormData(form);
                update({
                  ...data,
                  goals: [
                    ...data.goals,
                    {
                      id: crypto.randomUUID(),
                      title: String(fd.get("title") || "").slice(0, 180),
                      subject: String(fd.get("subject") || "عام"),
                      targetDate: String(fd.get("targetDate") || ""),
                      progress: 0,
                      status: "active",
                    },
                  ].slice(-100),
                });
                form.reset();
              }}
            >
              <input
                name="title"
                aria-label="عنوان الهدف"
                placeholder="هدف أريد الوصول إليه"
                required
                maxLength={180}
              />
              <select name="subject" aria-label="مادة الهدف">
                <option>عام</option>
                {data.subjects.map((s) => (
                  <option key={s.id}>{s.name}</option>
                ))}
              </select>
              <input name="targetDate" aria-label="تاريخ الهدف" type="date" />
              <button>إضافة هدف</button>
            </form>
            {data.goals.map((g) => (
              <div className="study-goal" key={g.id}>
                <h3>{g.title}</h3>
                <p>
                  {g.subject} · {g.targetDate || "دون موعد"} · {g.progress}% حسب تحديثك
                </p>
                <input
                  aria-label={"تقدم " + g.title}
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={g.progress}
                  onChange={(e) =>
                    update({
                      ...data,
                      goals: data.goals.map((x) =>
                        x.id === g.id
                          ? {
                              ...x,
                              progress: Number(e.target.value),
                              status: Number(e.target.value) === 100 ? "completed" : "active",
                            }
                          : x,
                      ),
                    })
                  }
                />
                <button
                  onClick={() => {
                    if (confirm("حذف الهدف؟")) update({ ...data, goals: data.goals.filter((x) => x.id !== g.id) });
                  }}
                >
                  حذف الهدف
                </button>
              </div>
            ))}
          </article>
          <article className="masari-panel">
            <h2>جدول حصصي</h2>
            <form
              className="masari-form-row"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  fd = new FormData(form),
                  start = String(fd.get("startTime")),
                  end = String(fd.get("endTime"));
                if (end <= start) {
                  setNotice("وقت نهاية الحصة يجب أن يأتي بعد بدايتها.");
                  return;
                }
                update({
                  ...data,
                  schedule: [
                    ...data.schedule,
                    {
                      id: crypto.randomUUID(),
                      subject: String(fd.get("subject")),
                      dayOfWeek: Number(fd.get("dayOfWeek")),
                      startTime: start,
                      endTime: end,
                    },
                  ].slice(-100),
                });
                form.reset();
              }}
            >
              <select name="subject" aria-label="مادة الحصة" required>
                {data.subjects.map((s) => (
                  <option key={s.id}>{s.name}</option>
                ))}
              </select>
              <select name="dayOfWeek" aria-label="يوم الحصة">
                {["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"].map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <input name="startTime" aria-label="بداية الحصة" type="time" required />
              <input name="endTime" aria-label="نهاية الحصة" type="time" required />
              <button disabled={!data.subjects.length}>إضافة حصة</button>
            </form>
            {data.schedule
              .slice()
              .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime))
              .map((s) => (
                <p key={s.id}>
                  {["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"][s.dayOfWeek]} · {s.subject}{" "}
                  ·{" "}
                  <span dir="ltr">
                    {s.startTime} – {s.endTime}
                  </span>{" "}
                  <button
                    onClick={() => {
                      if (confirm("حذف الحصة؟"))
                        update({ ...data, schedule: data.schedule.filter((x) => x.id !== s.id) });
                    }}
                  >
                    حذف
                  </button>
                </p>
              ))}
          </article>
          <article className="masari-panel">
            <h2>مسار اليوم والمهام القادمة</h2>
            <form className="masari-form-row" onSubmit={addTask}>
              <input name="title" aria-label="عنوان المهمة" placeholder="ما الخطوة التالية؟" required maxLength={180} />
              <select name="subject" aria-label="مادة المهمة">
                {data.subjects.map((s) => (
                  <option key={s.id}>{s.name}</option>
                ))}
                <option>عام</option>
              </select>
              <input name="date" aria-label="موعد المهمة" type="date" defaultValue={dateKey()} required />
              <input name="minutes" aria-label="دقائق المهمة" type="number" defaultValue={25} min={5} max={180} />
              <button>إضافة مهمة</button>
            </form>
            <div className="study-tasks">
              {[...data.tasks]
                .sort((a, b) => a.date.localeCompare(b.date))
                .map((t) => (
                  <div key={t.id} className={t.done ? "done" : ""}>
                    <input
                      type="checkbox"
                      aria-label={"إنجاز " + t.title}
                      checked={t.done}
                      onChange={(e) =>
                        update({
                          ...data,
                          tasks: data.tasks.map((x) => (x.id === t.id ? { ...x, done: e.target.checked } : x)),
                        })
                      }
                    />
                    <span>
                      <strong>{t.title}</strong>
                      <small>
                        {t.subject} · {t.date} · {t.minutes} دقيقة
                      </small>
                    </span>
                    <button
                      onClick={() => {
                        const title = prompt("عنوان المهمة", t.title);
                        if (title?.trim())
                          update({
                            ...data,
                            tasks: data.tasks.map((x) =>
                              x.id === t.id ? { ...x, title: title.trim().slice(0, 180) } : x,
                            ),
                          });
                      }}
                    >
                      تعديل
                    </button>
                    <button
                      aria-label={"حذف " + t.title}
                      onClick={() => {
                        if (confirm("حذف المهمة؟")) update({ ...data, tasks: data.tasks.filter((x) => x.id !== t.id) });
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
            </div>
          </article>
        </section>
      )}
      {view === "lab" && <StudyLab data={data} onCommand={command} />}
      {view === "quiz" && (
        <section className="masari-content">
          <article className="masari-panel">
            <span className="masari-tag">من فهم الدرس إلى اختبار نفسك</span>
            <h2>حوّل محتواك إلى أسئلة وبطاقات</h2>
            <label>
              المادة
              <select value={subject} onChange={(e) => setSubject(e.target.value)}>
                <option value="">اختر المادة</option>
                {data.subjects.map((s) => (
                  <option key={s.id}>{s.name}</option>
                ))}
              </select>
            </label>
            <label>
              نص الدرس
              <textarea
                aria-label="محتوى الدرس للاختبار"
                rows={8}
                maxLength={12000}
                value={lesson}
                onChange={(e) => setLesson(e.target.value)}
                placeholder="الصق ملخص الدرس أو انقل ردًا من الدردشة…"
              />
            </label>
            <div className="masari-actions">
              <button disabled={aiBusy} onClick={() => void generate("quiz")}>
                {aiBusy ? "جارٍ التوليد…" : "إنشاء اختبار تفاعلي"}
              </button>
              <button disabled={aiBusy} onClick={() => void generate("cards")}>
                إنشاء بطاقات مراجعة
              </button>
              {aiBusy && <button onClick={() => abort.current?.abort()}>إيقاف</button>}
            </div>
            {aiError && (
              <p className="account-error" role="alert">
                {aiError}
              </p>
            )}
            <p>الأسئلة مولدة من النص وليست أسئلة رسمية. راجع الإجابات المهمة مع مرجعك.</p>
          </article>
          {data.quiz && (
            <QuizRunner
              key={data.quiz.id}
              questions={data.quiz.questions}
              onFinish={(correct, total, wrong) => {
                const adapted = adaptReview(
                  latest.current,
                  data.quiz!.subject,
                  wrong.map((q) => ({ ...q, page: 1 })),
                );
                update({
                  ...adapted,
                  attempts: [
                    ...latest.current.attempts,
                    {
                      id: crypto.randomUUID(),
                      at: new Date().toISOString(),
                      subject: data.quiz!.subject,
                      correct,
                      total,
                    },
                  ].slice(-100),
                });
                setNotice("حُفظت النتيجة، وأضيفت الأخطاء الجديدة إلى دفتر الأخطاء وخطة الغد.");
              }}
            />
          )}
        </section>
      )}
      {view === "report" && (
        <section className="masari-content">
          <article className="masari-panel">
            <h2>تقريرك من بياناتك الفعلية</h2>
            <p>
              أنجزت {data.tasks.filter((t) => t.done).length} مهمة وسجلت {stats.weekly} دقيقة خلال آخر 7 أيام.
            </p>
            <label>
              هدف التركيز اليومي بالدقائق
              <input
                type="number"
                min={5}
                max={600}
                value={data.dailyGoal}
                onChange={(e) =>
                  update({ ...data, dailyGoal: Math.max(5, Math.min(600, Number(e.target.value) || 60)) })
                }
              />
            </label>
            <progress value={Math.min(stats.today, data.dailyGoal)} max={data.dailyGoal} />
            <h3>درجاتي المسجلة</h3>
            <form
              className="masari-form-row"
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget,
                  fd = new FormData(form),
                  score = Number(fd.get("score")),
                  maxScore = Number(fd.get("maxScore"));
                if (score < 0 || maxScore <= 0 || score > maxScore) {
                  setNotice("تحقق من الدرجة والدرجة الكاملة.");
                  return;
                }
                update({
                  ...data,
                  grades: [
                    ...data.grades,
                    {
                      id: crypto.randomUUID(),
                      subject: String(fd.get("subject")),
                      title: String(fd.get("title")).slice(0, 100),
                      score,
                      maxScore,
                      gradedAt: new Date().toISOString(),
                    },
                  ].slice(-200),
                });
                form.reset();
              }}
            >
              <select name="subject" aria-label="مادة الدرجة" required>
                {data.subjects.map((s) => (
                  <option key={s.id}>{s.name}</option>
                ))}
              </select>
              <input name="title" aria-label="عنوان التقييم" placeholder="اسم التقييم" required maxLength={100} />
              <input type="number" name="score" aria-label="الدرجة" min={0} step="any" placeholder="الدرجة" required />
              <input
                type="number"
                name="maxScore"
                aria-label="الدرجة الكاملة"
                min={1}
                step="any"
                defaultValue={100}
                required
              />
              <button disabled={!data.subjects.length}>إضافة درجة</button>
            </form>
            {data.grades.map((g) => (
              <p key={g.id}>
                {g.subject} · {g.title}: {g.score}/{g.maxScore} ({Math.round((g.score / g.maxScore) * 100)}%){" "}
                <button
                  onClick={() => {
                    if (confirm("حذف الدرجة؟")) update({ ...data, grades: data.grades.filter((x) => x.id !== g.id) });
                  }}
                >
                  حذف
                </button>
              </p>
            ))}
            <p>
              النسبة الإجمالية للدرجات المدخلة:{" "}
              {data.grades.length
                ? Math.round(
                    (data.grades.reduce((n, g) => n + g.score, 0) / data.grades.reduce((n, g) => n + g.maxScore, 0)) *
                      100,
                  ) + "%"
                : "لا توجد درجات"}
              ؛ ليست معدلًا رسميًا.
            </p>
            <h3>نتائج اختبارات المراجعة</h3>
            {data.attempts.length ? (
              data.attempts
                .slice()
                .reverse()
                .map((a) => (
                  <p key={a.id}>
                    {a.subject} · {a.correct}/{a.total} ({Math.round((a.correct / Math.max(1, a.total)) * 100)}%) ·{" "}
                    {new Date(a.at).toLocaleDateString("ar-SA", { calendar: "gregory" })}
                  </p>
                ))
            ) : (
              <p>ستظهر النتائج بعد إنهاء أول اختبار.</p>
            )}
            <h3>سجل التركيز</h3>
            {data.sessions
              .slice(-10)
              .reverse()
              .map((s) => (
                <p key={s.id}>
                  {s.subject} · {s.minutes} دقيقة · {new Date(s.at).toLocaleString("ar-SA", { calendar: "gregory" })}
                </p>
              ))}
          </article>
        </section>
      )}
    </div>
  );
}

function QuizRunner({
  questions,
  onFinish,
}: {
  questions: QuizQuestion[];
  onFinish: (correct: number, total: number, wrong: QuizQuestion[]) => void;
}) {
  const [index, setIndex] = useState(0),
    [selected, setSelected] = useState<number | null>(null),
    [checked, setChecked] = useState(false),
    [hint, setHint] = useState(false);
  const [results, setResults] = useState<Record<number, boolean>>({}),
    [finished, setFinished] = useState(false);
  const [subset, setSubset] = useState(questions.map((_, i) => i));
  const saved = useRef(false);
  const originalIndex = subset[index],
    q = questions[originalIndex];
  if (finished)
    return (
      <article className="masari-panel quiz-result">
        <h2>
          نتيجتك: {Object.values(results).filter(Boolean).length} / {subset.length}
        </h2>
        <p>راجع التفسير، ثم أعد الأسئلة التي احتجت فيها للمراجعة.</p>
        <button
          onClick={() => {
            const wrong = subset.filter((i) => !results[i]);
            if (wrong.length) {
              setSubset(wrong);
              setIndex(0);
              setSelected(null);
              setChecked(false);
              setHint(false);
              setResults({});
              setFinished(false);
            }
          }}
          disabled={Object.values(results).every(Boolean)}
        >
          أعد أخطائي فقط
        </button>
      </article>
    );
  if (!q) return null;
  return (
    <article className="masari-panel quiz-runner">
      <small>
        السؤال {index + 1} من {subset.length}
      </small>
      <progress max={subset.length} value={index} />
      <div className="quiz-question">
        <Markdown>{q.question}</Markdown>
      </div>
      <div className="quiz-options">
        {q.options.map((option, i) => (
          <button
            key={i}
            aria-pressed={selected === i}
            disabled={checked}
            className={checked && i === q.answer ? "correct" : checked && selected === i ? "incorrect" : ""}
            onClick={() => setSelected(i)}
          >
            {option}
          </button>
        ))}
      </div>
      {hint && !checked && (
        <div role="status">
          <Markdown>{q.hint}</Markdown>
        </div>
      )}
      {checked && (
        <div role="status">
          <strong>{selected === q.answer ? "إجابة صحيحة" : "تحتاج مراجعة"}</strong>
          <Markdown>{q.explanation}</Markdown>
        </div>
      )}
      <div className="masari-actions">
        <button disabled={checked} onClick={() => setHint(true)}>
          تلميح
        </button>
        {!checked ? (
          <button
            disabled={selected === null}
            onClick={() => {
              setChecked(true);
              setResults((r) => ({ ...r, [originalIndex]: selected === q.answer }));
            }}
          >
            تحقق من إجابتي
          </button>
        ) : (
          <button
            onClick={() => {
              if (index + 1 === subset.length) {
                setFinished(true);
                if (!saved.current) {
                  saved.current = true;
                  onFinish(
                    Object.values(results).filter(Boolean).length,
                    subset.length,
                    subset.filter((i) => !results[i]).map((i) => questions[i]),
                  );
                }
              } else {
                setIndex((i) => i + 1);
                setSelected(null);
                setChecked(false);
                setHint(false);
              }
            }}
          >
            {index + 1 === subset.length ? "عرض النتيجة" : "السؤال التالي"}
          </button>
        )}
      </div>
    </article>
  );
}
