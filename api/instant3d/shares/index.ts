import { readKitchenToken } from "../../_lib/kitchenAuth.js";
import { newShareId } from "../../_lib/shareId.js";
import { supabaseProjectRepo, supabaseShareRepo } from "../../_lib/shareRest.js";
import { supabaseRest, supabaseRestEnabled } from "../../_lib/supabaseRest.js";
import { handleShareCreate, handleShareRead, handleShareUpdate } from "../../../3d-intero-app/src/lib/share-doc.js";

export const config = { maxDuration: 30 };

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function readShare(id: string) {
  const result = await handleShareRead(supabaseShareRepo(), supabaseProjectRepo(), id);
  if (result.status === 404) {
    const row = await supabaseShareRepo().get(id);
    if (row) return json({ name: row.name, payload: row.payload }, 200);
  }
  return json(result.body, result.status);
}

export async function GET(request: Request) {
  if (!supabaseRestEnabled()) return json({ error: "Share API not configured" }, 503);
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!id) return json({ error: "Tautan tidak valid" }, 400);
  try {
    return await readShare(id);
  } catch (error) {
    return json({ error: (error as Error).message || "Failed to load share" }, 500);
  }
}

export async function PATCH(request: Request) {
  if (!supabaseRestEnabled()) return json({ error: "Share API not configured" }, 503);
  const id = new URL(request.url).searchParams.get("id") || "";
  try {
    const body = (await request.json()) as { project?: unknown };
    const result = await handleShareUpdate({ repo: supabaseShareRepo(), projects: supabaseProjectRepo(), id, project: body?.project });
    return json(result.body, result.status);
  } catch (error) {
    return json({ error: (error as Error).message || "Failed to update share" }, 500);
  }
}

export async function POST(request: Request) {
  if (!supabaseRestEnabled()) {
    return json({ error: "Share API not configured (Supabase env missing)" }, 503);
  }
  try {
    const body = (await request.json()) as { id?: string; project?: unknown; name?: string; app?: string; mode?: string; docId?: string; cloudId?: string };
    if (typeof body.id === "string" && body.project && !body.mode) {
      const result = await handleShareUpdate({ repo: supabaseShareRepo(), projects: supabaseProjectRepo(), id: body.id, project: body.project });
      return json(result.body, result.status);
    }
    const project = body?.project;
    if (!project || typeof project !== "object") return json({ error: "Missing project" }, 400);
    const rec = project as { name?: string; projectName?: string };
    const name = String(body.name || rec.projectName || rec.name || "Shared project");
    if (body.app !== "3d-intero") {
      const id = newShareId();
      await supabaseRest("instant3d_shares", {
        method: "POST",
        prefer: "return=minimal",
        body: JSON.stringify({ id, name: name.slice(0, 200), payload: { app: "Instant 3D", version: 1, project } }),
      });
      return json({ id });
    }
    const result = await handleShareCreate({
      repo: supabaseShareRepo(),
      projects: supabaseProjectRepo(),
      project,
      mode: body.mode === "edit" ? "edit" : "view",
      docId: typeof body.docId === "string" ? body.docId : null,
      cloudId: typeof body.cloudId === "string" ? body.cloudId : null,
      ownerId: readKitchenToken(request.headers.get("authorization"))?.sub ?? null,
      newId: () => newShareId(),
    });
    return json(result.body, result.status);
  } catch (error) {
    return json({ error: (error as Error).message || "Failed to create share" }, 500);
  }
}
