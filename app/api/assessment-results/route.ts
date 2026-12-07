import { z } from "zod";
import { authenticated, apiError } from "../../../lib/server-access";
const resultSchema = z.object({
  id: z.uuid(),
  at: z.iso.datetime(),
  subject: z.string().max(80),
  mode: z.enum(["practice", "diagnostic", "exam"]),
  correct: z.number().int().min(0).max(25),
  total: z.number().int().min(0).max(25),
  unanswered: z.number().int().min(0).max(25),
  manual: z.number().int().min(0).max(25),
  hints: z.number().int().min(0).max(25),
  concepts: z
    .array(
      z.object({ name: z.string().max(120), correct: z.number().min(0).max(25), total: z.number().min(0).max(25) }),
    )
    .max(25),
  recommendation: z.enum(["beginner", "intermediate", "advanced"]),
});
export async function POST(request: Request) {
  try {
    const { client, user } = await authenticated(request);
    const raw = await request.text();
    if (raw.length > 60000) throw new Error("التقرير أكبر من الحد.");
    const { result } = z.object({ result: resultSchema }).parse(JSON.parse(raw));
    const { error } = await client
      .from("zeta_assessment_results")
      .insert({ user_id: user.id, job_id: result.id, result });
    if (error && error.code !== "23505") throw new Error("تعذّر حفظ التقرير.");
    return Response.json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
export async function GET(request: Request) {
  try {
    const { client } = await authenticated(request);
    const { data, error } = await client
      .from("zeta_assessment_results")
      .select("result,created_at")
      .order("created_at", { ascending: false })
      .limit(150);
    if (error) throw new Error("تعذّر فتح التقارير.");
    return Response.json({ reports: data }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return apiError(e);
  }
}
