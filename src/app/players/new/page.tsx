import { hostPage } from "@/lib/groups/page";
import { GROUP_ONE } from "@/lib/groups/service";
import View from "./View";

export const metadata = { title: "Add a player" };

// Hiding the button isn't enough: this address can be typed in.
export default async function Page() {
  await hostPage(GROUP_ONE, "/players/new");
  return <View />;
}
