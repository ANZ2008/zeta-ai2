"use client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { getBrowserSupabase } from "../lib/supabase";
import ZetaChat from "./zeta-chat";
import StudyHub, { type StudyCapture } from "./masari/study-hub";

import LearningLibrary, { type FileCapture } from "./learning-library";
import SourceReader, { type OpenSource } from "./source-reader";
import type { SourceDocument } from "../lib/learning";

export type SavedWorkspace = Record<string, unknown>;

function authError(error: { message: string; status?: number; code?: string }) {
  if (error.status === 429) return "طلبات كثيرة. انتظر قليلًا ثم حاول مجددًا.";
  if (error.code === "email_not_confirmed") return "فعّل بريدك الإلكتروني أولًا من رسالة التأكيد.";
  if (error.code === "invalid_credentials") return "البريد أو كلمة المرور غير صحيحة.";
  if (/rate|email.*send/i.test(error.message)) return "تعذّر إرسال البريد الآن. جرّب لاحقًا أو تواصل مع مسؤول الموقع.";
  return "تعذّرت العملية. تحقق من البيانات والاتصال ثم أعد المحاولة.";
}

export default function AccountWorkspace() {
  const client = getBrowserSupabase();
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [recovery, setRecovery] = useState(false);
  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      setSession(next);
      setChecking(false);
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
    });
    void client.auth
      .getSession()
      .then(({ data }) => {
        if (active) {
          setSession(data.session);
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [client]);
  if (checking)
    return (
      <div className="account-screen" role="status">
        جارٍ فتح حسابك…
      </div>
    );
  if (!session || recovery) return <AuthForm recovery={recovery} onRecovered={() => setRecovery(false)} />;
  return <CloudWorkspace key={session.user.id} session={session} />;
}

function AuthForm({ recovery, onRecovered }: { recovery: boolean; onRecovered: () => void }) {
  const client = getBrowserSupabase();
  const [mode, setMode] = useState<"login" | "signup" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (recovery) {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        onRecovered();
        return;
      }
      if (mode === "reset") {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/" });
        if (error) throw error;
        setMessage("إذا كان البريد مسجلًا، ستصلك رسالة لاستعادة كلمة المرور.");
      } else if (mode === "signup") {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin + "/" },
        });
        if (error) throw error;
        setPassword("");
        if (!data.session)
          setMessage("راجع بريدك لتفعيل الحساب، ثم سجّل الدخول. إن لم تصل الرسالة، راجع البريد غير المرغوب فيه.");
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setPassword("");
      }
    } catch (e) {
      setError(authError(e as { message: string; code?: string; status?: number }));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="account-screen" dir="rtl">
      <section className="account-card">
        <a href="/" className="account-brand">
          Zeta <span>AI</span>
        </a>
        <span className="account-eyebrow">مساحتك، معك على كل جهاز</span>
        <h1>
          {recovery
            ? "كلمة مرور جديدة"
            : mode === "signup"
              ? "أنشئ حسابك"
              : mode === "reset"
                ? "استعادة الحساب"
                : "أهلًا بعودتك"}
        </h1>
        <p>سجّل دخولك لحفظ محادثاتك ومشاريعك وتفضيلاتك في حسابك الخاص.</p>
        <form onSubmit={submit}>
          {!recovery && (
            <label>
              البريد الإلكتروني
              <input
                dir="ltr"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          )}
          {(recovery || mode !== "reset") && (
            <label>
              كلمة المرور
              <input
                dir="ltr"
                type="password"
                autoComplete={mode === "login" && !recovery ? "current-password" : "new-password"}
                required
                minLength={mode === "signup" || recovery ? 8 : 1}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {(mode === "signup" || recovery) && <small>استخدم 8 أحرف على الأقل، ويفضل كلمة مرور فريدة.</small>}
          {error && (
            <p role="alert" className="account-error">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="account-success">
              {message}
            </p>
          )}
          <button className="account-primary" disabled={busy}>
            {busy
              ? "جارٍ المتابعة…"
              : recovery
                ? "حفظ كلمة المرور"
                : mode === "signup"
                  ? "إنشاء الحساب"
                  : mode === "reset"
                    ? "إرسال رابط الاستعادة"
                    : "تسجيل الدخول"}
          </button>
        </form>
        {!recovery && (
          <div className="account-links">
            <button
              disabled={busy}
              onClick={() => {
                setMode(mode === "signup" ? "login" : "signup");
                setError("");
                setMessage("");
                setPassword("");
              }}
            >
              {mode === "signup" ? "لدي حساب بالفعل" : "إنشاء حساب جديد"}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setMode(mode === "reset" ? "login" : "reset");
                setError("");
                setMessage("");
                setPassword("");
              }}
            >
              {mode === "reset" ? "العودة للدخول" : "نسيت كلمة المرور؟"}
            </button>
          </div>
        )}
        <a href="/about">الخصوصية وطريقة حفظ البيانات</a>
      </section>
    </main>
  );
}

