import test from "node:test";
import assert from "node:assert/strict";
import { geminiKeys, modelChain, withGemini } from "../lib/gemini";
import { dailyAiLimit } from "../lib/quota";

function withEnv(values: Record<string, string | undefined>, run: () => Promise<void> | void) {
  const saved: Record<string, string | undefined> = {};
  for (const name of Object.keys(values)) {
    saved[name] = process.env[name];
    if (values[name] === undefined) delete process.env[name];
    else process.env[name] = values[name];
  }
  return Promise.resolve(run()).finally(() => {
    for (const name of Object.keys(saved)) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
  });
}

const failure = (status: number) => Object.assign(new Error("fail " + status), { status });

test("collects numbered keys and removes duplicates", () =>
  withEnv(
    { GEMINI_API_KEY: "a", GEMINI_API_KEY1: "b", GEMINI_API_KEY2: "a", GEMINI_API_KEY5: " c ", API_KEY: undefined },
    () => {
      assert.deepEqual(geminiKeys().sort(), ["a", "b", "c"]);
    },
  ));

test("fallback model is added only when it differs", () =>
  withEnv({ GEMINI_MODEL: "m-fast", GEMINI_REASONING_MODEL: "m-deep", GEMINI_FALLBACK_MODEL: "m-fast" }, () => {
    assert.deepEqual(modelChain(true), ["m-deep", "m-fast"]);
    assert.deepEqual(modelChain(false), ["m-fast"]);
  }));

test("rotates to the next key on 429 and 500", () =>
  withEnv(
    { GEMINI_API_KEY: "a", GEMINI_API_KEY1: "b", GEMINI_API_KEY2: "c", GEMINI_MODEL: "m", GEMINI_FALLBACK_MODEL: "m" },
    async () => {
      let calls = 0;
      const result = await withGemini(false, async () => {
        calls += 1;
        if (calls === 1) throw failure(429);
        if (calls === 2) throw failure(500);
        return "ok";
      });
      assert.equal(result.value, "ok");
      assert.equal(calls, 3);
    },
  ));

test("moves to the fallback model when the primary is unavailable", () =>
  withEnv(
    { GEMINI_API_KEY: "a", GEMINI_API_KEY1: "b", GEMINI_REASONING_MODEL: "deep", GEMINI_FALLBACK_MODEL: "lite" },
    async () => {
      const seen: string[] = [];
      const result = await withGemini(true, async ({ model }) => {
        seen.push(model);
        if (model === "deep") throw failure(404);
        return model;
      });
      assert.equal(result.model, "lite");
      assert.deepEqual(seen, ["deep", "lite"]);
    },
  ));

test("stops retrying when the caller vetoes it", () =>
  withEnv({ GEMINI_API_KEY: "a", GEMINI_API_KEY1: "b", GEMINI_MODEL: "m", GEMINI_FALLBACK_MODEL: "m" }, async () => {
    let calls = 0;
    await assert.rejects(
      withGemini(
        false,
        async () => {
          calls += 1;
          throw failure(503);
        },
        () => false,
      ),
    );
    assert.equal(calls, 1);
  }));

test("throws the last error when every key fails", () =>
  withEnv({ GEMINI_API_KEY: "a", GEMINI_API_KEY1: "b", GEMINI_MODEL: "m", GEMINI_FALLBACK_MODEL: "m" }, async () => {
    await assert.rejects(
      withGemini(false, async () => {
        throw failure(429);
      }),
      /fail 429/,
    );
  }));

test("daily limit reads DAILY_AI_LIMIT with a safe default", () =>
  withEnv({ DAILY_AI_LIMIT: undefined }, () => {
    assert.equal(dailyAiLimit(), 150);
    process.env.DAILY_AI_LIMIT = "40";
    assert.equal(dailyAiLimit(), 40);
    process.env.DAILY_AI_LIMIT = "nonsense";
    assert.equal(dailyAiLimit(), 150);
  }));

test("error descriptions never contain the API key", async () => {
  const { describeError } = await import("../lib/gemini");
  const text = describeError(
    new Error(
      '{"error":{"code":429,"message":"Quota exceeded for metric generate_requests_per_day, key AIzaSyA1234567890abcdefghijklmnopqrstuv","status":"RESOURCE_EXHAUSTED"}} ?key=secret123',
    ),
  );
  assert.match(text, /generate_requests_per_day/);
  assert.doesNotMatch(text, /AIza|secret123/);
});

test("a 503 overload skips the remaining keys and goes straight to the fallback model", () =>
  withEnv(
    {
      GEMINI_API_KEY: "a",
      GEMINI_API_KEY1: "b",
      GEMINI_API_KEY2: "c",
      GEMINI_REASONING_MODEL: "deep",
      GEMINI_FALLBACK_MODEL: "lite",
    },
    async () => {
      const seen: string[] = [];
      const result = await withGemini(true, async ({ model }) => {
        seen.push(model);
        if (model === "deep") throw failure(503);
        return "ok";
      });
      assert.equal(result.model, "lite");
      assert.deepEqual(seen, ["deep", "lite"]);
    },
  ));
