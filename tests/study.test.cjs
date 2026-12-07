const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
function load(file, mocks = {}) {
  const filename = path.resolve(file),
    m = new Module(filename, module);
  m.filename = filename;
  m.paths = Module._nodeModulePaths(path.dirname(filename));
  const normal = m.require.bind(m);
  m.require = (key) => (key in mocks ? mocks[key] : normal(key));
  m._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText,
    filename,
  );
  return m.exports;
}
const study = load("lib/study.ts"),
  { readChatStream } = load("lib/chat-stream.ts");
test("reverse plan stays between now and exam, including exam within one day", () => {
  const now = new Date("2026-12-04T10:00:00Z"),
    exam = { title: "فيزياء", subject: "فيزياء", examAt: "2026-12-04T18:00:00Z", syllabusScope: "درس 1\nدرس 2" };
  const tasks = study.reversePlan(exam, 25, now);
  assert.equal(tasks.length, 2);
  assert(tasks.every((t) => t.date >= "2026-12-04" && t.date <= "2026-12-04"));
  assert(tasks.every((t) => !t.done));
  assert.throws(() => study.reversePlan({ ...exam, examAt: "2026-01-01" }, 25, now));
});
test("flashcard review updates interval and habit logs do not duplicate a day", () => {
  let s = study.emptyStudy();
  s.subjects = [{ id: "s", name: "فيزياء", color: "#56c" }];
  s = study.studyCommand(s, "POST", {
    kind: "flashcard",
    subject: "فيزياء",
    question: "ما القوة؟",
    answer: "تأثير",
    difficulty: 3,
  });
  const id = s.flashcards[0].id;
  s = study.studyCommand(s, "PATCH", { kind: "flashcard", id, quality: 5 });
  assert.equal(s.flashcards[0].reviewCount, 1);
  assert.equal(s.flashcards[0].intervalDays, 3);
  s = study.studyCommand(s, "POST", { kind: "habit", title: "مراجعة" });
  const habit = s.habits[0].id;
  s = study.studyCommand(s, "PATCH", { kind: "habit", id: habit, completed: true });
  s = study.studyCommand(s, "PATCH", { kind: "habit", id: habit, completed: false });
  assert.equal(s.habitLogs.length, 1);
  assert.equal(s.habitLogs[0].completed, false);
});
test("study restoration rejects malformed imports; summary uses only actual records", () => {
  const s = study.restoreStudy({
    tasks: [{ id: "a", title: "bad", subject: "عام", date: 14 }],
    sessions: [{ id: "x", subject: "عام", at: "bad", minutes: 100 }],
  });
  assert.equal(s.tasks.length, 0);
  assert.equal(s.sessions.length, 0);
  assert.equal(study.studyStats(s).points, 0);
  assert.equal(
    study.validQuestion({ question: "Q", options: ["a", "b", "c", "d"], answer: 4, hint: "H", explanation: "E" }),
    false,
  );
});
test("chat parser retains split Arabic chunks and final unterminated line", async () => {
  const enc = new TextEncoder(),
    bytes = enc.encode('{"status":"connecting"}\n{"text":"مرحبًا"}\n{"text":" بك"}');
  const response = new Response(
    new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += 3) c.enqueue(bytes.slice(i, i + 3));
        c.close();
      },
    }),
  );
  let text = "";
  await readChatStream(response, (t) => (text += t));
  assert.equal(text, "مرحبًا بك");
});
test("upstream errors are displayed even after a partial reply", async () => {
  await assert.rejects(
    readChatStream(new Response('{"text":"جزء"}\n{"error":"حصة غير متاحة"}\n'), () => {}),
    /حصة/,
  );
  await assert.rejects(
    readChatStream(new Response("Bad gateway", { status: 502 }), () => {}),
    /502/,
  );
});
function server(create, user = { id: "test-user", is_anonymous: false }, quota = async () => {}) {
  const genai = {
    GoogleGenAI: class {
      constructor() {
        this.models = { generateContentStream: create };
      }
    },
  };
  return load("app/api/chat/route.ts", {
    "@google/genai": genai,
    "../../../lib/gemini": load("lib/gemini.ts", { "@google/genai": genai }),
    "../../../lib/openrouter": load("lib/openrouter.ts"),
    "../../../lib/quota": { assertDailyQuota: quota, DAILY_LIMIT_MESSAGE: "الحد اليومي" },
    "../../../lib/usage": { recordUsage: async () => {} },
    "../../../lib/learning": { retrievePages: () => [], sourceText: () => "" },
    "next/server": { after: () => {} },
    "../../../lib/supabase": {
      getUserSupabase: () => ({}),
      getServerSupabase: () => ({ auth: { getUser: async () => ({ data: { user }, error: null }) } }),
    },
  });
}
const req = () =>
  new Request("http://localhost/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer test" },
    body: JSON.stringify({ messages: [{ role: "user", content: "اختبار" }] }),
  });
