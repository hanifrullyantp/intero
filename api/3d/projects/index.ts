import { handleDelete, handleList, handleRead, handleSave, kitchenResult, kitchenStoreOrNull, kitchenUserId } from "../../_lib/kitchenHttp.js";

export const config = { maxDuration: 30 };

function storeAndUser(request: Request) {
  const store = kitchenStoreOrNull();
  if (!store) return { error: Response.json({ error: "Database akun belum dikonfigurasi" }, { status: 503 }) };
  const userId = kitchenUserId(request);
  if (!userId) return { error: Response.json({ error: "Masuk dulu untuk memakai proyek akun" }, { status: 401 }) };
  return { store, userId };
}

export async function GET(request: Request) {
  const ctx = storeAndUser(request);
  if ("error" in ctx) return ctx.error;
  const id = new URL(request.url).searchParams.get("id");
  if (id) return kitchenResult(await handleRead(ctx.store, ctx.userId, id));
  return kitchenResult(await handleList(ctx.store, ctx.userId));
}

export async function DELETE(request: Request) {
  const ctx = storeAndUser(request);
  if ("error" in ctx) return ctx.error;
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!id) return Response.json({ error: "Proyek tidak ditemukan" }, { status: 404 });
  return kitchenResult(await handleDelete(ctx.store, ctx.userId, id));
}

export async function POST(request: Request) {
  const ctx = storeAndUser(request);
  if ("error" in ctx) return ctx.error;
  return kitchenResult(await handleSave(ctx.store, ctx.userId, request));
}
