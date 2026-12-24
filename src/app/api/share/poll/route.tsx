import { groupPicture } from "@/lib/groups/pictures";
import { votePicture } from "@/lib/vote-picture";

// The picture a link to the vote shows by itself: GET /api/share/poll?v=<cache-buster>.
// 1200x630, which is what WhatsApp and iMessage expect. Dates and how many can
// make it, never who. `v` only gives each shared link a fresh address.
export const dynamic = "force-dynamic";

export const GET = groupPicture((_sb, _req, _ctx, groupId) => votePicture("link", groupId));
