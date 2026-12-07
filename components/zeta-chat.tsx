"use client";

import type { SourceDocument } from "../lib/learning";
import { readChatStream } from "../lib/chat-stream";
import { getBrowserSupabase } from "../lib/supabase";
import type { SavedWorkspace } from "./account-workspace";
import ReactMarkdown from "./markdown";
import remarkGfm from "remark-gfm";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: number;
  sourceId?: string;
};

type IconName =
  | "spark"
  | "plus"
  | "sun"
  | "moon"
  | "trash"
  | "settings"
  | "copy"
  | "printer"
  | "send"
  | "close"
  | "menu"
  | "check"
  | "arrow"
  | "message";

type Conversation = { id: string; title: string; messages: Message[]; pinned: boolean; project: string };
type Recognition = {
  lang: string;
  start(): void;
  stop(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};
const MODES: Record<string, string> = {
  عام: "",
  مذاكرة: "درّس خطوة بخطوة. اسأل سؤالاً واحداً في كل مرة، وقدّم تلميحات قبل الحل.",
  كتابة: "ساعد في كتابة محتوى أصلي واضح ومناسب للجمهور.",
  برمجة: "قدّم حلولاً عملية واشرح افتراضات الكود.",
};
const STORAGE_KEY = "zeta-ai2:workspace:v1";

const suggestions = ["اشرح لي فكرة صعبة بطريقة سهلة", "اكتب لي خطة مذاكرة لأسبوع", "ساعدني أرتّب أفكاري لمشروع جديد"];

function isMessage(value: unknown): value is Message {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<Message>;
  return (
    typeof candidate.id === "string" &&
    (candidate.role === "user" || candidate.role === "assistant") &&
    typeof candidate.content === "string" &&
    typeof candidate.createdAt === "number"
  );
}

function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  const paths: Record<IconName, React.ReactNode> = {
    spark: (
      <>
        <path d="m12 3 1.5 5.5L19 10l-5.5 1.5L12 17l-1.5-5.5L5 10l5.5-1.5L12 3Z" />
        <path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z" />
        <path d="m5 2 .6 1.7L7 4.3l-1.4.5L5 6.2l-.6-1.4L3 4.8l1.4-.5L5 2Z" />
      </>
    ),
    plus: <path d="M12 5v14M5 12h14" />,
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </>
    ),
    moon: <path d="M20.3 15.4A8.3 8.3 0 0 1 8.6 3.7 8.5 8.5 0 1 0 20.3 15.4Z" />,
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2m3 0-.9 14H5.9L5 6m4 4v6m6-6v6" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z" />
        <path d="m19.4 15 .1.1a1.7 1.7 0 0 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 0 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 0 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 0 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 0 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 0 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 0 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 0 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z" />
      </>
    ),
    copy: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
      </>
    ),
    printer: (
      <>
        <path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
        <path d="M7 14h10v7H7z" />
        <path d="M17 11h.01" />
      </>
    ),
    send: <path d="m22 2-7 20-4-9-9-4 20-7ZM22 2 11 13" />,
    close: <path d="m18 6-12 12M6 6l12 12" />,
    menu: (
      <>
        <path d="M4 6h16M4 12h16M4 18h16" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    arrow: <path d="M7 17 17 7M7 7h10v10" />,
    message: (
      <>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <Icon name="spark" size={21} />
    </span>
  );
}

