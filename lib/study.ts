export type Subject = { id: string; name: string; color: string };
export type Term = { id: string; name: string; startsAt: string; endsAt: string; isCurrent: boolean };
export type Lesson = { id: string; subject: string; unitName: string; lessonName: string; mastery: string };
export type Exam = {
  id: string;
  subject: string;
  title: string;
  examAt: string;
  targetScore: number | null;
  syllabusScope: string | null;
  checklist: string | null;
};
export type Card = {
  id: string;
  subject: string;
  question: string;
  answer: string;
  difficulty: number;
  nextReviewAt: string;
  reviewCount: number;
  intervalDays?: number;
};
export type Mistake = {
  id: string;
  subject: string;
  title: string;
  explanation: string | null;
  correction: string;
  resolved: boolean;
};
export type Habit = { id: string; title: string; subject: string | null; targetMinutes: number };
export type HabitLog = { habitId: string; logDate: string; completed: boolean };
export type Resource = {
  id: string;
  subject: string;
  title: string;
  url: string | null;
  notes: string | null;
  favorite: boolean;
};
export type Data = {
  subjects: Subject[];
  academicTerms: Term[];
  syllabus: Lesson[];
  exams: Exam[];
  flashcards: Card[];
  mistakes: Mistake[];
  habits: Habit[];
  habitLogs: HabitLog[];
  resources: Resource[];
};
export type Mode =
  "overview" | "exams" | "syllabus" | "cards" | "mistakes" | "habits" | "resources" | "terms" | "privacy";

