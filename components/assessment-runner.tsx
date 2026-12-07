"use client";
import { useEffect, useRef, useState } from "react";
import {
  assessmentResult,
  gradeAnswer,
  nextQuestion,
  type Assessment,
  type AnswerRecord,
  type AssessmentResult,
} from "../lib/assessment";
import Markdown from "./markdown";
type Saved = {
  started: boolean;
  endsAt: number | null;
  asked: string[];
  index: number;
  answers: Record<string, AnswerRecord>;
  finished: boolean;
};
export default function AssessmentRunner({
  assessment: a,
  accountId,
  onFinish,
}: {
  assessment: Assessment;
  accountId: string;
  onFinish: (result: AssessmentResult) => void;
}) {
  const key = "zeta:assessment:" + accountId + ":" + a.id;
  const [state, setState] = useState<Saved>(() => {
    try {
      const s = JSON.parse(localStorage.getItem(key) || "null");
      if (
        s &&
        Array.isArray(s.asked) &&
        s.asked.every((id: string) => a.questions.some((q) => q.id === id)) &&
        s.asked.length > 0 &&
        new Set(s.asked).size === s.asked.length &&
        typeof s.started === "boolean" &&
        typeof s.finished === "boolean" &&
        s.answers &&
        Object.values(s.answers).every(
          (r: any) =>
            r && typeof r.answer === "string" && typeof r.hintUsed === "boolean" && Number.isFinite(r.seconds),
        ) &&
        Number.isInteger(s.index) &&
        s.index >= 0 &&
        s.index < s.asked.length &&
        (s.endsAt === null || Number.isFinite(s.endsAt))
      )
        return s;
    } catch {}
    return {
      started: false,
      endsAt: null,
      asked: a.mode === "diagnostic" ? [a.questions[0].id] : a.questions.map((q) => q.id),
      index: 0,
      answers: {},
      finished: false,
    };
  });
  const [checked, setChecked] = useState(false),
    [hint, setHint] = useState(false),
    [clock, setClock] = useState(Date.now());
  const completed = useRef(false),
    entered = useRef(Date.now());
  const q = a.questions.find((q) => q.id === state.asked[state.index]),
    record = q ? state.answers[q.id] : undefined,
    remaining = state.endsAt ? Math.max(0, Math.ceil((state.endsAt - clock) / 1000)) : null;
  const result = assessmentResult(a, state.answers, state.asked);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  }, [key, state]);
  useEffect(() => {
    if (!state.started || state.finished || !state.endsAt) return;
    const t = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state.started, state.finished, state.endsAt]);
  useEffect(() => {
    if (state.started && !state.finished && remaining === 0) setState((s) => ({ ...s, finished: true }));
  }, [remaining, state.started, state.finished]);
  useEffect(() => {
    if (state.finished && !completed.current) {
      completed.current = true;
      onFinish(result);
    }
  }, [state.finished, onFinish]);
  function answer(value: string) {
    if (!q) return;
    setState((s) => ({
      ...s,
      answers: {
        ...s.answers,
        [q.id]: {
          ...s.answers[q.id],
          answer: value,
          hintUsed: hint || Boolean(s.answers[q.id]?.hintUsed),
          seconds: Math.max(1, Math.round((Date.now() - entered.current) / 1000)),
        },
      },
    }));
  }
  function advance() {
    const limit = a.mode === "diagnostic" ? Math.min(5, a.questions.length) : a.questions.length;
    if (state.index + 1 >= limit) {
      setState((s) => ({ ...s, finished: true }));
      return;
    }
    let asked = state.asked;
    if (a.mode === "diagnostic") {
      const next = nextQuestion(a, state.answers, asked);
      if (next) asked = [...asked, next.id];
    }
    setState((s) => ({ ...s, asked, index: s.index + 1 }));
    setChecked(false);
    setHint(false);
    entered.current = Date.now();
  }
  if (!state.started)
    return (
      <article className="masari-panel">
        <h2>{a.title}</h2>
        <p>
          {a.mode === "exam"
            ? "محاكاة اختبار: التصحيح بعد التسليم، ويستمر الوقت عند مغادرة الصفحة."
            : a.mode === "diagnostic"
              ? "خمسة أسئلة لاختيار بداية مناسبة. النتيجة إشارة أولية وليست حكمًا ثابتًا على مستواك."
              : "تدريب متنوع مع تلميحات وتصحيح بعد المحاولة."}
        </p>
        <p>
          {a.mode === "diagnostic" ? 5 : a.questions.length} أسئلة ·{" "}
          {a.mode === "exam" ? Math.round(a.durationSeconds / 60) + " دقيقة" : "دون حد زمني"}
        </p>
        <button
          onClick={() => {
            entered.current = Date.now();
            setClock(Date.now());
            setState((s) => ({
              ...s,
              started: true,
              endsAt: a.mode === "exam" ? Date.now() + a.durationSeconds * 1000 : null,
            }));
          }}
        >
          ابدأ {a.mode === "exam" ? "محاكاة الاختبار" : a.mode === "diagnostic" ? "التشخيص" : "التدريب"}
        </button>
      </article>
    );
  if (state.finished)
    return (
      <article className="masari-panel">
        <h2>تقرير {a.title}</h2>
        <p>
          الصحيح: {result.correct} / {result.total} من الأسئلة القابلة للتصحيح الآلي. غير المحلول: {result.unanswered}.
          إجابات كتابية تحتاج مراجعة: {result.manual}.
        </p>
        <p>
          البداية المقترحة: {{ beginner: "تأسيس", intermediate: "متوسط", advanced: "متقدم" }[result.recommendation]}؛
          اقتراح من هذه المحاولة فقط، ويمكنك اختيار مستوى مختلف من «مستوى التدريب» أعلى الدرس.
        </p>
        {result.concepts.map((c) => (
          <p key={c.name}>
            {c.name}: {c.correct}/{c.total} · {c.correct < c.total ? "يحتاج مراجعة" : "أداء جيد في العينة"}
          </p>
        ))}
        {a.questions
          .filter((q) => state.asked.includes(q.id))
          .map((item) => {
            const r = state.answers[item.id],
              ok = gradeAnswer(item, r?.answer || "");
            return (
              <details key={item.id}>
                <summary>
                  {item.question} ·{" "}
                  {!r?.answer ? "غير محلول" : ok === null ? "مراجعة كتابية" : ok ? "صحيح" : "تحتاج مراجعة"}
                </summary>
                <p>
                  إجابتك:{" "}
                  {item.type === "choice" || item.type === "boolean"
                    ? item.options[Number(r?.answer)] || "لم تجب"
                    : r?.answer || "لم تجب"}
                </p>
                <p>
                  المرجع: {item.expected || item.options[item.answerIndex]} {item.unit}
                </p>
                <Markdown>{item.explanation}</Markdown>
                <small>
                  ص {item.page} · {r?.seconds || 0} ثانية · {r?.hintUsed ? "استُخدم تلميح" : "دون تلميح"}
                </small>
                {ok !== true && (
                  <label>
                    سبب الصعوبة حسب تقييمك
                    <select
                      value={r?.cause || "unknown"}
                      onChange={(e) =>
                        setState((s) => ({
                          ...s,
                          answers: {
                            ...s.answers,
                            [item.id]: {
                              answer: r?.answer || "",
                              hintUsed: r?.hintUsed || false,
                              seconds: r?.seconds || 0,
                              cause: e.target.value as AnswerRecord["cause"],
                            },
                          },
                        }))
                      }
                    >
                      <option value="unknown">غير محدد</option>
                      <option value="concept">فهم المفهوم</option>
                      <option value="calculation">الحساب</option>
                      <option value="time">الوقت</option>
                    </select>
                  </label>
                )}
              </details>
            );
          })}
        <small>تُحفظ النتيجة الأولى مرة واحدة. تحديد السبب هنا للمراجعة الشخصية، ولا يغيّر صحة الإجابة.</small>
      </article>
    );
  if (!q) return null;
  return (
    <article className="masari-panel assessment-runner">
      <div className="assessment-status">
        <span>
          السؤال {state.index + 1} من {a.mode === "diagnostic" ? 5 : a.questions.length}
        </span>
        {remaining !== null && (
          <strong role="timer">
            {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}
          </strong>
        )}
      </div>
      <progress max={a.mode === "diagnostic" ? 5 : a.questions.length} value={state.index} />
      <Markdown>{q.question}</Markdown>
      <small>
        {q.concept} · ص {q.page} ·{" "}
        {q.type === "numeric"
          ? "اكتب العدد فقط؛ الوحدة: " + q.unit
          : q.type === "short"
            ? "إجابة كتابية تقارنها بمعيار الحل بعد التسليم"
            : "اختر إجابة واحدة"}
      </small>
      {q.type === "choice" || q.type === "boolean" ? (
        <div className="quiz-options">
          {q.options.map((o, i) => (
            <button
              aria-pressed={record?.answer === String(i)}
              disabled={checked}
              key={i}
              onClick={() => answer(String(i))}
            >
              {o}
            </button>
          ))}
        </div>
      ) : (
        <textarea
          aria-label="إجابتي على السؤال"
          rows={q.type === "short" ? 4 : 2}
          value={record?.answer || ""}
          disabled={checked}
          onChange={(e) => answer(e.target.value)}
          maxLength={2000}
        />
      )}
      {hint && a.mode !== "exam" && (
        <div role="status">
          <Markdown>{q.hint}</Markdown>
        </div>
      )}
      {checked && a.mode !== "exam" && (
        <div role="status">
          <strong>
            {gradeAnswer(q, record?.answer || "") === null
              ? "قارن إجابتك بمعيار الحل"
              : gradeAnswer(q, record?.answer || "")
                ? "إجابة صحيحة"
                : "تحتاج مراجعة"}
          </strong>
          <Markdown>{q.explanation}</Markdown>
        </div>
      )}
      <div className="masari-actions">
        {a.mode !== "exam" && !checked && (
          <>
            <button
              onClick={() => {
                setHint(true);
                if (q)
                  setState((s) => ({
                    ...s,
                    answers: {
                      ...s.answers,
                      [q.id]: { answer: record?.answer || "", hintUsed: true, seconds: record?.seconds || 0 },
                    },
                  }));
              }}
            >
              تلميح تدريجي
            </button>
            <button disabled={!record?.answer.trim()} onClick={() => setChecked(true)}>
              تحقق من المحاولة
            </button>
          </>
        )}
        {(checked || a.mode === "exam") && (
          <button onClick={advance}>
            {state.index + 1 === (a.mode === "diagnostic" ? 5 : a.questions.length) ? "تسليم وعرض التقرير" : "التالي"}
          </button>
        )}
        {a.mode === "exam" && (
          <button
            onClick={() => {
              if (confirm("تسليم الاختبار الآن؟ ستُحسب الأسئلة التي لم تجب عنها غير محلولة."))
                setState((s) => ({ ...s, finished: true }));
            }}
          >
            تسليم مبكر
          </button>
        )}
      </div>
    </article>
  );
}
