import type { Metadata } from "next";
import InstallGuide from "./InstallGuide";

// Shareable how-to for putting Poker Tracker on a phone's home screen and
// switching on game-weekend reminders. The owner sends this link to friends;
// the floating <InstallPrompt> card also links here ("Full instructions").

export const metadata: Metadata = {
  title: "Install",
  description:
    "Add Poker Tracker to your iPhone or Android home screen and turn on game-weekend reminders.",
};

export default function InstallPage() {
  return <InstallGuide />;
}
