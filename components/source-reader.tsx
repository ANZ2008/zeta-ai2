"use client";
import { useEffect, useRef, useState } from "react";
import type { SourceDocument } from "../lib/learning";
import { getBrowserSupabase } from "../lib/supabase";
import { matchingPassage } from "../lib/source-navigation";
export type OpenSource = { document: SourceDocument; page?: number; context?: string };
export default function SourceReader({
  source,
  accountId,
  onClose,
}: {
  source: OpenSource;
  accountId: string;
  onClose: () => void;
}) {
  const doc = source.document;
  const [page, setPage] = useState(() => {
      let last = doc.pages[0]?.page || 1;
      try {
        last = Number(localStorage.getItem("zeta:reader:" + accountId + ":" + doc.id)) || last;
      } catch {}
      return source.page || last;
    }),
    [url, setUrl] = useState(""),
    [original, setOriginal] = useState(false),
    [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const current = doc.pages.find((p) => p.page === page) || doc.pages[0],
    match = matchingPassage(current?.text || "", source.context || "");
  useEffect(() => {
    const focus = document.activeElement as HTMLElement | null;
    dialog.current?.showModal();
    return () => {
      dialog.current?.close();
      focus?.focus();
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("zeta:reader:" + accountId + ":" + doc.id, String(page));
    } catch {}
  }, [page, accountId, doc.id]);
  useEffect(() => {
    let active = true;
    if (original && doc.source_path) {
      void getBrowserSupabase()
        .storage.from("zeta-private")
        .createSignedUrl(doc.source_path, 300)
        .then(({ data, error }) => {
          if (active) {
            if (error) setError("تعذّر فتح الأصل. حاول مجددًا.");
            else setUrl(data.signedUrl);
          }
        });
    }
    return () => {
      active = false;
    };
  }, [original, doc.source_path]);
  const index = doc.pages.findIndex((p) => p.page === current?.page);
  return (
    <dialog
      ref={dialog}
      className="source-dialog"
      aria-label="قارئ المصدر"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header>
        <div>
          <small>مرجعك الأصلي</small>
          <h2>{doc.title}</h2>
        </div>
        <button onClick={onClose}>إغلاق القارئ</button>
      </header>
      <nav aria-label="صفحات المصدر">
        <button disabled={index <= 0} onClick={() => setPage(doc.pages[index - 1].page)}>
          الصفحة السابقة
        </button>
        <label>
          الصفحة
          <select value={current?.page} onChange={(e) => setPage(Number(e.target.value))}>
            {doc.pages.map((p) => (
              <option key={p.page} value={p.page}>
                {p.page}
              </option>
            ))}
          </select>
        </label>
        <button disabled={index === doc.pages.length - 1} onClick={() => setPage(doc.pages[index + 1].page)}>
          الصفحة التالية
        </button>
        {doc.source_path && (
          <button aria-pressed={original} onClick={() => setOriginal((x) => !x)}>
            {original ? "النص المستخرج" : "عرض الملف الأصلي"}
          </button>
        )}
      </nav>
      {error && <p role="alert">{error}</p>}
      {original && url ? (
        doc.source_path?.endsWith(".pdf") ? (
          <iframe title="ملف المصدر الأصلي" src={url + "#page=" + page} />
        ) : (
          <img alt="صورة المصدر الأصلي" src={url} />
        )
      ) : (
        <article className="source-text">
          <small>صفحة {current?.page} · النص المستخرج قابل للخطأ، خاصة في الكتابة اليدوية.</small>
          {match.index >= 0 && (
            <p className="source-note">التحديد يوضح أقرب فقرة لغويًا لسياق الإجابة؛ راجعها للتأكد من الاستدلال.</p>
          )}
          {match.parts.map((p, i) => (
            <p key={i}>{i === match.index ? <mark>{p}</mark> : p}</p>
          ))}
        </article>
      )}
    </dialog>
  );
}
