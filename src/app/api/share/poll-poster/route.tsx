import { groupPicture } from "@/lib/groups/pictures";
import { votePicture } from "@/lib/vote-picture";

// The "Who's in?" picture the host sends to the group: GET /api/share/poll-poster?v=<cache-buster>.
// 1080x1350, the tallest WhatsApp shows whole. Dates and how many can make it,
// never who. `v` only gives each share a fresh address.
export const dynamic = "force-dynamic";

export const GET = groupPicture((_sb, _req, _ctx, groupId) => votePicture("tall", groupId));
