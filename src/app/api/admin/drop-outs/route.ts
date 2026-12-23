// Hosts only: who's pulled out of a locked-in night, and who's been asked instead (5.13). Behind the
// amber box on that night's sheet on Polls.

import { NextRequest, NextResponse } from "next/server";
import { isAdminDb } from "@/lib/auth";
import { loadDropOuts } from "@/lib/drop-outs";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const reply = (status: number, body: object) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(req: NextRequest) {
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  if (!data.user) return reply(401, { ok: false, error: "Log in first." });
  const sb = createSupabaseServiceClient();
  if (!(await isAdminDb(sb, data.user.email))) return reply(403, { ok: false, error: "Only the host can see this." });

  const date = req.nextUrl.searchParams.get("date") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return reply(400, { ok: false, error: "Which night?" });
  try {
    return reply(200, { ok: true, dropOuts: await loadDropOuts(sb, date) });
  } catch (err) {
    console.error("[admin/drop-outs] couldn't read the night", err);
    return reply(500, { ok: false, error: "That didn't work. Try again in a minute." });
  }
}
