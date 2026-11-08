import { supabaseProjectRepo, supabaseShareRepo } from "../../_lib/shareRest.js";
import { supabaseRestEnabled } from "../../_lib/supabaseRest.js";
import { handleShareRead, handleShareUpdate } from "../../../3d-intero-app/src/lib/share-doc.js";

export const config = { maxDuration: 15 };

function json(data: unknown, status = 200, cache = "no-store") {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": cache },
  });
}

async function shareId(request: Request, context?: { params?: { id?: string } | Promise<{ id?: string }> }): Promise<string> {
  try {
    const params = context?.params ? await context.params : undefined;
    if (params?.id) return params.id;
  } catch { /* pathname fallback */ }
  const part = new URL(request.url).pathname.split("/").filter(Boolean).pop() || "";
  return decodeURIComponent(part);
}

export async function GET(request: Request, context?: { params?: { id?: string } | Promise<{ id?: string }> }) {
  if (!supabaseRestEnabled()) return json({ error: "Share API not configured" }, 503);
  const id = await shareId(request, context);
  try {
    const result = await handleShareRead(supabaseShareRepo(), supabaseProjectRepo(), id);
    if (result.status === 404) {
      const row = await supabaseShareRepo().get(id);
      if (row) return json({ name: row.name, payload: row.payload }, 200, "public, max-age=60");
    }
    return json(result.body, result.status, result.status === 200 ? "no-store" : "no-store");
  } catch (error) {
    return json({ error: (error as Error).message || "Failed to load share" }, 500);
  }
}

export async function PATCH(request: Request, context?: { params?: { id?: string } | Promise<{ id?: string }> }) {
  if (!supabaseRestEnabled()) return json({ error: "Share API not configured" }, 503);
  const id = await shareId(request, context);
  try {
    const body = (await request.json()) as { project?: unknown };
    const result = await handleShareUpdate({
      repo: supabaseShareRepo(),
      projects: supabaseProjectRepo(),
      id,
      project: body?.project,
    });
    return json(result.body, result.status);
  } catch (error) {
    return json({ error: (error as Error).message || "Failed to update share" }, 500);
  }
}