function CloudWorkspace({ session }: { session: Session }) {
  const client = getBrowserSupabase();
  const userId = session.user.id;
  const [initial, setInitial] = useState<SavedWorkspace | null>(null);
  const [error, setError] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [studyBusy, setStudyBusy] = useState(false);
  const [view, setView] = useState<"study" | "chat" | "library">("study");
  const [studyInitial, setStudyInitial] = useState<unknown>(undefined);
  const [capture, setCapture] = useState<StudyCapture | null>(null);
  const [fileCapture, setFileCapture] = useState<FileCapture | null>(null);
  const [reader, setReader] = useState<OpenSource | null>(null);
  const [source, setSource] = useState<SourceDocument | null>(null);
  const savedSnapshot = useRef("");
  const workspace = useRef<SavedWorkspace>({});
  const [status, setStatus] = useState("جارٍ تحميل بياناتك…");
  const revision = useRef(0);
  const pending = useRef<SavedWorkspace | null>(null);
  const saving = useRef(false);
  const alive = useRef(true);
  const paused = useRef(false);
  useEffect(() => {
    alive.current = true;
    void (async () => {
      try {
        let { data, error } = await client
          .from("zeta_workspaces")
          .select("payload,revision")
          .eq("user_id", userId)
          .maybeSingle();
        if (error) throw error;
        if (!data) {
          const inserted = await client
            .from("zeta_workspaces")
            .insert({ user_id: userId, payload: {} })
            .select("payload,revision")
            .single();
          if (inserted.error?.code === "23505") {
            const existing = await client
              .from("zeta_workspaces")
              .select("payload,revision")
              .eq("user_id", userId)
              .single();
            if (existing.error) throw existing.error;
            data = existing.data;
          } else {
            if (inserted.error) throw inserted.error;
            data = inserted.data;
          }
        }
        if (alive.current && data) {
          revision.current = data.revision;
          workspace.current = data.payload;
          savedSnapshot.current = JSON.stringify(data.payload);
          setStudyInitial(data.payload.study);
          setInitial(data.payload);
          setStatus("تمت المزامنة");
        }
      } catch {
        if (alive.current) setError("تعذّر تحميل بيانات الحساب. أعد تحميل الصفحة؛ لن نكتب فوق البيانات المحفوظة.");
      }
    })();
    return () => {
      alive.current = false;
    };
  }, [client, userId]);

  const persist = useCallback(
    async (payload: SavedWorkspace) => {
      workspace.current = { ...workspace.current, ...payload };
      if (JSON.stringify(workspace.current) === savedSnapshot.current && !pending.current) return;
      try {
        localStorage.setItem(
          "zeta:unsaved:" + userId,
          JSON.stringify({ payload: workspace.current, revision: revision.current }),
        );
      } catch {}
      pending.current = workspace.current;
      if (saving.current || paused.current || !alive.current) return;
      saving.current = true;
      setStatus("جارٍ الحفظ…");
      let writing: SavedWorkspace | null = null;
      try {
        while (pending.current && alive.current) {
          const next = pending.current;
          writing = next;
          pending.current = null;
          const { data, error } = await client
            .from("zeta_workspaces")
            .update({ payload: next, revision: revision.current + 1, updated_at: new Date().toISOString() })
            .eq("user_id", userId)
            .eq("revision", revision.current)
            .select("revision")
            .maybeSingle();
          if (error) throw error;
          if (!data) throw new Error("conflict");
          revision.current = data.revision;
          savedSnapshot.current = JSON.stringify(next);
          writing = null;
        }
        if (alive.current) {
          setStatus("تمت المزامنة");
          setError("");
        }
        try {
          localStorage.removeItem("zeta:unsaved:" + userId);
        } catch {}
      } catch (e) {
        if (!pending.current) pending.current = writing || workspace.current;
        paused.current = e instanceof Error && e.message === "conflict";
        if (alive.current) {
          setStatus("لم يتم الحفظ");
          setError(
            e instanceof Error && e.message === "conflict"
              ? "تغيّرت بياناتك على جهاز آخر. صدّر نسخة العمل من الزر أدناه قبل إعادة التحميل. لن نكتب فوق نسخة الجهاز الآخر."
              : "تعذّر حفظ آخر التغييرات. نسخة استعادة محفوظة على هذا الجهاز. أعد محاولة الحفظ أو صدّر نسخة العمل.",
          );
        }
      } finally {
        saving.current = false;
      }
    },
    [client, userId],
  );

  useEffect(() => {
    const resume = () => {
      if (pending.current && !paused.current) void persist({});
    };
    window.addEventListener("online", resume);
    return () => window.removeEventListener("online", resume);
  }, [persist]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (saving.current || pending.current || paused.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function exportWorkspace() {
    let payload: unknown = workspace.current;
    try {
      const backup = JSON.parse(localStorage.getItem("zeta:unsaved:" + userId) || "null");
      if (backup?.payload) payload = backup.payload;
    } catch {}
    const a = document.createElement("a"),
      url = URL.createObjectURL(
        new Blob([JSON.stringify({ format: "zeta-workspace-v2", payload }, null, 2)], { type: "application/json" }),
      );
    a.href = url;
    a.download = "zeta-workspace-backup.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function recoverBackup() {
    try {
      const backup = JSON.parse(localStorage.getItem("zeta:unsaved:" + userId) || "null");
      if (!backup?.payload) {
        setError("لا توجد نسخة محلية غير محفوظة.");
        return;
      }
      if (backup.revision !== revision.current) {
        setError("النسخة المحلية أقدم من بيانات الحساب. صدّرها للمراجعة؛ لن نستبدل البيانات الأحدث.");
        return;
      }
      if (confirm("استعادة التغييرات المحلية غير المحفوظة؟ ستُحفظ ثم تُحمّل مساحة العمل.")) {
        workspace.current = backup.payload;
        void persist(backup.payload).then(() => {
          if (!pending.current && !paused.current) window.location.reload();
        });
      }
    } catch {
      setError("تعذّر قراءة النسخة المحلية.");
    }
  }
  async function logout() {
    if (paused.current) {
      setError("بعض التغييرات لم تُحفظ. صدّر محادثاتك قبل الخروج.");
      return;
    }
    if (chatBusy || studyBusy || saving.current || pending.current) {
      setError("انتظر انتهاء الحفظ قبل تسجيل الخروج.");
      return;
    }
    const { error } = await client.auth.signOut();
    if (error) setError("تعذّر تسجيل الخروج. حاول مرة أخرى.");
  }
  const persistStudy = useCallback(
    async (study: unknown) => {
      await persist({ study });
    },
    [persist],
  );
  if (!initial)
    return (
      <main className="account-screen">
        <section className="account-card">
          <p role="status">{status}</p>
          {error && <p role="alert">{error}</p>}
          <button onClick={() => window.location.reload()}>إعادة التحميل</button>
          <button onClick={() => void logout()}>تسجيل الخروج</button>
        </section>
      </main>
    );
  return (
    <div>
      <div className="account-toolbar">
        <span dir="ltr">{session.user.email}</span>
        <span role="status">{status}</span>
        <button onClick={() => void logout()}>تسجيل الخروج</button>
      </div>
      {error && (
        <div className="cloud-error" role="alert">
          {error}
        </div>
      )}
      <div className="sync-actions">
        <button onClick={exportWorkspace}>تصدير نسخة العمل</button>
        <button onClick={recoverBackup}>استعادة تغييرات هذا الجهاز</button>
        {error && !paused.current && <button onClick={() => void persist({})}>إعادة محاولة الحفظ</button>}
      </div>
      <nav className="workspace-nav" aria-label="مساحات Zeta">
        <button aria-pressed={view === "study"} onClick={() => setView("study")}>
          مساري الدراسي
        </button>
        <button aria-pressed={view === "chat"} onClick={() => setView("chat")}>
          مساعد Zeta
        </button>
        <button aria-pressed={view === "library"} onClick={() => setView("library")}>
          دروسي وملفاتي
        </button>
      </nav>
      {reader && (
        <SourceReader
          key={reader.document.id + ":" + reader.page}
          source={reader}
          accountId={userId}
          onClose={() => setReader(null)}
        />
      )}
      <div hidden={view !== "library"}>
        <LearningLibrary
          onAssessmentResult={(result) =>
            setCapture({ id: crypto.randomUUID(), kind: "assessment-result", content: "", result })
          }
          accountId={userId}
          onOpenSource={setReader}
          active={view === "library"}
          capture={fileCapture}
          onAsk={(doc) => {
            setSource(doc);
            setView("chat");
          }}
          onUsePack={(pack, subject) => {
            setCapture({ id: crypto.randomUUID(), kind: "pack", content: "", pack, subject });
            setView("study");
          }}
        />
      </div>
      <div hidden={view !== "study"}>
        <StudyHub
          initial={studyInitial}
          onChange={persistStudy}
          accountId={userId}
          capture={capture}
          onBusyChange={setStudyBusy}
        />
      </div>
      <div hidden={view !== "chat"}>
        <ZetaChat
          onOpenSource={setReader}
          source={source}
          onClearSource={() => setSource(null)}
          onExportFile={(text) => {
            setFileCapture({ id: crypto.randomUUID(), text });
            setView("library");
          }}
          initialWorkspace={initial}
          onPersist={persist}
          accountId={userId}
          onBusyChange={setChatBusy}
          onStudyCapture={(kind, content) => {
            setCapture({ id: crypto.randomUUID(), kind, content });
            setView("study");
          }}
        />
      </div>
    </div>
  );
}
