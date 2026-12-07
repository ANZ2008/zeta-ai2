import { after } from "next/server";
import { authenticated, apiError } from "../../../../lib/server-access";
import { runLearningJob } from "../../../../lib/learning-worker";
export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { client, user } = await authenticated(request);
    const { id } = await params;
    if (!/^[\da-f-]{36}$/i.test(id)) throw new Error("معرّف غير صالح.");
    const { data } = await client.from("zeta_jobs").select("id,status,attempts").eq("id", id).single();
    if (!data) return Response.json({ error: "المهمة غير موجودة." }, { status: 404 });
    if (data.attempts >= 3) throw new Error("انتهت محاولات هذه المهمة. أنشئ طلبًا جديدًا.");
    after(() => runLearningJob(client, id, user.id));
    return Response.json({ ok: true }, { status: 202 });
  } catch (e) {
    return apiError(e);
  }
}
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { client } = await authenticated(request);
    const { id } = await params;
    const { data } = await client.from("zeta_jobs").select("status,artifact_path").eq("id", id).single();
    if (data?.status !== "completed" || !data.artifact_path)
      return Response.json({ error: "الملف غير جاهز." }, { status: 404 });
    const { data: signed, error } = await client.storage
      .from("zeta-private")
      .createSignedUrl(data.artifact_path, 120, { download: true });
    if (error) throw new Error("تعذّر تنزيل الملف.");
    return Response.json({ url: signed.signedUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return apiError(e);
  }
}
