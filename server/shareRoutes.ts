import type { Express, Request, Response } from "express";
import { readKitchenToken } from "../api/_lib/kitchenAuth.ts";
import { kitchenSupabaseEnabled, supabaseKitchenStore } from "../api/_lib/kitchenSupabase.ts";
import type { KitchenStore } from "../api/_lib/kitchenStore.ts";
import {
  handleShareCreate,
  handleShareRead,
  handleShareUpdate,
  type ProjectRepo,
  type ShareRepo,
} from "../3d-intero-app/src/lib/share-doc.ts";
import { sqliteKitchenStore } from "./kitchenSqlite.ts";
import { newShareId } from "./shareId.ts";
import { createShare, getShare, putShare } from "./instant3dShares.ts";
import { createShareSupabase, getShareSupabase, putShareSupabase, supabaseSharesEnabled } from "./supabaseShares.ts";

function repo(): ShareRepo {
  if (supabaseSharesEnabled()) {
    return {
      async get(id) {
        const row = await getShareSupabase(id);
        return row ? { name: row.name, payload: row.payload } : null;
      },
      async put(id, row) { await putShareSupabase(id, row.name, row.payload); },
    };
  }
  return {
    get(id) {
      const row = getShare(id);
      if (!row) return Promise.resolve(null);
      try { return Promise.resolve({ name: row.name, payload: JSON.parse(row.payload) as unknown }); }
      catch { return Promise.resolve({ name: row.name, payload: row.payload }); }
    },
    put(id, row) {
      putShare(id, row.name, row.payload);
      return Promise.resolve();
    },
  };
}

function projects(): ProjectRepo {
  const store: KitchenStore = kitchenSupabaseEnabled() ? supabaseKitchenStore : sqliteKitchenStore;
  return {
    async read(ownerId, id) {
      const row = await store.getProject(ownerId, id);
      return row?.payload ?? null;
    },
    async save(ownerId, id, name, project) {
      await store.saveProject(ownerId, { id, name, payload: project });
    },
  };
}

function ownerId(req: Request): string | null {
  const auth = req.headers.authorization;
  const header = Array.isArray(auth) ? auth[0] : auth;
  return readKitchenToken(typeof header === "string" ? header : null)?.sub ?? null;
}

function send(res: Response, result: { status: number; body: Record<string, unknown> }, cache = false) {
  if (cache) res.setHeader("Cache-Control", "public, max-age=60");
  else res.setHeader("Cache-Control", "no-store");
  res.status(result.status).json(result.body);
}

export function registerShareRoutes(app: Express) {
  app.get("/api/instant3d/shares", async (req, res) => {
    const id = typeof req.query.id === "string" ? req.query.id : "";
    if (!id) { res.status(400).json({ error: "Tautan tidak valid" }); return; }
    try {
      const result = await handleShareRead(repo(), projects(), id);
      if (result.status === 404) {
        const row = await repo().get(id);
        if (row) { res.json({ name: row.name, payload: row.payload }); return; }
      }
      send(res, result);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message || "Failed to load share" });
    }
  });

  app.patch("/api/instant3d/shares", async (req, res) => {
    const id = typeof req.query.id === "string" ? req.query.id : "";
    try {
      send(res, await handleShareUpdate({ repo: repo(), projects: projects(), id, project: req.body?.project }));
    } catch (error) {
      res.status(500).json({ error: (error as Error).message || "Failed to update share" });
    }
  });

  app.post("/api/instant3d/shares", async (req, res) => {
    if (typeof req.body?.id === "string" && req.body?.project && !req.body?.mode) {
      try {
        send(res, await handleShareUpdate({ repo: repo(), projects: projects(), id: req.body.id, project: req.body.project }));
      } catch (error) {
        res.status(500).json({ error: (error as Error).message || "Failed to update share" });
      }
      return;
    }
    const project = req.body?.project;
    if (!project || typeof project !== "object") {
      res.status(400).json({ error: "Missing project" });
      return;
    }
    if (req.body?.app !== "3d-intero") {
      const rec = project as { name?: string; projectName?: string };
      const name = String(req.body?.name || rec.projectName || rec.name || "Shared project");
      try {
        if (supabaseSharesEnabled()) {
          const { id } = await createShareSupabase(name, project);
          res.json({ id });
          return;
        }
        res.json(createShare(name, project));
      } catch (error) {
        res.status(500).json({ error: (error as Error).message || "Failed to create share" });
      }
      return;
    }
    try {
      const result = await handleShareCreate({
        repo: repo(),
        projects: projects(),
        project,
        mode: req.body?.mode === "edit" ? "edit" : "view",
        docId: typeof req.body?.docId === "string" ? req.body.docId : null,
        cloudId: typeof req.body?.cloudId === "string" ? req.body.cloudId : null,
        ownerId: ownerId(req),
        newId: () => newShareId(),
      });
      send(res, result);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message || "Failed to create share" });
    }
  });

  app.get("/api/instant3d/shares/:id", async (req, res) => {
    const id = String(req.params.id || "");
    try {
      const result = await handleShareRead(repo(), projects(), id);
      if (result.status === 404) {
        const row = await repo().get(id);
        if (row) {
          res.setHeader("Cache-Control", "public, max-age=60");
          res.json({ name: row.name, payload: row.payload });
          return;
        }
      }
      send(res, result);
    } catch (error) {
      res.status(500).json({ error: (error as Error).message || "Failed to load share" });
    }
  });

  app.patch("/api/instant3d/shares/:id", async (req, res) => {
    try {
      send(res, await handleShareUpdate({
        repo: repo(),
        projects: projects(),
        id: String(req.params.id || ""),
        project: req.body?.project,
      }));
    } catch (error) {
      res.status(500).json({ error: (error as Error).message || "Failed to update share" });
    }
  });
}
