"use client";
import { useEffect, useState } from "react";
import { learningApi } from "../lib/learning-api";
type Usage = {
  metrics: { input_tokens: number; output_tokens: number; cached_tokens: number; duration_ms: number }[];
  documents: number;
  pages: number;
  windowJobs: number;
  limit: number;
};
export default function UsagePanel({ active, refreshKey }: { active?: boolean; refreshKey: number }) {
  const [value, setValue] = useState<Usage | null>(null),
    [error, setError] = useState(""),
    [reports, setReports] = useState<
      { result: { id: string; subject: string; correct: number; total: number; manual: number; at: string } }[]
    >([]);
  useEffect(() => {
    let alive = true;
    if (active !== false)
      void learningApi("/api/usage")
        .then((v) => {
          if (alive) {
            setValue(v);
            setError("");
            void learningApi("/api/assessment-results")
              .then((v) => {
                if (alive) setReports(v.reports);
              })
              .catch(() => {});
          }
        })
        .catch(() => {
          if (alive) setError("تعذّر تحميل الاستهلاك.");
        });
    return () => {
      alive = false;
    };
  }, [active, refreshKey]);
  return (
    <article className="masari-panel">
      <h2>الاستهلاك وحدود الاستخدام</h2>
      {error && <p>{error}</p>}
      {value && (
        <>
          <p>
            {value.documents} درسًا · {value.pages} صفحة · {value.windowJobs}/{value.limit} مهام بدأت خلال آخر 15 دقيقة.
          </p>
          <p>
            سجل الذكاء الاصطناعي: {value.metrics.length} طلبًا ·{" "}
            {value.metrics.reduce((n, m) => n + m.input_tokens + m.output_tokens, 0).toLocaleString("ar")} رمزًا أبلغ
            عنها المزود.
          </p>
          <small>
            آخر 30 يومًا، حتى 500 سجل. يبدأ القياس من تفعيل الميزة ولا يشمل الطلبات التي لم تُسجل أو لم يعطِ المزود قياسها.
            لا يمثّل فاتورة مالية. إعادة فتح الحزمة المطابقة لا تستدعي النموذج.
          </small>
        </>
      )}
      {reports.length > 0 && (
        <details>
          <summary>تقارير الاختبارات المحفوظة ({reports.length})</summary>
          {reports.map(({ result: r }) => (
            <p key={r.id}>
              {r.subject}: {r.correct}/{r.total} آليًا · {r.manual} كتابية للمراجعة ·{" "}
              {new Date(r.at).toLocaleDateString("ar-SA", { calendar: "gregory" })}
            </p>
          ))}
        </details>
      )}
    </article>
  );
}