export default function ZetaChat({
  initialWorkspace,
  onPersist,
  accountId,
  onBusyChange,
  onStudyCapture,
  source,
  onClearSource,
  onExportFile,
  onOpenSource,
}: {
  onOpenSource?: (value: import("./source-reader").OpenSource) => void;
  source?: SourceDocument | null;
  onClearSource?: () => void;
  onExportFile?: (text: string) => void;
  initialWorkspace?: SavedWorkspace;
  onPersist?: (value: SavedWorkspace) => Promise<void>;
  accountId?: string;
  onBusyChange?: (busy: boolean) => void;
  onStudyCapture?: (kind: "task" | "cards" | "quiz", content: string) => void;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState(() => crypto.randomUUID());
  const [search, setSearch] = useState("");
  const [webSearch, setWebSearch] = useState(false);
  const [mode, setMode] = useState("عام");
  const [style, setStyle] = useState("متوازن");
  const [project, setProject] = useState("عام");
  const [saveHistory, setSaveHistory] = useState(true);
  const [fontSize, setFontSize] = useState(16);
  const [onboarding, setOnboarding] = useState(false);
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [votes, setVotes] = useState<Record<string, string>>({});
  const [requestPhase, setRequestPhase] = useState("جارٍ الاتصال…");
  const [responseTime, setResponseTime] = useState<number | null>(null);
  const [personalize, setPersonalize] = useState(true);
  const [calculate, setCalculate] = useState(false);
  const [tutor, setTutor] = useState(false);
  const [quality, setQuality] = useState("fast");
  const [requestError, setRequestError] = useState("");
  const sendingRef = useRef(false);
  const [listening, setListening] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<Recognition | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [hydrated, setHydrated] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = initialWorkspace ? JSON.stringify(initialWorkspace) : localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          const value = parsed as {
            messages?: unknown;
            systemPrompt?: unknown;
            theme?: unknown;
            conversations?: unknown;
            activeId?: string;
            saveHistory?: boolean;
            fontSize?: number;
            project?: string;
            mode?: string;
            style?: string;
          };
          if (Array.isArray(value.conversations)) {
            setConversations(
              (value.conversations as Conversation[])
                .filter(
                  (c) => c && typeof c.id === "string" && typeof c.title === "string" && Array.isArray(c.messages),
                )
                .map((c) => ({ ...c, messages: c.messages.filter(isMessage) })),
            );
          }
          if (typeof value.project === "string") setProject(value.project);
          if (typeof value.mode === "string" && value.mode in MODES) setMode(value.mode);
          if (typeof value.style === "string") setStyle(value.style);
          if (value.activeId) setActiveId(value.activeId);
          if (value.saveHistory === false) setSaveHistory(false);
          if (typeof value.fontSize === "number") setFontSize(Math.min(22, Math.max(14, value.fontSize)));
          if (Array.isArray(value.messages)) {
            setMessages(
              value.messages
                .filter(isMessage)
                .filter((m) => m.content.trim())
                .slice(-100),
            );
          }
          if (typeof value.systemPrompt === "string") setSystemPrompt(value.systemPrompt.slice(0, 1_200));
          if (value.theme === "light" || value.theme === "dark") setTheme(value.theme);
        }
      }
      if (!localStorage.getItem("zeta:onboarded")) setOnboarding(true);
    } catch {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
    } finally {
      setHydrated(true);
    }
  }, [initialWorkspace]);

  useEffect(() => {
    if (!hydrated) return;
    const value = {
      messages: saveHistory ? messages : [],
      conversations: saveHistory ? conversations : [],
      activeId,
      systemPrompt,
      theme,
      saveHistory,
      fontSize,
      project,
      mode,
      style,
    };
    if (onPersist) {
      if (!loading) void onPersist(value);
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch {
      setToast("تعذّر حفظ المحادثة على هذا المتصفح.");
    }
  }, [
    hydrated,
    messages,
    conversations,
    activeId,
    systemPrompt,
    theme,
    saveHistory,
    fontSize,
    project,
    mode,
    style,
    onPersist,
    loading,
  ]);

  useEffect(() => {
    let active = true;
    fetch("/api/chat", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("status");
        return response.json();
      })
      .then((data: { configured?: boolean }) => {
        if (active) setConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (active) setConfigured(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (settingsOpen) inputRef.current?.blur();
  }, [settingsOpen]);

  useEffect(() => {
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      abortRef.current?.abort();
      recognitionRef.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSidebarOpen(true);
        searchRef.current?.focus();
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "o") {
        e.preventDefault();
        clearConversation();
      }
      if (e.key === "Escape") {
        setSettingsOpen(false);
        setSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  useEffect(() => {
    if (!hydrated || !messages.length) return;
    setConversations((current) => {
      const previous = current.find((c) => c.id === activeId);
      const chat: Conversation = {
        id: activeId,
        title: previous?.title || messages.find((m) => m.role === "user")?.content.slice(0, 40) || "محادثة",
        messages,
        project,
        pinned: previous?.pinned || false,
      };
      return [chat, ...current.filter((c) => c.id !== activeId)].slice(0, 100);
    });
  }, [hydrated, messages, activeId, project]);

  function deleteConversation(id: string) {
    if (loading) return;
    setConversations((current) => current.filter((c) => c.id !== id));
    if (id === activeId) {
      setMessages([]);
      setActiveId(crypto.randomUUID());
      setDraft("");
      setAttachment(null);
      setRequestError("");
    }
  }

  function snapshot() {
    if (!messages.length) return conversations;
    const id = activeId || crypto.randomUUID();
    const old = conversations.find((c) => c.id === id);
    const chat = {
      id,
      title: old?.title || messages.find((m) => m.role === "user")?.content.slice(0, 40) || "محادثة",
      messages,
      pinned: old?.pinned || false,
      project,
    };
    const next = [chat, ...conversations.filter((c) => c.id !== id)];
    setConversations(next);
    return next;
  }

  function openConversation(chat: Conversation) {
    if (loading) return;
    snapshot();
    setActiveId(chat.id);
    setMessages(chat.messages);
    setProject(chat.project || "عام");
    setSidebarOpen(false);
  }

  async function readFile(file: File) {
    if (file.size > 5 * 1024 * 1024) {
      setToast("الحد الأقصى للملف 5 ميجابايت.");
      return;
    }
    try {
      let text = "";
      if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
        const pdf = await task.promise;
        for (let i = 1; i <= Math.min(pdf.numPages, 30); i++) {
          const page = await pdf.getPage(i);
          const content = await page.getTextContent();
          text += content.items.map((item) => ("str" in item ? item.str : "")).join(" ") + "\n";
          if (text.length > 12000) break;
        }
        await task.destroy();
      } else if (/\.(txt|md|csv|json)$/i.test(file.name)) text = await file.text();
      else {
        setToast("اختر PDF نصيًا أو TXT أو MD أو CSV أو JSON.");
        return;
      }
      if (!text.trim()) {
        setToast("الملف لا يحتوي نصًا قابلًا للقراءة. ملفات PDF المصورة تحتاج OCR.");
        return;
      }
      setAttachment({ name: file.name, text: text.slice(0, 12000) });
      if (text.length > 12000) setToast("سيُستخدم أول 12,000 حرف من الملف.");
    } catch {
      setToast("تعذّر قراءة الملف.");
    }
  }

  function dictate() {
    const w = window as unknown as {
      SpeechRecognition?: new () => Recognition;
      webkitSpeechRecognition?: new () => Recognition;
    };
    const Constructor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Constructor) {
      setToast("الإملاء الصوتي غير مدعوم في هذا المتصفح.");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const recognition = new Constructor();
    recognitionRef.current = recognition;
    recognition.lang = "ar-SA";
    recognition.onresult = (e) => {
      setDraft((d) => d + " " + e.results[0][0].transcript);
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
      setToast("تعذّر استخدام الميكروفون. تحقق من الإذن.");
    };
    recognition.onend = () => setListening(false);
    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
      setToast("تعذّر بدء الإملاء الصوتي.");
    }
  }

  function speak(content: string) {
    if (!("speechSynthesis" in window)) {
      setToast("القراءة الصوتية غير متاحة.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(content.replace(/[#*_`]/g, ""));
    utterance.lang = "ar-SA";
    window.speechSynthesis.speak(utterance);
  }

  function importLocalHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setToast("لا توجد محادثات محلية قديمة.");
        return;
      }
      const old = JSON.parse(raw);
      const items: Conversation[] = Array.isArray(old.conversations)
        ? old.conversations
            .filter(
              (c: Conversation) =>
                c && typeof c.id === "string" && typeof c.title === "string" && Array.isArray(c.messages),
            )
            .map((c: Conversation) => ({ ...c, id: crypto.randomUUID(), messages: c.messages.filter(isMessage) }))
        : [];
      if (Array.isArray(old.messages) && old.messages.filter(isMessage).length)
        items.push({
          id: crypto.randomUUID(),
          title: "محادثة مستوردة",
          messages: old.messages.filter(isMessage),
          project: "مستورد",
          pinned: false,
        });
      if (!items.length) {
        setToast("لا توجد رسائل قابلة للاستيراد.");
        return;
      }
      if (!confirm("نقل المحادثات المحلية القديمة إلى الحساب الحالي؟")) return;
      setConversations((current) => [...current, ...items].slice(0, 100));
      setToast("أضيفت المحادثات للمزامنة. تبقى النسخة المحلية الأصلية حتى تمسح بيانات المتصفح.");
    } catch {
      setToast("تعذّر قراءة المحادثات المحلية.");
    }
  }

  function downloadHistory() {
    const currentHistory = snapshot();
    const blob = new Blob([JSON.stringify({ conversations: currentHistory, current: messages }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "zeta-conversations.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    onBusyChange?.(loading);
  }, [loading, onBusyChange]);

  const conversationTitle = messages.find((message) => message.role === "user")?.content.slice(0, 34) || "محادثة جديدة";

  async function sendMessage(content = draft) {
    const trimmed = content.trim();
    if (!trimmed || sendingRef.current) return;
    if (configured === false) {
      setRequestError(
        "الردود غير مفعّلة: يجب إضافة GEMINI_API_KEY في إعدادات Vercel ثم إعادة النشر. يمكنك الكتابة وحفظ مسودتك.",
      );
      return;
    }

    if (trimmed.length > 6_000) {
      setToast("الرسالة طويلة. اختصرها إلى 6,000 حرف أو أقل.");
      return;
    }

    sendingRef.current = true;
    setRequestError("");
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: attachment ? trimmed + "\n\n[ملف: " + attachment.name + "]\n" + attachment.text : trimmed,
      createdAt: Date.now(),
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft("");
    setLoading(true);
    setRequestPhase("جارٍ الاتصال…");
    setResponseTime(null);
    const startedAt = performance.now();
    setAttachment(null);
    abortRef.current = new AbortController();
    const responseTimer = window.setTimeout(() => abortRef.current?.abort(), 55_000);
    setSidebarOpen(false);

    let receivedText = false;
    const answerId = crypto.randomUUID();
    try {
      const {
        data: { session },
      } = await getBrowserSupabase().auth.getSession();
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session ? { Authorization: "Bearer " + session.access_token } : {}),
        },
        signal: abortRef.current.signal,
        body: JSON.stringify({
          documentId: source?.id,
          quality,
          tutor,
          calculate,
          personalize,
          messages: nextMessages.filter((m) => m.content.trim()).slice(-16),
          webSearch,
          systemPrompt: [systemPrompt, MODES[mode], "أسلوب الرد: " + style].join("\n"),
        }),
      });
      if (!response.ok) {
        await readChatStream(response, () => {});
        return;
      }
      setMessages((current) => [
        ...current,
        { id: answerId, role: "assistant", content: "", createdAt: Date.now(), sourceId: source?.id },
      ]);
      await readChatStream(
        response,
        (text) => {
          receivedText = true;
          setRequestPhase("جارٍ كتابة الإجابة…");
          setMessages((current) => current.map((m) => (m.id === answerId ? { ...m, content: m.content + text } : m)));
        },
        (event) => {
          if (event.status === "connecting") setRequestPhase("جارٍ إعداد الإجابة…");
          if (event.artifactJob) setToast("بدأ إنشاء الملف في دروسي وملفاتي.");
        },
      );
      setResponseTime(Math.round((performance.now() - startedAt) / 1000));
    } catch (error) {
      const stopped = error instanceof Error && error.name === "AbortError";
      if (stopped) setRequestError("توقف الرد أو انتهت مهلة الاتصال. يمكنك إعادة المحاولة.");
      else setRequestError(error instanceof Error ? error.message : "تعذّر الاتصال. حاول مرة أخرى.");
    } finally {
      window.clearTimeout(responseTimer);
      sendingRef.current = false;
      setLoading(false);
      setMessages((current) => current.filter((m) => m.id !== answerId || m.content.trim()));
      abortRef.current = null;
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      !window.matchMedia("(pointer: coarse)").matches
    ) {
      event.preventDefault();
      void sendMessage();
    }
  }

  function clearConversation() {
    if (loading) return;
    snapshot();
    setActiveId(crypto.randomUUID());
    setMessages([]);
    setRequestError("");
    setAttachment(null);
    setDraft("");
    setSidebarOpen(false);
    setToast("بدأنا محادثة جديدة.");
    inputRef.current?.focus();
  }

  async function copyMessage(message: Message) {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      setToast("تم نسخ الرد.");
      window.setTimeout(() => setCopiedId(""), 1800);
    } catch {
      setToast("تعذّر النسخ. حدّد النص وانسخه يدويًا.");
    }
  }

  function printConversation() {
    if (!messages.length) {
      setToast("أرسل رسالة أولًا حتى يظهر محتوى للطباعة.");
      return;
    }
    window.print();
  }

  const statusLabel =
    configured === null ? "لم يتم تأكيد الاتصال" : configured ? "مفتاح الخادم مُضاف" : "يحتاج مفتاح Gemini";

  return (
    <main
      className="zeta-app"
      data-theme={theme}
      style={{ "--chat-font-size": fontSize + "px" } as React.CSSProperties}
    >
      {sidebarOpen && (
        <button
          className="drawer-backdrop"
          type="button"
          aria-label="إغلاق القائمة"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={"sidebar" + (sidebarOpen ? " sidebar-open" : "")}>
        <div className="sidebar-top">
          <a className="brand" href="/" aria-label="Zeta AI الرئيسية">
            <BrandMark />
            <span className="brand-copy">
              <strong>
                Zeta <span>AI</span>
              </strong>
              <small>مساحة ذكية لأفكارك</small>
            </span>
          </a>
          <button
            className="icon-button mobile-close"
            type="button"
            aria-label="إغلاق القائمة"
            onClick={() => setSidebarOpen(false)}
          >
            <Icon name="close" />
          </button>
        </div>

        <button className="new-chat-button" type="button" onClick={clearConversation} disabled={loading}>
          <Icon name="plus" size={17} />
          <span>محادثة جديدة</span>
          <kbd>Ctrl ⇧ O</kbd>
        </button>

        <div className="sidebar-section">
          <p className="section-label">مساحة العمل</p>
          <input
            ref={searchRef}
            className="workspace-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث في محادثاتك… Ctrl K"
            aria-label="بحث المحادثات"
          />
          <div className="history-list">
            {[...conversations]
              .sort((a, b) => Number(b.pinned) - Number(a.pinned))
              .filter((c) => (c.title + c.project + c.messages.map((m) => m.content).join(" ")).includes(search))
              .map((chat) => (
                <div className="history-entry" key={chat.id}>
                  <button disabled={loading} onClick={() => openConversation(chat)}>
                    <strong>
                      {chat.pinned ? "★ " : ""}
                      {chat.title}
                    </strong>
                    <small>{chat.project}</small>
                  </button>
                  <div className="history-actions">
                    <button
                      aria-label="تثبيت"
                      onClick={() =>
                        setConversations((c) => c.map((x) => (x.id === chat.id ? { ...x, pinned: !x.pinned } : x)))
                      }
                    >
                      ☆
                    </button>
                    <button
                      aria-label="إعادة تسمية"
                      onClick={() => {
                        const title = prompt("اسم المحادثة", chat.title);
                        if (title?.trim())
                          setConversations((c) =>
                            c.map((x) => (x.id === chat.id ? { ...x, title: title.slice(0, 80) } : x)),
                          );
                      }}
                    >
                      ✎
                    </button>
                    <button aria-label="حذف المحادثة" disabled={loading} onClick={() => deleteConversation(chat.id)}>
                      ×
                    </button>
                  </div>
                </div>
              ))}
            {!conversations.length && <p className="settings-help">محادثاتك ستظهر هنا عند بدء محادثة جديدة.</p>}
          </div>
        </div>

        <div className="sidebar-bottom">
          <div className="model-card">
            <div className="model-card-icon">
              <Icon name="spark" size={17} />
            </div>
            <div className="model-card-copy">
              <strong>Gemini</strong>
              <span>{statusLabel}</span>
            </div>
            <span className={configured ? "status-dot ready" : "status-dot"} />
          </div>
          <div className="profile-card">
            <div className="profile-avatar">Z</div>
            <div className="profile-copy">
              <strong>Zeta AI</strong>
              <span>مساحتك الخاصة</span>
            </div>
            <button
              className="icon-button profile-settings"
              type="button"
              aria-label="الإعدادات"
              onClick={() => setSettingsOpen(true)}
            >
              <Icon name="settings" size={17} />
            </button>
          </div>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="topbar-start">
            <button
              className="icon-button mobile-menu"
              type="button"
              aria-label="فتح القائمة"
              onClick={() => setSidebarOpen(true)}
            >
              <Icon name="menu" />
            </button>
            <div className="breadcrumb">
              <span>مساحة العمل</span>
              <span className="breadcrumb-separator">/</span>
              <strong>المحادثة</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="topbar-model">
              <span className={configured ? "status-dot ready" : "status-dot"} /> Gemini
            </span>
            <span className="topbar-divider" />
            <button
              className="icon-button"
              type="button"
              aria-label={theme === "dark" ? "تفعيل الوضع الفاتح" : "تفعيل الوضع الداكن"}
              title={theme === "dark" ? "الوضع الفاتح" : "الوضع الداكن"}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} />
            </button>
            <button
              className="icon-button print-button"
              type="button"
              aria-label="طباعة المحادثة أو حفظها PDF"
              title="طباعة أو حفظ PDF"
              onClick={printConversation}
            >
              <Icon name="printer" />
            </button>
            <button
              className="icon-button"
              type="button"
              aria-label="إعدادات المحادثة"
              title="إعدادات المحادثة"
              onClick={() => setSettingsOpen(true)}
            >
              <Icon name="settings" />
            </button>
          </div>
        </header>

        {source && (
          <div className="lesson-context">
            <span>المصدر: {source.title} · إجابات بصفحات الدرس</span>
            <button onClick={onClearSource}>إلغاء المصدر</button>
          </div>
        )}
        <div className="lesson-context">
          <label>
            <input type="checkbox" checked={tutor} onChange={(e) => setTutor(e.target.checked)} /> تعلّم خطوة بخطوة
          </label>
          <label>
            <input type="checkbox" checked={calculate} onChange={(e) => setCalculate(e.target.checked)} /> تحقق حسابي
            بالأداة
          </label>
          <label>
            <input type="checkbox" checked={personalize} onChange={(e) => setPersonalize(e.target.checked)} /> استفد من
            تقدمي الدراسي
          </label>
          <select aria-label="عمق التفكير" value={quality} onChange={(e) => setQuality(e.target.value)}>
            <option value="fast">إجابة سريعة</option>
            <option value="deep">تحليل أعمق</option>
          </select>
          {responseTime !== null && <small>اكتمل آخر رد خلال {responseTime} ثانية</small>}
        </div>
        <div className="conversation-shell">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <div className="welcome-glow" />
              <div className="welcome-icon-wrap">
                <div className="welcome-icon">
                  <Icon name="spark" size={28} />
                </div>
                <span className="welcome-orbit orbit-one" />
                <span className="welcome-orbit orbit-two" />
              </div>
              <p className="welcome-eyebrow">
                <span /> مساعدك الذكي، بطريقتك
              </p>
              <h1>
                إيش تبغى <span>تنجز اليوم؟</span>
              </h1>
              <p className="welcome-copy">ابدأ بفكرة، سؤال، أو مهمة. سأساعدك على ترتيبها وتحويلها إلى خطوة واضحة.</p>
              <div className="suggestion-grid">
                {suggestions.map((suggestion, index) => (
                  <button
                    className="suggestion-card"
                    type="button"
                    key={suggestion}
                    onClick={() => void sendMessage(suggestion)}
                    disabled={loading}
                  >
                    <span className={"suggestion-symbol suggestion-symbol-" + index}>
                      <Icon name={index === 0 ? "spark" : index === 1 ? "message" : "arrow"} size={17} />
                    </span>
                    <span>{suggestion}</span>
                    <Icon name="arrow" size={15} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="messages-list" aria-live="polite">
              <div className="conversation-date">
                <span>بداية المحادثة</span>
              </div>
              {messages.map((message) => (
                <article className={"message-row " + message.role} key={message.id}>
                  {message.role === "assistant" && (
                    <div className="assistant-avatar">
                      <Icon name="spark" size={17} />
                    </div>
                  )}
                  <div className="message-content">
                    {message.role === "assistant" && (
                      <div className="message-meta">
                        <strong>Zeta AI</strong>
                        <span>{mode}</span>
                      </div>
                    )}
                    <div
                      className={
                        message.role === "user" ? "message-bubble user-bubble" : "message-bubble assistant-bubble"
                      }
                    >
                      {message.role === "assistant" ? (
                        <div className="markdown-content">
                          <ReactMarkdown
                            onCitation={
                              source && message.sourceId === source.id
                                ? (page, context) => onOpenSource?.({ document: source, page, context })
                                : undefined
                            }
                          >
                            {message.content}
                          </ReactMarkdown>
                        </div>
                      ) : (
                        <p>{message.content}</p>
                      )}
                    </div>
                    {message.role === "assistant" && (
                      <div className="message-tools">
                        <button
                          className="message-tool"
                          type="button"
                          onClick={() => void copyMessage(message)}
                          aria-label="نسخ الرد"
                          title="نسخ الرد"
                        >
                          <Icon name={copiedId === message.id ? "check" : "copy"} size={15} />
                          <span>{copiedId === message.id ? "تم النسخ" : "نسخ"}</span>
                        </button>
                        <button className="message-tool" onClick={() => speak(message.content)}>
                          استمع
                        </button>
                        {onExportFile && (
                          <button
                            className="message-tool"
                            disabled={loading}
                            onClick={() => onExportFile(message.content)}
                          >
                            إنشاء ملف من الرد
                          </button>
                        )}
                        {onStudyCapture && (
                          <>
                            <button
                              className="message-tool"
                              disabled={loading}
                              onClick={() => onStudyCapture("task", message.content)}
                            >
                              إلى مهام مساري
                            </button>
                            <button
                              className="message-tool"
                              disabled={loading}
                              onClick={() => onStudyCapture("cards", message.content)}
                            >
                              إلى بطاقات
                            </button>
                            <button
                              className="message-tool"
                              disabled={loading}
                              onClick={() => onStudyCapture("quiz", message.content)}
                            >
                              اختبرني فيه
                            </button>
                          </>
                        )}

                        <button
                          className="message-tool"
                          aria-pressed={votes[message.id] === "useful"}
                          onClick={() => {
                            setVotes((v) => ({ ...v, [message.id]: "useful" }));
                            setToast("حُفظ تقييمك في هذه الجلسة.");
                          }}
                        >
                          مفيد {votes[message.id] ? "✓" : ""}
                        </button>
                        <button
                          className="message-tool"
                          onClick={() => {
                            void navigator.clipboard
                              .writeText(message.content)
                              .then(() => setToast("تم نسخ الرد. أرسله مع وصف المشكلة لمسؤول الموقع."))
                              .catch(() => setToast("تعذر النسخ. حدد النص وانسخه يدويًا."));
                          }}
                        >
                          إبلاغ
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
              {loading && (
                <article className="message-row assistant">
                  <div className="assistant-avatar">
                    <Icon name="spark" size={17} />
                  </div>
                  <div className="message-content">
                    <div className="message-meta">
                      <strong>Zeta AI</strong>
                      <span>{requestPhase}</span>
                    </div>
                    <div className="typing-bubble" aria-label="Zeta يكتب">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                </article>
              )}
              <div ref={bottomRef} />
            </div>
          )}

          {configured === false && (
            <div className="setup-notice" role="status">
              <span className="notice-icon">i</span>
              <span>أضف مفتاح Gemini في إعدادات Vercel لتفعيل الردود.</span>
              <button type="button" onClick={() => setSettingsOpen(true)}>
                الإعدادات
              </button>
            </div>
          )}

          <div className="composer-wrap">
            {!!messages.length && !loading && (
              <div className="followups">
                {[
                  "اشرحها أبسط",
                  "أعطني مثالًا عمليًا",
                  "حوّل الشرح إلى اختبار مع تلميحات",
                  "حوّله إلى بطاقات مراجعة",
                  "قدّم إجابتين مختلفتين للمقارنة",
                ].map((text) => (
                  <button key={text} onClick={() => void sendMessage(text)}>
                    {text}
                  </button>
                ))}
                <button
                  onClick={() => {
                    const last = [...messages].reverse().find((m) => m.role === "user");
                    if (last) void sendMessage("أعد الإجابة عن هذا السؤال بطريقة أخرى: " + last.content.slice(0, 3000));
                  }}
                >
                  إعادة المحاولة
                </button>
              </div>
            )}
            <div className="mode-bar">
              <button aria-pressed={webSearch} onClick={() => setWebSearch(!webSearch)}>
                بحث الويب
              </button>
              {Object.keys(MODES).map((item) => (
                <button key={item} aria-pressed={mode === item} onClick={() => setMode(item)}>
                  {item}
                </button>
              ))}
              <select aria-label="أسلوب الرد" value={style} onChange={(e) => setStyle(e.target.value)}>
                {["متوازن", "مختصر", "مفصل", "شرح للمبتدئين"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>
            {attachment && (
              <div className="attachment-chip">
                {attachment.name}{" "}
                <button aria-label="إزالة الملف" onClick={() => setAttachment(null)}>
                  ×
                </button>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              disabled={loading}
              hidden
              accept=".pdf,.txt,.md,.csv,.json"
              onChange={(e) => {
                if (e.target.files?.[0]) void readFile(e.target.files[0]);
                e.target.value = "";
              }}
            />

            {requestError && (
              <div className="request-error" role="alert">
                {requestError}
                <button type="button" onClick={() => setRequestError("")} aria-label="إغلاق رسالة الخطأ">
                  ×
                </button>
              </div>
            )}
            <form className="composer" onSubmit={handleSubmit}>
              <div className="composer-topline">
                <span className="composer-label">
                  <span className="composer-pulse" /> اكتب رسالتك إلى Zeta
                </span>
                <span className="composer-hint">Shift + Enter لسطر جديد</span>
              </div>
              <textarea
                ref={inputRef}
                className="composer-input"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="ما الذي يدور في بالك؟"
                rows={2}
                maxLength={6_000}
                aria-label="اكتب رسالتك"
              />
              <div className="composer-bottom">
                <span className="privacy-hint">
                  <span className="privacy-lock">◆</span>
                  {saveHistory ? "الحفظ في الحساب مفعّل" : "حفظ المحادثات متوقف"} · تُرسل الرسائل إلى Gemini عند الطلب
                </span>
                <div className="composer-actions">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="إرفاق ملف"
                    onClick={() => fileRef.current?.click()}
                    disabled={loading}
                  >
                    ＋
                  </button>
                  <button type="button" className="icon-button" aria-label="إملاء صوتي" onClick={dictate}>
                    {listening ? "■" : "🎙"}
                  </button>
                  {loading && (
                    <button type="button" className="message-tool" onClick={() => abortRef.current?.abort()}>
                      إيقاف
                    </button>
                  )}
                  <span className="character-count">{draft.length > 0 ? draft.length + " / 6,000" : " "}</span>
                  <button
                    className="send-button"
                    type="submit"
                    aria-label="إرسال الرسالة"
                    disabled={!draft.trim() || loading}
                  >
                    {loading ? <span className="send-spinner" /> : <Icon name="send" size={17} />}
                    <span>إرسال</span>
                  </button>
                </div>
              </div>
            </form>
            <p className="composer-disclaimer">قد يخطئ الذكاء الاصطناعي أحيانًا؛ راجع المعلومات المهمة.</p>
          </div>
        </div>
      </section>

      {onboarding && (
        <div className="modal-backdrop">
          <section className="settings-modal" role="dialog" aria-modal="true" aria-label="مرحبًا بك">
            <BrandMark />
            <h2>مساحتك لإنجاز أكثر</h2>
            <p>
              اختر وضع المذاكرة أو الكتابة أو البرمجة، أرفق ملفًا، واحتفظ بمحادثاتك في حسابك. يمكنك تعطيل الحفظ من
              الإعدادات.
            </p>
            <p>الإملاء قد يعتمد على خدمة الصوت في متصفحك. راجع الإجابات المهمة قبل استخدامها.</p>
            <button
              className="send-button"
              onClick={() => {
                setOnboarding(false);
                try {
                  localStorage.setItem("zeta:onboarded", "1");
                } catch {}
              }}
            >
              ابدأ الآن
            </button>
            <a href="/about">عن Zeta والخصوصية</a>
          </section>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {settingsOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setSettingsOpen(false)}>
          <section
            className="settings-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <span className="modal-eyebrow">تخصيص التجربة</span>
                <h2 id="settings-title">إعدادات المحادثة</h2>
              </div>
              <button
                className="icon-button"
                type="button"
                aria-label="إغلاق الإعدادات"
                onClick={() => setSettingsOpen(false)}
              >
                <Icon name="close" />
              </button>
            </div>
            <label className="settings-label">
              المشروع / المجلد
              <input
                className="workspace-search"
                value={project}
                maxLength={60}
                onChange={(e) => setProject(e.target.value)}
              />
            </label>
            <label className="settings-label">
              <input type="checkbox" checked={saveHistory} onChange={(e) => setSaveHistory(e.target.checked)} /> حفظ
              المحادثات في حسابي
            </label>
            <label className="settings-label">
              حجم الخط{" "}
              <input
                type="range"
                min="14"
                max="22"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
            </label>
            {accountId && (
              <button className="message-tool" onClick={importLocalHistory}>
                استيراد المحادثات القديمة من هذا الجهاز
              </button>
            )}
            <button className="message-tool" onClick={downloadHistory}>
              تصدير المحادثات JSON
            </button>
            <button
              className="message-tool"
              onClick={() => {
                if (!loading && confirm("حذف جميع محادثات الحساب؟")) {
                  setConversations([]);
                  setMessages([]);
                  setActiveId(crypto.randomUUID());
                  setDraft("");
                  setAttachment(null);
                  setRequestError("");
                  try {
                    localStorage.removeItem(STORAGE_KEY);
                  } catch {}
                }
              }}
            >
              حذف جميع محادثاتي المحفوظة
            </button>
            <a className="message-tool" href="/about">
              عن المشروع والخصوصية
            </a>
            <label className="settings-label" htmlFor="system-prompt">
              توجيهات إضافية للمساعد
            </label>
            <p className="settings-help">اكتب أسلوبًا أو تفضيلًا تريد من Zeta اتباعه. سيُرسل مع الطلب إلى Gemini.</p>
            <textarea
              id="system-prompt"
              className="settings-textarea"
              value={systemPrompt}
              onChange={(event) => setSystemPrompt(event.target.value.slice(0, 1_200))}
              placeholder="مثال: اشرح باختصار، واستخدم أمثلة من الحياة اليومية."
              maxLength={1_200}
              rows={5}
            />
            <div className="settings-footer">
              <span>{systemPrompt.length} / 1,200</span>
              <button className="send-button save-settings" type="button" onClick={() => setSettingsOpen(false)}>
                <Icon name="check" size={16} />
                <span>تم</span>
              </button>
            </div>
            <div className="settings-divider" />
            <button
              className="clear-chat-button"
              type="button"
              onClick={() => deleteConversation(activeId)}
              disabled={!messages.length || loading}
            >
              <Icon name="trash" size={17} />
              <span>مسح المحادثة المحفوظة</span>
            </button>
            <p className="settings-privacy">
              تُحفظ المحادثات في حسابك الخاص. عند إيقاف الحفظ تُمسح المحادثات المحفوظة في الحساب وتبقى الجلسة الحالية
              مؤقتة.
            </p>
          </section>
        </div>
      )}
    </main>
  );
}
