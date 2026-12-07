export async function readChatStream(
  response: Response,
  onText: (text: string) => void,
  onEvent?: (event: { status?: string; metrics?: unknown; artifactJob?: { id: string; kind: string } }) => void,
) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({ error: "تعذّر الاتصال بالخادم (" + response.status + ")." }));
    throw new Error(data.error || "تعذّر إنشاء الرد.");
  }
  if (!response.body) throw new Error("الخادم لم يرسل محتوى.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = "",
    received = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = lines.pop() || "";
      if (done && pending.trim()) {
        lines.push(pending);
        pending = "";
      }
      for (const line of lines) {
        if (!line.trim()) continue;
        let event: {
          text?: string;
          error?: string;
          status?: string;
          metrics?: unknown;
          artifactJob?: { id: string; kind: string };
        };
        try {
          event = JSON.parse(line);
        } catch {
          throw new Error("وصل رد غير مكتمل. أعد المحاولة.");
        }
        onEvent?.(event);
        if (event.error) throw new Error(event.error);
        if (event.text) {
          received = true;
          onText(event.text);
        }
      }
      if (done) break;
    }
    if (!received) throw new Error("لم يصل نص من المساعد. أعد المحاولة.");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
