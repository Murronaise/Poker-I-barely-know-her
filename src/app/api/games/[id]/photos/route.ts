// Photos from one night. Nothing but this can reach the files or the list
// (supabase/migrations/20261228_night_photos.sql), so every rule is here:
//
//   GET     the night's photos, for anyone logged in. The links stop working after an hour.
//   POST    add one (a form with `full`, `small`, `width`, `height`), for anyone logged in.
//   DELETE  ?photo=<id>, for whoever added it, or a host.
//
// GET sends { ok: false, missing: true } until the database change is made.

import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isAdminDb } from "@/lib/auth";
import { gameActionBlock } from "@/lib/game-guards";
import { isGameSaved } from "@/lib/games-db";
import { getHistoricalGame } from "@/lib/historical-games";
import { MAX_BYTES, MOST_PHOTOS, PHOTO_BUCKET, pictureType, smallPath, type NightPhoto } from "@/lib/night-photos";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const LINK_SECONDS = 60 * 60;
type Row = { id: number; storage_path: string; uploaded_by: string | null; width: number | null; height: number | null };
type Context = { params: Promise<{ id: string }> };

const fail = (status: number, error: string) => NextResponse.json({ ok: false, error }, { status });

/** Who's asking and for which night, or the answer to send back instead. */
async function come(params: Context["params"]) {
  const { id: gameId } = await params;
  const mine = await createSupabaseServerClient();
  const { data } = await mine.auth.getUser();
  if (!data.user) return { no: fail(401, "Log in first.") };
  if (!gameId || gameId.length > 100) return { no: fail(400, "Which night?") };
  const sb = createSupabaseServiceClient();
  const blocked = await gameActionBlock(sb, gameId);
  if (blocked) return { no: fail(blocked.status, blocked.error) };
  return { gameId, sb, userId: data.user.id, isHost: await isAdminDb(mine, data.user.email) };
}

export async function GET(_req: NextRequest, { params }: Context) {
  const who = await come(params);
  if (who.no) return who.no;
  const { data, error } = await who.sb
    .from("game_photos")
    .select("id, storage_path, uploaded_by, width, height")
    .eq("game_id", who.gameId)
    .order("uploaded_at", { ascending: true })
    .limit(MOST_PHOTOS * 2);
  if (error) {
    if (error.code === "42703" || error.code === "PGRST205" || error.code === "42P01") return NextResponse.json({ ok: false, missing: true });
    console.error("[night-photos] list failed", error);
    return fail(503, "Couldn't get the photos. Try again.");
  }
  const rows = (data ?? []) as Row[];
  if (rows.length === 0) return NextResponse.json({ ok: true, photos: [] });
  const paths = rows.flatMap((r) => [r.storage_path, smallPath(r.storage_path)]);
  const { data: links, error: signing } = await who.sb.storage.from(PHOTO_BUCKET).createSignedUrls(paths, LINK_SECONDS);
  if (signing) {
    console.error("[night-photos] links failed", signing);
    return fail(503, "Couldn't get the photos. Try again.");
  }
  const link = new Map(links.map((l) => [l.path, l.signedUrl]));
  const photos = rows.flatMap((r): NightPhoto[] => {
    const url = link.get(r.storage_path);
    if (!url) return [];
    return [{ id: r.id, url, small: link.get(smallPath(r.storage_path)) || url, width: r.width ?? 4, height: r.height ?? 3, mine: who.isHost || r.uploaded_by === who.userId }];
  });
  return NextResponse.json({ ok: true, photos }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: NextRequest, { params }: Context) {
  const who = await come(params);
  if (who.no) return who.no;
  const { gameId, sb } = who;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES * 2 + 10_000) return fail(413, "That picture's too big.");
  const form = await req.formData().catch(() => null);
  const files = [form?.get("full"), form?.get("small")];
  const [width, height] = [Number(form?.get("width")), Number(form?.get("height"))];
  if (!files.every((f): f is File => f instanceof File && f.size > 0)) return fail(400, "That picture didn't come through. Try again.");
  if (files.some((f) => f.size > MAX_BYTES)) return fail(413, "That picture's too big.");
  if (![width, height].every((n) => Number.isInteger(n) && n > 0 && n <= 10_000)) return fail(400, "That picture didn't come through. Try again.");
  const [full, small] = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  const type = pictureType(full);
  if (!type || pictureType(small) !== type) return fail(415, "That isn't a photo we can use.");

  const saved = getHistoricalGame(gameId) ? true : await isGameSaved(sb, gameId);
  if (saved === null) return fail(503, "Couldn't check that night. Try again.");
  if (!saved) return fail(404, "That night isn't saved.");
  const { count, error: counting } = await sb.from("game_photos").select("id", { count: "exact", head: true }).eq("game_id", gameId);
  if (counting) return fail(503, "Couldn't save that photo. Try again.");
  if ((count ?? 0) >= MOST_PHOTOS) return fail(409, `That's the most a night can have: ${MOST_PHOTOS} photos.`);

  // A made-up folder and name: nothing about the night or the person is in the address.
  const path = `${randomUUID()}.${type === "image/jpeg" ? "jpg" : "webp"}`;
  const bucket = sb.storage.from(PHOTO_BUCKET);
  const paths = [path, smallPath(path)];
  const put = await Promise.all([full, small].map((bytes, i) => bucket.upload(paths[i], bytes, { contentType: type })));
  let problem: { message: string } | null = put.find((p) => p.error)?.error ?? null;
  if (!problem) ({ error: problem } = await sb.from("game_photos").insert({ game_id: gameId, storage_path: path, uploaded_by: who.userId, width, height }));
  if (problem) {
    console.error("[night-photos] save failed", problem);
    await bucket.remove(paths);
    return fail(500, "That photo didn't save. Try again.");
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: Context) {
  const who = await come(params);
  if (who.no) return who.no;
  const id = Number(req.nextUrl.searchParams.get("photo"));
  if (!Number.isInteger(id) || id <= 0) return fail(400, "Which photo?");
  const { data, error } = await who.sb.from("game_photos").select("id, storage_path, uploaded_by").eq("id", id).eq("game_id", who.gameId).maybeSingle();
  if (error) return fail(503, "Couldn't remove that photo. Try again.");
  if (!data) return NextResponse.json({ ok: true });
  const photo = data as Row;
  if (!who.isHost && photo.uploaded_by !== who.userId) return fail(403, "Only whoever added it, or a host, can remove it.");
  // The files first. If that fails the photo's still listed, so it can be tried again.
  const { error: removing } = await who.sb.storage.from(PHOTO_BUCKET).remove([photo.storage_path, smallPath(photo.storage_path)]);
  if (removing) return fail(500, "Couldn't remove that photo. Try again.");
  const { error: forgetting } = await who.sb.from("game_photos").delete().eq("id", id);
  if (forgetting) return fail(500, "Couldn't remove that photo. Try again.");
  return NextResponse.json({ ok: true });
}
