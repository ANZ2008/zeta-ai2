"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Controls, usePreferences } from "./preferences";
import type {
  Subject,
  Term,
  Lesson,
  Exam,
  Card,
  Mistake,
  Habit,
  HabitLog,
  Resource,
  Data,
  Mode,
} from "../../lib/study";
const modes: [Mode, string, string, string][] = [
  ["overview", "نظرة عامة", "Overview", "⌂"],
  ["exams", "الاختبارات", "Exams", "◷"],
  ["syllabus", "خريطة المنهج", "Syllabus", "▦"],
  ["cards", "البطاقات", "Flashcards", "▣"],
  ["mistakes", "دفتر الأخطاء", "Mistakes", "!"],
  ["habits", "العادات والتحديات", "Habits & challenges", "✓"],
  ["resources", "المكتبة", "Library", "⌁"],
  ["terms", "الفصول", "Terms", "◎"],
  ["privacy", "الخصوصية", "Privacy", "◇"],
];
const mastery = ["not_started", "reviewing", "mastered", "needs_review"];
export default function StudyClient({
  data,
  onCommand,
}: {
  data: Data;
  onCommand: (method: string, body?: unknown, url?: string) => Promise<boolean>;
}) {
  const { language } = usePreferences(),
    ar = language === "ar";
  const [mode, setMode] = useState<Mode>("overview"),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function call(method: string, body?: unknown, url?: string) {
    setBusy(true);
    try {
      const ok = await onCommand(method, body, url);
      setMessage(ok ? "تمت الإضافة إلى مساحة حسابك" : "تحقق من البيانات");
      return ok;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذّرت العملية");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    if (await call("POST", Object.fromEntries(new FormData(form)))) form.reset();
  }
  async function remove(kind: string, id: string) {
    if (confirm(ar ? "حذف هذا العنصر؟" : "Delete this item?"))
      await call("DELETE", undefined, `/api/study-tools?kind=${kind}&id=${id}`);
  }
  if (!data)
    return (
      <main className="load-screen">
        <div className="loader" />
      </main>
    );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date()),
    due = data.flashcards.filter((x) => new Date(x.nextReviewAt) <= new Date()),
    upcoming = data.exams.filter((x) => new Date(x.examAt) >= new Date()).slice(0, 5);
  return (
    <main className="study-lab">
      <header>
        <div className="new-logo">
          <b>م</b>
          <span>
            <strong>{ar ? "مختبر مساري" : "Masari Lab"}</strong>
            <small>LEARN · REVIEW · MASTER</small>
          </span>
        </div>
        <Controls />
      </header>
      <div className="lab-layout">
        <aside>
          {modes.map(([id, a, e, icon]) => (
            <button key={id} className={mode === id ? "active" : ""} onClick={() => setMode(id)}>
              <i>{icon}</i>
              {ar ? a : e}
            </button>
          ))}
        </aside>
        <section className="lab-content">
          {message ? <div className="lab-toast">{message}</div> : null}
          <div className="lab-title">
            <small>MASARI STUDY LAB</small>
            <h1>{ar ? modes.find((x) => x[0] === mode)?.[1] : modes.find((x) => x[0] === mode)?.[2]}</h1>
          </div>
          {mode === "overview" ? (
            <Overview data={data} due={due} upcoming={upcoming} ar={ar} setMode={setMode} />
          ) : mode === "exams" ? (
            <Exams data={data} ar={ar} create={create} remove={remove} />
          ) : mode === "syllabus" ? (
            <Syllabus data={data} ar={ar} create={create} call={call} remove={remove} />
          ) : mode === "cards" ? (
            <Cards data={data} due={due} ar={ar} create={create} call={call} remove={remove} />
          ) : mode === "mistakes" ? (
            <Mistakes data={data} ar={ar} create={create} call={call} remove={remove} />
          ) : mode === "habits" ? (
            <Habits data={data} today={today} ar={ar} create={create} call={call} remove={remove} />
          ) : mode === "resources" ? (
            <Resources data={data} ar={ar} create={create} call={call} remove={remove} />
          ) : mode === "terms" ? (
            <Terms data={data} ar={ar} create={create} remove={remove} />
          ) : (
            <Privacy ar={ar} />
          )}{" "}
          {busy ? <div className="lab-busy">…</div> : null}
        </section>
      </div>
    </main>
  );
}
function SubjectSelect({ data }: { data: Data }) {
  return (
    <select name="subject" required defaultValue="">
      <option value="" disabled>
        اختر المادة / Choose subject
      </option>
      {data.subjects.map((s) => (
        <option key={s.id}>{s.name}</option>
      ))}
    </select>
  );
}
function Overview({
  data,
  due,
  upcoming,
  ar,
  setMode,
}: {
  data: Data;
  due: Card[];
  upcoming: Exam[];
  ar: boolean;
  setMode: (m: Mode) => void;
}) {
  const mastered = data.syllabus.filter((x) => x.mastery === "mastered").length,
    habitsToday = data.habitLogs.filter(
      (x) =>
        x.logDate === new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date()) && x.completed,
    ).length;
  return (
    <>
      <div className="lab-stats">
        <article>
          <span>◷</span>
          <strong>{upcoming.length}</strong>
          <small>{ar ? "اختبارات قادمة" : "Upcoming exams"}</small>
        </article>
        <article>
          <span>▣</span>
          <strong>{due.length}</strong>
          <small>{ar ? "بطاقات للمراجعة" : "Cards due"}</small>
        </article>
        <article>
          <span>▦</span>
          <strong>{data.syllabus.length ? Math.round((mastered / data.syllabus.length) * 100) : 0}%</strong>
          <small>{ar ? "إتقان المنهج" : "Syllabus mastery"}</small>
        </article>
        <article>
          <span>✓</span>
          <strong>
            {habitsToday}/{data.habits.length}
          </strong>
          <small>{ar ? "عادات اليوم" : "Today habits"}</small>
        </article>
      </div>
      <div className="lab-focus-grid">
        <article>
          <small>NEXT EXAMS</small>
          <h2>{ar ? "الاختبارات القادمة" : "Upcoming exams"}</h2>
          {upcoming.map((x) => (
            <button key={x.id} onClick={() => setMode("exams")}>
              <span>{x.subject}</span>
              <strong>{x.title}</strong>
              <time>{new Date(x.examAt).toLocaleDateString(ar ? "ar-SA-u-nu-latn" : "en-GB-u-nu-latn")}</time>
            </button>
          ))}
        </article>
        <article>
          <small>REVIEW NOW</small>
          <h2>{ar ? "مراجعة اليوم" : "Review today"}</h2>
          <p>
            {ar
              ? `لديك ${due.length} بطاقة جاهزة للمراجعة. ابدأ بالأصعب ثم الأسهل.`
              : `You have ${due.length} cards ready. Start with the hardest.`}
          </p>
          <button className="lab-primary" onClick={() => setMode("cards")}>
            {ar ? "ابدأ المراجعة" : "Start review"}
          </button>
        </article>
      </div>
    </>
  );
}
function Exams({
  data,
  ar,
  create,
  remove,
}: {
  data: Data;
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  remove: (k: string, id: string) => void;
}) {
  return (
    <>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="exam" />
        <SubjectSelect data={data} />
        <input name="title" placeholder={ar ? "اسم الاختبار" : "Exam title"} required />
        <input name="examAt" type="datetime-local" required />
        <input
          name="targetScore"
          type="number"
          min="0"
          max="100"
          placeholder={ar ? "الدرجة المستهدفة %" : "Target %"}
        />
        <textarea
          name="syllabusScope"
          placeholder={
            ar ? "اكتب كل درس في سطر ليبني مساري خطة عكسية" : "Put each lesson on a new line for a reverse plan"
          }
        />
        <textarea name="checklist" placeholder={ar ? "قائمة التجهيزات" : "Preparation checklist"} />
        <label className="plan-option">
          <input name="generatePlan" type="checkbox" value="true" defaultChecked />
          {ar ? "إنشاء مهام مراجعة تلقائيًا حتى موعد الاختبار" : "Create revision tasks automatically until the exam"}
        </label>
        <label>
          {ar ? "دقائق كل مراجعة" : "Minutes per review"}
          <input name="planMinutes" type="number" min="15" max="180" defaultValue="35" />
        </label>
      </Form>
      <Grid>
        {data.exams.map((x) => (
          <CardBox key={x.id} color={data.subjects.find((s) => s.name === x.subject)?.color}>
            <small>{x.subject}</small>
            <h3>{x.title}</h3>
            <time>{new Date(x.examAt).toLocaleString(ar ? "ar-SA-u-nu-latn" : "en-GB-u-nu-latn")}</time>
            <p>{x.syllabusScope}</p>
            <b>{x.targetScore ? `${x.targetScore}%` : "—"}</b>
            <Delete onClick={() => remove("exam", x.id)} />
          </CardBox>
        ))}
      </Grid>
    </>
  );
}
function Syllabus({
  data,
  ar,
  create,
  call,
  remove,
}: {
  data: Data;
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  call: (m: string, b?: unknown) => Promise<boolean>;
  remove: (k: string, id: string) => void;
}) {
  return (
    <>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="syllabus" />
        <SubjectSelect data={data} />
        <input name="unitName" placeholder={ar ? "اسم الوحدة" : "Unit"} required />
        <input name="lessonName" placeholder={ar ? "اسم الدرس" : "Lesson"} required />
      </Form>
      <div className="syllabus-list">
        {data.syllabus.map((x) => (
          <article key={x.id}>
            <span style={{ background: data.subjects.find((s) => s.name === x.subject)?.color }} />
            <div>
              <small>
                {x.subject} · {x.unitName}
              </small>
              <strong>{x.lessonName}</strong>
            </div>
            <select
              value={x.mastery}
              onChange={(e) => call("PATCH", { kind: "syllabus", id: x.id, mastery: e.target.value })}
            >
              {mastery.map((m) => (
                <option key={m} value={m}>
                  {
                    {
                      not_started: "لم أبدأ",
                      reviewing: "قيد المراجعة",
                      mastered: "متقن",
                      needs_review: "يحتاج مراجعة",
                    }[m]
                  }
                </option>
              ))}
            </select>
            <Delete onClick={() => remove("syllabus", x.id)} />
          </article>
        ))}
      </div>
    </>
  );
}
function Cards({
  data,
  due,
  ar,
  create,
  call,
  remove,
}: {
  data: Data;
  due: Card[];
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  call: (m: string, b?: unknown) => Promise<boolean>;
  remove: (k: string, id: string) => void;
}) {
  const [shown, setShown] = useState<string | null>(null),
    [attempts, setAttempts] = useState<Record<string, string>>({}),
    [forgot, setForgot] = useState<Record<string, boolean>>({});
  return (
    <>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="flashcard" />
        <SubjectSelect data={data} />
        <textarea name="question" placeholder={ar ? "السؤال" : "Question"} required />
        <textarea name="answer" placeholder={ar ? "الإجابة" : "Answer"} required />
        <select name="difficulty">
          <option value="1">1 Easy</option>
          <option value="3">3 Medium</option>
          <option value="5">5 Hard</option>
        </select>
      </Form>
      <div className="review-deck">
        {due.length ? (
          due.map((x) => (
            <article key={x.id} className={shown === x.id ? "revealed" : ""}>
              <small>
                {x.subject} · #{x.reviewCount + 1}
              </small>
              <h2>{x.question}</h2>
              {shown === x.id ? (
                <>
                  <p>{x.answer}</p>
                  <div>
                    {[1, 2, 3, 4, 5].map((q) => (
                      <button
                        key={q}
                        onClick={(e) => {
                          e.stopPropagation();
                          void call("PATCH", { kind: "flashcard", id: x.id, quality: forgot[x.id] ? 1 : q });
                        }}
                      >
                        {["لم أتذكر", "صعب", "متوسط", "سهل", "متقن"][q - 1]}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div>
                  <textarea
                    aria-label="محاولتي قبل كشف الإجابة"
                    placeholder="اكتب ما تتذكره أولًا"
                    value={attempts[x.id] || ""}
                    maxLength={2000}
                    onChange={(e) => setAttempts((v) => ({ ...v, [x.id]: e.target.value }))}
                  />
                  <button disabled={!attempts[x.id]?.trim()} onClick={() => setShown(x.id)}>
                    قارن محاولتي بالإجابة
                  </button>
                  <button
                    onClick={() => {
                      setForgot((v) => ({ ...v, [x.id]: true }));
                      setShown(x.id);
                    }}
                  >
                    لم أتذكر — أظهر الإجابة
                  </button>
                </div>
              )}
              <Delete onClick={() => remove("flashcard", x.id)} />
            </article>
          ))
        ) : (
          <p>{ar ? "لا توجد بطاقات مستحقة الآن." : "No cards due now."}</p>
        )}
      </div>
    </>
  );
}
function Mistakes({
  data,
  ar,
  create,
  call,
  remove,
}: {
  data: Data;
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  call: (m: string, b?: unknown) => Promise<boolean>;
  remove: (k: string, id: string) => void;
}) {
  return (
    <>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="mistake" />
        <SubjectSelect data={data} />
        <input name="title" placeholder={ar ? "السؤال أو عنوان الخطأ" : "Mistake title"} required />
        <textarea name="explanation" placeholder={ar ? "لماذا حدث الخطأ؟" : "Why it happened"} />
        <textarea name="correction" placeholder={ar ? "التصحيح الصحيح" : "Correct solution"} required />
      </Form>
      <Grid>
        {data.mistakes.map((x) => (
          <CardBox key={x.id}>
            <small>{x.subject}</small>
            <h3>{x.title}</h3>
            <p>{x.explanation}</p>
            <blockquote>{x.correction}</blockquote>
            <label>
              <input
                type="checkbox"
                checked={x.resolved}
                onChange={(e) => call("PATCH", { kind: "mistake", id: x.id, resolved: e.target.checked })}
              />
              {ar ? "تم إتقانه" : "Mastered"}
            </label>
            <Delete onClick={() => remove("mistake", x.id)} />
          </CardBox>
        ))}
      </Grid>
    </>
  );
}
function Habits({
  data,
  today,
  ar,
  create,
  call,
  remove,
}: {
  data: Data;
  today: string;
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  call: (m: string, b?: unknown) => Promise<boolean>;
  remove: (k: string, id: string) => void;
}) {
  const presets = [
    { title: ar ? "تحدي 7 أيام تركيز" : "7-day focus challenge", targetMinutes: 25 },
    { title: ar ? "مراجعة 5 بطاقات يوميًا" : "Review 5 cards daily", targetMinutes: 10 },
    { title: ar ? "يوم بلا صفر" : "No-zero study day", targetMinutes: 10 },
  ];
  return (
    <>
      <div className="challenge-presets">
        <div>
          <small>SAFE STUDY CHALLENGES</small>
          <h2>{ar ? "ابدأ تحديًا دراسيًا بسيطًا" : "Start a simple study challenge"}</h2>
          <p>
            {ar
              ? "تحديات شخصية هادئة بلا منافسة أو ضغط، ويمكنك إيقافها متى شئت."
              : "Private, pressure-free challenges you can stop anytime."}
          </p>
        </div>
        {presets.map((x) => (
          <button
            key={x.title}
            onClick={() =>
              call("POST", {
                kind: "habit",
                title: x.title,
                targetMinutes: x.targetMinutes,
                daysOfWeek: "0,1,2,3,4,5,6",
              })
            }
          >
            ＋ {x.title}
            <small>{x.targetMinutes} min</small>
          </button>
        ))}
      </div>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="habit" />
        <input name="title" placeholder={ar ? "اسم العادة" : "Habit title"} required />
        <select name="subject">
          <option value="">عام / General</option>
          {data.subjects.map((s) => (
            <option key={s.id}>{s.name}</option>
          ))}
        </select>
        <input name="targetMinutes" type="number" min="5" max="240" defaultValue="10" />
        <input name="daysOfWeek" defaultValue="0,1,2,3,4,5,6" />
      </Form>
      <Grid>
        {data.habits.map((x) => {
          const done = data.habitLogs.some((l) => l.habitId === x.id && l.logDate === today && l.completed);
          return (
            <CardBox key={x.id} color={done ? "#6bbf35" : undefined}>
              <small>{x.subject || "MASARI HABIT"}</small>
              <h3>{x.title}</h3>
              <b>{x.targetMinutes} min</b>
              <button
                className="lab-primary"
                onClick={() => call("PATCH", { kind: "habit", id: x.id, completed: !done })}
              >
                {done ? "✓ Done" : ar ? "إنجاز اليوم" : "Complete today"}
              </button>
              <Delete onClick={() => remove("habit", x.id)} />
            </CardBox>
          );
        })}
      </Grid>
    </>
  );
}
function Resources({
  data,
  ar,
  create,
  call,
  remove,
}: {
  data: Data;
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  call: (m: string, b?: unknown) => Promise<boolean>;
  remove: (k: string, id: string) => void;
}) {
  return (
    <>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="resource" />
        <SubjectSelect data={data} />
        <input name="title" placeholder={ar ? "اسم المصدر" : "Resource title"} required />
        <input name="url" type="url" placeholder="https://" />
        <textarea name="notes" placeholder={ar ? "ملاحظات" : "Notes"} />
      </Form>
      <Grid>
        {data.resources.map((x) => (
          <CardBox key={x.id}>
            <small>{x.subject}</small>
            <h3>{x.title}</h3>
            <p>{x.notes}</p>
            {x.url ? (
              <a href={x.url} target="_blank" rel="noopener noreferrer">
                {ar ? "فتح المصدر" : "Open resource"} ↗
              </a>
            ) : null}
            <button
              className="favorite"
              onClick={() => call("PATCH", { kind: "resource", id: x.id, favorite: !x.favorite })}
            >
              {x.favorite ? "★" : "☆"}
            </button>
            <Delete onClick={() => remove("resource", x.id)} />
          </CardBox>
        ))}
      </Grid>
    </>
  );
}
function Terms({
  data,
  ar,
  create,
  remove,
}: {
  data: Data;
  ar: boolean;
  create: (e: FormEvent<HTMLFormElement>) => void;
  remove: (k: string, id: string) => void;
}) {
  return (
    <>
      <Form onSubmit={create}>
        <input type="hidden" name="kind" value="term" />
        <input name="name" placeholder={ar ? "اسم الفصل الدراسي" : "Term name"} required />
        <input name="startsAt" type="date" required />
        <input name="endsAt" type="date" required />
        <label>
          <input name="isCurrent" type="checkbox" value="true" />
          {ar ? "الفصل الحالي" : "Current term"}
        </label>
      </Form>
      <Grid>
        {data.academicTerms.map((x) => (
          <CardBox key={x.id}>
            <small>{x.isCurrent ? "CURRENT TERM" : "ACADEMIC TERM"}</small>
            <h3>{x.name}</h3>
            <p>
              {new Date(x.startsAt).toLocaleDateString()} — {new Date(x.endsAt).toLocaleDateString()}
            </p>
            <Delete onClick={() => remove("term", x.id)} />
          </CardBox>
        ))}
      </Grid>
    </>
  );
}
function Privacy({ ar }: { ar: boolean }) {
  return (
    <div className="privacy-center">
      <span>◇</span>
      <h2>{ar ? "بياناتك تحت سيطرتك" : "Your data, under your control"}</h2>
      <p>
        {ar
          ? "يمكنك تنزيل نسخة منظمة من بياناتك الدراسية. البريد والجوال مخفيان داخل ملف التصدير."
          : "Download an organized copy of your study data. Email and phone are redacted."}
      </p>
      <p>استخدم زر تصدير بيانات الدراسة أعلى المساحة.</p>
      <article>
        <strong>{ar ? "بيانات الحساب الخاصة" : "Private by default"}</strong>
        <small>
          {ar
            ? "ملاحظاتك وبطاقاتك وأخطاؤك محفوظة داخل حسابك؛ لا توجد مشاركة عامة للبيانات."
            : "Notes, cards and mistakes never appear on your public profile."}
        </small>
      </article>
    </div>
  );
}
function Form({
  onSubmit,
  children,
}: {
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
  children: React.ReactNode;
}) {
  return (
    <form className="lab-form" onSubmit={onSubmit}>
      {children}
      <button className="lab-primary">＋ Save / حفظ</button>
    </form>
  );
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="lab-grid">{children}</div>;
}
function CardBox({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <article className="lab-card" style={color ? { borderTopColor: color } : undefined}>
      {children}
    </article>
  );
}
function Delete({ onClick }: { onClick: () => void }) {
  return (
    <button
      className="lab-delete"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-label="Delete"
    >
      ×
    </button>
  );
}