test("server requires authentication before contacting model", async () => {
  let called = false;
  const { POST } = server(async () => {
    called = true;
  });
  const r = await POST(new Request("http://localhost/api/chat", { method: "POST", body: "{}" }));
  assert.equal(r.status, 401);
  assert.equal(called, false);
});
test("server streams visible text, uses correct SDK timeout, and never exposes its API key", async () => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only-not-real";
  try {
    const { POST } = server(async (args) => {
      assert.equal(args.config.httpOptions.timeout, 42000);
      assert.equal(args.config.httpOptions.retryOptions.attempts, 1);
      assert(args.config.abortSignal instanceof AbortSignal);
      assert.equal(args.config.thinkingConfig.thinkingLevel, "LOW");
      return (async function* () {
        yield { text: "وصل الرد" };
      })();
    });
    let text = "";
    await readChatStream(await POST(req()), (t) => (text += t));
    assert.equal(text, "وصل الرد");
    assert(!text.includes(process.env.GEMINI_API_KEY));
  } finally {
    if (old === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old;
  }
});
test("server provider failures terminate the stream with actionable errors", async () => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only";
  try {
    const { POST } = server(async () => {
      throw { status: 429 };
    });
    await assert.rejects(
      readChatStream(await POST(req()), () => {}),
      /حصة/,
    );
  } finally {
    if (old === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old;
  }
});
test("server refuses requests after the daily limit without contacting the model", async () => {
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-only";
  try {
    let called = false;
    const { POST } = server(
      async () => {
        called = true;
      },
      undefined,
      async () => {
        throw new Error("وصلت إلى الحد اليومي");
      },
    );
    const r = await POST(req());
    assert.equal(r.status, 429);
    assert.match((await r.json()).error, /الحد اليومي/);
    assert.equal(called, false);
  } finally {
    if (old === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old;
  }
});
test("server retries another key when the first is rate limited", async () => {
  const saved = { a: process.env.GEMINI_API_KEY, b: process.env.GEMINI_API_KEY1 };
  process.env.GEMINI_API_KEY = "k1";
  process.env.GEMINI_API_KEY1 = "k2";
  try {
    let calls = 0;
    const { POST } = server(async () => {
      calls++;
      if (calls === 1) throw { status: 429 };
      return (async function* () {
        yield { text: "نجح" };
      })();
    });
    let text = "";
    await readChatStream(await POST(req()), (t) => (text += t));
    assert.equal(text, "نجح");
    assert.equal(calls, 2);
  } finally {
    for (const [k, v] of [
      ["GEMINI_API_KEY", saved.a],
      ["GEMINI_API_KEY1", saved.b],
    ]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test("server falls back to OpenRouter when every Gemini key is rate limited", async () => {
  const saved = { g: process.env.GEMINI_API_KEY, o: process.env.OPENROUTER_API_KEY, fetch: global.fetch };
  process.env.GEMINI_API_KEY = "k1";
  process.env.OPENROUTER_API_KEY = "or-test";
  let sent;
  global.fetch = async (url, init) => {
    sent = { url, body: JSON.parse(init.body), auth: init.headers.Authorization };
    const sse =
      ": OPENROUTER PROCESSING\n\n" +
      'data: {"model":"free/model","choices":[{"delta":{"content":"رد "}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"احتياطي"}}],"usage":{"prompt_tokens":5,"completion_tokens":2}}\n\n' +
      "data: [DONE]\n\n";
    return new Response(sse, { status: 200 });
  };
  try {
    const { POST } = server(async () => {
      throw { status: 429 };
    });
    let text = "";
    await readChatStream(await POST(req()), (t) => (text += t));
    assert.equal(text, "رد احتياطي");
    assert.equal(sent.url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(sent.body.model, "openrouter/free");
    assert.equal(sent.auth, "Bearer or-test");
  } finally {
    global.fetch = saved.fetch;
    for (const [k, v] of [
      ["GEMINI_API_KEY", saved.g],
      ["OPENROUTER_API_KEY", saved.o],
    ]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
test("server reports a clear error when Gemini and OpenRouter both fail", async () => {
  const saved = { g: process.env.GEMINI_API_KEY, o: process.env.OPENROUTER_API_KEY, fetch: global.fetch };
  process.env.GEMINI_API_KEY = "k1";
  process.env.OPENROUTER_API_KEY = "or-test";
  global.fetch = async () =>
    new Response('{"error":{"message":"Rate limit exceeded: free-models-per-day"}}', { status: 429 });
  try {
    const { POST } = server(async () => {
      throw { status: 429 };
    });
    await assert.rejects(
      readChatStream(await POST(req()), () => {}),
      /مشغول/,
    );
  } finally {
    global.fetch = saved.fetch;
    for (const [k, v] of [
      ["GEMINI_API_KEY", saved.g],
      ["OPENROUTER_API_KEY", saved.o],
    ]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
