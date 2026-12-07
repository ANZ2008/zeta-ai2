import { authenticated, apiError } from "../../../lib/server-access";
export async function GET(request: Request) {
  try {
    const { client } = await authenticated(request);
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [metrics, docs, jobs, windowCount] = await Promise.all([
      client
        .from("zeta_usage")
        .select("kind,model,input_tokens,output_tokens,cached_tokens,duration_ms,created_at")
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(500),
      client.from("zeta_documents").select("pages"),
      client.from("zeta_jobs").select("id,status,kind,created_at").order("created_at", { ascending: false }).limit(150),
      client
        .from("zeta_jobs")
        .select("id", { count: "exact", head: true })
        .gte("created_at", new Date(Date.now() - 15 * 60000).toISOString()),
    ]);
    if (metrics.error || docs.error || jobs.error || windowCount.error) throw new Error("تعذّر تحميل الاستهلاك.");
    return Response.json(
      {
        metrics: metrics.data,
        documents: docs.data?.length || 0,
        pages: docs.data?.reduce((n, d) => n + (Array.isArray(d.pages) ? d.pages.length : 0), 0) || 0,
        jobs: jobs.data,
        windowJobs: windowCount.count,
        limit: 8,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return apiError(e);
  }
}
