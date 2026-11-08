import { supabaseKitchenStore } from "./kitchenSupabase.js";
import { supabaseRest } from "./supabaseRest.js";
import type { ProjectRepo, ShareRepo } from "../../3d-intero-app/src/lib/share-doc.js";

function q(value: string): string {
  return encodeURIComponent(value);
}

export function supabaseShareRepo(): ShareRepo {
  return {
    async get(id) {
      const rows = await supabaseRest<Array<{ name: string; payload: unknown }>>(
        `instant3d_shares?select=name,payload&id=eq.${q(id)}&limit=1`,
      );
      const row = rows?.[0];
      return row ? { name: row.name, payload: row.payload } : null;
    },
    async put(id, row) {
      await supabaseRest(`instant3d_shares?on_conflict=id`, {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: JSON.stringify({ id, name: row.name.slice(0, 200), payload: row.payload }),
      });
    },
  };
}

export function supabaseProjectRepo(): ProjectRepo {
  return {
    async read(ownerId, id) {
      const row = await supabaseKitchenStore.getProject(ownerId, id);
      return row?.payload ?? null;
    },
    async save(ownerId, id, name, project) {
      await supabaseKitchenStore.saveProject(ownerId, { id, name, payload: project });
    },
  };
}
