import { after } from "next/server";
import { createHash } from "node:crypto";
import { artifactDraftSchema } from "../../../lib/coaching";
import { z } from "zod";
import { authenticated, apiError } from "../../../lib/server-access";
import { runLearningJob } from "../../../lib/learning-worker";
import { primaryModel } from "../../../lib/gemini";
import { assertDailyQuota } from "../../../lib/quota";
const AI_JOB_KINDS = ["pack", "ocr", "assessment", "solution", "rewrite"];
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(request: Request) {
  try {
    const { client, user } = await authenticated(request);
    const raw = await request.text();
    if (raw.length > 150000) throw new Error("المحتوى أكبر من الحد.");
    const value = z
      .object({
        kind: z.enum(["pack", "pdf", "docx", "pptx", "xlsx", "ocr", "assessment", "solution", "rewrite"]),
        document_id: z.uuid().nullable().optional(),
        input: z.object({
          level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
          draft: artifactDraftSchema.optional(),
          mode: z.enum(["practice", "diagnostic", "exam"]).optional(),
          durationSeconds: z.number().int().min(60).max(7200).optional(),
          problem: z.string().max(8000).optional(),
          solution: z.string().max(8000).optional(),
          instruction: z.string().max(600).optional(),
          title: z.string().max(160).optional(),
          text: z.string().max(16000).optional(),
          path: z.string().max(300).optional(),
          packId: z.uuid().optional(),
          answers: z.boolean().optional(),
          quality: z.enum(["fast", "deep"]).optional(),
        }),
      })
      .parse(JSON.parse(raw));
    if (["pack", "assessment"].includes(value.kind) && !value.document_id) throw new Error("اختر الدرس أولًا.");
    if (value.input.path && !value.input.path.startsWith(user.id + "/")) throw new Error("مسار غير صالح.");
    let fingerprint: string | undefined;
    if (value.kind === "pack") {
      const { data: doc } = await client
        .from("zeta_documents")
        .select("pages,title")
        .eq("id", value.document_id!)
        .single();
      if (!doc) throw new Error("الدرس غير موجود.");
      fingerprint = createHash("sha256")
        .update(JSON.stringify([doc.pages, doc.title, primaryModel(value.input.quality === "deep"), "pack-v2"]))
        .digest("hex");
      const { data: old } = await client
        .from("zeta_jobs")
        .select("id,input")
        .eq("document_id", value.document_id!)
        .eq("kind", "pack")
        .eq("status", "completed")
        .order("created_at", { ascending: false });
      const reused = old?.find((j) => j.input.fingerprint === fingerprint);
      if (reused) return Response.json({ id: reused.id, reused: true });
    }
    if (AI_JOB_KINDS.includes(value.kind)) await assertDailyQuota(client, user.id);
    const { data, error } = await client
      .from("zeta_jobs")
      .insert({ ...value, input: { ...value.input, ...(fingerprint ? { fingerprint } : {}) }, user_id: user.id })
      .select("id")
      .single();
    if (error)
      throw new Error(
        error.message.includes("LIMIT") ? "وصلت إلى حد المهام. انتظر 15 دقيقة أو نظف مكتبتك." : "تعذّر بدء المهمة.",
      );
    after(() => runLearningJob(client, data.id, user.id));
    return Response.json(data, { status: 202 });
  } catch (e) {
    return apiError(e);
  }
}