export type Task = { id: string; title: string; subject: string; date: string; minutes: number; done: boolean };
export type FocusSession = { id: string; subject: string; minutes: number; at: string };
export type QuizQuestion = { question: string; options: string[]; answer: number; hint: string; explanation: string };
export type Quiz = { id: string; subject: string; questions: QuizQuestion[] };
export type Attempt = { id: string; at: string; subject: string; correct: number; total: number };
export type Goal = { id: string; title: string; subject: string; progress: number; targetDate: string; status: string };
export type Grade = { id: string; subject: string; title: string; score: number; maxScore: number; gradedAt: string };
export type ClassSlot = { id: string; subject: string; dayOfWeek: number; startTime: string; endTime: string };
export type StudyState = Data & {
  goals: Goal[];
  grades: Grade[];
  schedule: ClassSlot[];
  tasks: Task[];
  sessions: FocusSession[];
  attempts: Attempt[];
  quiz: Quiz | null;
  dailyGoal: number;
};
export const dateKey = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(date);
export function emptyStudy(): StudyState {
  return {
    goals: [],
    grades: [],
    schedule: [],
    subjects: [],
    academicTerms: [],
    syllabus: [],
    exams: [],
    flashcards: [],
    mistakes: [],
    habits: [],
    habitLogs: [],
    resources: [],
    tasks: [],
    sessions: [],
    attempts: [],
    quiz: null,
    dailyGoal: 60,
  };
}
export function restoreStudy(value: unknown): StudyState {
  const empty = emptyStudy();
  if (!value || typeof value !== "object") return empty;
  const v = { ...value } as Record<string, unknown>;
  if (!v.academicTerms && Array.isArray(v.terms)) v.academicTerms = v.terms;
  const records = (key: string) =>
    Array.isArray(v[key]) ? (v[key] as Record<string, unknown>[]).filter((x) => x && typeof x === "object") : [];
  v.tasks = records("tasks")
    .filter((x) => !x.deletedAt && x.status !== "archived")
    .map((x) => ({
      ...x,
      date:
        x.date ||
        (x.dueAt && Number.isFinite(Date.parse(String(x.dueAt))) ? dateKey(new Date(String(x.dueAt))) : dateKey()),
      minutes: x.minutes ?? x.estimatedMinutes ?? 25,
      done: x.done ?? x.status === "done",
    }));
  v.sessions = records("sessions").map((x) => ({
    ...x,
    minutes: x.minutes ?? x.durationMinutes,
    at: x.at ?? x.studiedAt,
  }));
  v.goals = records("goals").map((x) => ({
    ...x,
    subject: x.subject || "عام",
    targetDate: x.targetDate ? String(x.targetDate).slice(0, 10) : "",
    progress: Math.max(0, Math.min(100, Number(x.progress) || 0)),
    status: x.status || "active",
  }));

  const required: Record<string, string[]> = {
    goals: ["id", "title", "subject", "targetDate", "status"],
    grades: ["id", "subject", "title", "gradedAt"],
    schedule: ["id", "subject", "startTime", "endTime"],
    subjects: ["id", "name"],
    academicTerms: ["id", "name", "startsAt", "endsAt"],
    syllabus: ["id", "subject", "unitName", "lessonName", "mastery"],
    exams: ["id", "subject", "title", "examAt"],
    flashcards: ["id", "subject", "question", "answer", "nextReviewAt"],
    mistakes: ["id", "subject", "title", "correction"],
    habits: ["id", "title"],
    habitLogs: ["habitId", "logDate"],
    resources: ["id", "subject", "title"],
    tasks: ["id", "title", "subject", "date"],
    sessions: ["id", "subject", "at"],
    attempts: ["id", "subject", "at"],
  };
  for (const key of Object.keys(required)) {
    if (!Array.isArray(v[key])) continue;
    const rows = (v[key] as unknown[])
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      .filter((x) => required[key].every((field) => typeof x[field] === "string"));
    const valid = rows.filter((x) => {
      if (key === "grades")
        return (
          Number.isFinite(x.score) &&
          Number(x.maxScore) > 0 &&
          Number(x.score) >= 0 &&
          Number(x.score) <= Number(x.maxScore)
        );
      if (key === "schedule")
        return (
          Number.isInteger(x.dayOfWeek) &&
          Number(x.dayOfWeek) >= 0 &&
          Number(x.dayOfWeek) < 7 &&
          String(x.startTime) < String(x.endTime)
        );
      if (key === "tasks")
        return Number.isFinite(x.minutes) && typeof x.done === "boolean" && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date));
      if (key === "sessions")
        return Number.isFinite(x.minutes) && Number(x.minutes) > 0 && Number.isFinite(Date.parse(String(x.at)));
      if (key === "attempts")
        return Number(x.total) > 0 && Number(x.correct) >= 0 && Number(x.correct) <= Number(x.total);
      if (key === "flashcards")
        return Number.isFinite(Date.parse(String(x.nextReviewAt))) && Number.isFinite(x.reviewCount);
      if (key === "exams") return Number.isFinite(Date.parse(String(x.examAt)));
      return true;
    });
    (empty as unknown as Record<string, unknown>)[key] = valid.slice(0, 500);
  }
  empty.dailyGoal = typeof v.dailyGoal === "number" ? Math.max(5, Math.min(600, v.dailyGoal)) : 60;
  if (v.quiz && typeof v.quiz === "object") {
    const q = v.quiz as Quiz;
    if (typeof q.id === "string" && Array.isArray(q.questions) && q.questions.every(validQuestion)) empty.quiz = q;
  }
  return empty;
}
export function validQuestion(q: unknown): q is QuizQuestion {
  if (!q || typeof q !== "object") return false;
  const x = q as QuizQuestion;
  return (
    typeof x.question === "string" &&
    Array.isArray(x.options) &&
    x.options.length === 4 &&
    x.options.every((o) => typeof o === "string") &&
    Number.isInteger(x.answer) &&
    x.answer >= 0 &&
    x.answer < 4 &&
    typeof x.hint === "string" &&
    typeof x.explanation === "string"
  );
}
export function reversePlan(exam: Exam, minutes: number, now = new Date()): Task[] {
  const end = new Date(exam.examAt).getTime(),
    start = now.getTime();
  if (!Number.isFinite(end) || end <= start) throw new Error("اختر موعد اختبار قادم.");
  const lessons = (exam.syllabusScope || "مراجعة شاملة")
    .split(/\r?\n|،/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 30);
  return lessons.map((title, i) => ({
    id: crypto.randomUUID(),
    title: "مراجعة: " + title,
    subject: exam.subject,
    date: dateKey(new Date(start + ((end - start) * i) / Math.max(1, lessons.length))),
    minutes: Math.max(5, Math.min(180, minutes)),
    done: false,
  }));
}
const fields: Record<string, keyof Data> = {
  term: "academicTerms",
  syllabus: "syllabus",
  exam: "exams",
  flashcard: "flashcards",
  mistake: "mistakes",
  habit: "habits",
  resource: "resources",
};
export function studyCommand(state: StudyState, method: string, value: unknown, url?: string): StudyState {
  const d = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const params = new URL(url || "https://zeta.invalid", "https://zeta.invalid").searchParams;
  const kind = String(d.kind || params.get("kind") || ""),
    id = String(d.id || params.get("id") || ""),
    field = fields[kind];
  if (!field) throw new Error("نوع غير معروف.");
  const next = structuredClone(state);
  const rows = next[field] as unknown as Record<string, unknown>[];
  const text = (key: string, max = 1000) =>
    String(d[key] || "")
      .trim()
      .slice(0, max);
  if (method === "DELETE") {
    (next as unknown as Record<string, unknown>)[field] = rows.filter((x) => x.id !== id);
    if (kind === "habit") next.habitLogs = next.habitLogs.filter((x) => x.habitId !== id);
    return next;
  }
  if (method === "PATCH") {
    const row = rows.find((x) => x.id === id);
    if (!row) throw new Error("العنصر غير موجود.");
    if (kind === "syllabus") {
      if (!["not_started", "reviewing", "mastered", "needs_review"].includes(String(d.mastery)))
        throw new Error("حالة غير صحيحة.");
      row.mastery = d.mastery;
    } else if (kind === "flashcard") {
      const quality = Math.max(1, Math.min(5, Number(d.quality) || 3)),
        interval =
          quality <= 2
            ? 1
            : Math.min(
                120,
                Math.max(2, Math.round(Number(row.intervalDays || 1) * (quality === 3 ? 1.5 : quality === 4 ? 2 : 3))),
              );
      Object.assign(row, {
        intervalDays: interval,
        nextReviewAt: new Date(Date.now() + interval * 86400000).toISOString(),
        reviewCount: Number(row.reviewCount || 0) + 1,
        difficulty: 6 - quality,
      });
    } else if (kind === "mistake") row.resolved = Boolean(d.resolved);
    else if (kind === "resource") row.favorite = Boolean(d.favorite);
    else if (kind === "habit") {
      const today = dateKey();
      next.habitLogs = next.habitLogs.filter((x) => x.habitId !== id || x.logDate !== today);
      next.habitLogs.push({ habitId: id, logDate: today, completed: Boolean(d.completed) });
    }
    return next;
  }
  if (rows.length >= 500) throw new Error("وصلت لحد العناصر. صدّر البيانات واحذف غير اللازم.");
  if (!["term", "habit"].includes(kind) && !state.subjects.some((s) => s.name === text("subject")))
    throw new Error("أضف المادة أولًا من لوحة مساري.");
  let row: Record<string, unknown> = { id: crypto.randomUUID(), subject: text("subject", 80) };
  if (kind === "term") {
    if (!text("name") || !text("startsAt") || !text("endsAt") || text("endsAt") <= text("startsAt"))
      throw new Error("تحقق من تاريخ الفصل.");
    row = {
      ...row,
      name: text("name"),
      startsAt: text("startsAt"),
      endsAt: text("endsAt"),
      isCurrent: Boolean(d.isCurrent),
    };
  } else if (kind === "syllabus") {
    if (!text("unitName") || !text("lessonName")) throw new Error("اكتب الوحدة والدرس.");
    row = { ...row, unitName: text("unitName"), lessonName: text("lessonName"), mastery: "not_started" };
  } else if (kind === "exam") {
    if (!text("title") || !text("examAt") || new Date(text("examAt")) <= new Date())
      throw new Error("اختر عنوانًا وموعد اختبار قادمًا.");
    row = {
      ...row,
      title: text("title"),
      examAt: text("examAt"),
      targetScore: d.targetScore ? Math.max(0, Math.min(100, Number(d.targetScore))) : null,
      syllabusScope: text("syllabusScope", 3000),
      checklist: text("checklist"),
    };
    if (d.generatePlan) next.tasks.push(...reversePlan(row as unknown as Exam, Number(d.planMinutes) || 35));
  } else if (kind === "flashcard") {
    if (!text("question") || !text("answer")) throw new Error("اكتب السؤال والإجابة.");
    row = {
      ...row,
      question: text("question"),
      answer: text("answer"),
      difficulty: Number(d.difficulty) || 3,
      nextReviewAt: new Date().toISOString(),
      intervalDays: 1,
      reviewCount: 0,
    };
  } else if (kind === "mistake") {
    if (!text("title") || !text("correction")) throw new Error("اكتب الخطأ والتصحيح.");
    row = {
      ...row,
      title: text("title"),
      correction: text("correction"),
      explanation: text("explanation"),
      resolved: false,
    };
  } else if (kind === "habit") {
    if (!text("title")) throw new Error("اكتب اسم العادة.");
    row = { ...row, title: text("title"), targetMinutes: Math.max(5, Math.min(240, Number(d.targetMinutes) || 10)) };
  } else {
    if (!text("title") || (text("url") && !/^https:\/\//i.test(text("url"))))
      throw new Error("اكتب عنوانًا ورابط https صالحًا.");
    row = { ...row, title: text("title"), url: text("url") || null, notes: text("notes"), favorite: false };
  }
  rows.push(row);
  return next;
}
export function studyStats(state: StudyState, now = new Date()) {
  const today = dateKey(now),
    weekStart = now.getTime() - 7 * 86400000;
  const weekly = state.sessions
    .filter((s) => new Date(s.at).getTime() >= weekStart && new Date(s.at) <= now)
    .reduce((n, s) => n + s.minutes, 0);
  const days = new Set(state.sessions.map((s) => dateKey(new Date(s.at))));
  let streak = 0;
  for (let i = days.has(today) ? 0 : 1; i < 366; i++) {
    const key = dateKey(new Date(now.getTime() - i * 86400000));
    if (!days.has(key)) break;
    streak++;
  }
  return {
    weekly,
    today: state.sessions.filter((s) => dateKey(new Date(s.at)) === today).reduce((n, s) => n + s.minutes, 0),
    streak,
    points: state.tasks.filter((t) => t.done).length * 10 + state.sessions.length * 20,
  };
}
