import { z } from "zod";
import { authenticated, apiError } from "../../../lib/server-access";
import { pageSchema } from "../../../lib/learning";
export async function GET(request: Request) {
  try {
    const { client } = await authenticated(request);
    const [docs, jobs] = await Promise.all([
      client
        .from("zeta_documents")
        .select("id,title,subject,pages,source_path,created_at")
        .order("created_at", { ascending: false })
        .limit(30),
      client
        .from("zeta_jobs")
        .select("id,document_id,kind,status,input,result,artifact_path,error,attempts,updated_at")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    if (docs.error || jobs.error) throw new Error("تعذّر فتح المكتبة. تحقق من الاتصال.");
    return Response.json({ documents: docs.data, jobs: jobs.data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    const { client, user } = await authenticated(request);
    const raw = await request.text();
    if (raw.length > 450000) throw new Error("حد النص المستخرج 120 ألف حرف.");
    const value = z
      .object({
        title: z.string().trim().min(1).max(160),
        subject: z.string().max(80),
        pages: z.array(pageSchema).min(1).max(100),
        source_path: z.string().nullable().optional(),
      })
      .parse(JSON.parse(raw));
    if (value.pages.reduce((n, p) => n + p.text.length, 0) > 120000) throw new Error("حد النص المستخرج 120 ألف حرف.");
    if (value.source_path && !value.source_path.startsWith(user.id + "/")) throw new Error("مسار غير صالح.");
    const { data, error } = await client
      .from("zeta_documents")
      .insert({ ...value, user_id: user.id })
      .select()
      .single();
    if (error)
      throw new Error(error.message.includes("LIMIT") ? "وصلت لحد 30 درسًا. صدّر دروسك أولًا." : "تعذّر حفظ الدرس.");
    return Response.json(data);
  } catch (e) {
    return apiError(e);
  }
}
