// The cards on the How it works table, ace to king. Every line should match what the app really does: if a feature
// changes, change the words here too, and film its clip again (public/vault/how).

export type Lesson = {
  /** Also its address: /how-it-works#omaha-rules opens that one. Links around the app use these, so keep them. */
  id: string;
  title: string;
  who: "Start here" | "Everyone" | "Host" | "New to it";
  clip: string;
  steps: string[];
};

export const LESSONS: Lesson[] = [
  { id: "night", title: "A whole night", who: "Start here", clip: "night", steps: [
    "It starts with a vote. Everybody says which nights they can make.",
    "On the night, the host sits everyone down and deals them in.",
    "The clock runs in the middle of the table, and every rebuy is a tap.",
    "At the end, you and the host both count your chips. It only goes through when the two match.",
    "Then the vault shows who won.",
    "Everyone who lost pays the host, and the host pays the winners.",
  ] },
  { id: "vote", title: "Say you’re in", who: "Everyone", clip: "polls", steps: [
    "Each weekend has the days you play side by side.",
    "Tap your answer and the bolt slides across to it.",
    "Slide the dates along the top to see the next weekend.",
  ] },
  { id: "phone", title: "On your phone", who: "Everyone", clip: "seat", steps: [
    "This is the table from your own chair, with the clock and the blinds in the middle.",
    "Out of chips? Ask for a rebuy, and the host says yes or not now.",
    "The Hand helper is there too, for when you’re not sure what you’ve got.",
  ] },
  { id: "hand", title: "The hand helper", who: "Everyone", clip: "hand", steps: [
    "Put your cards in and it works out your chance of winning.",
    "Tap the next space when a card comes down.",
    "Set how many others are still in.",
    "Your cards can be hidden. Hold to look, or tap to show them.",
    "Only you see your cards, and nothing is saved.",
  ] },
  { id: "count", title: "Count your chips", who: "Everyone", clip: "count", steps: [
    "Put in how many you have of each colour. It adds them up for you.",
    "Send it to the host, who counts them too.",
    "If you both get the same, you’re cashed out. If not, count them again.",
  ] },
  { id: "settle", title: "Settle up", who: "Everyone", clip: "settle", steps: [
    "Green chips are what you won. Red chips are what you lost.",
    "You only ever pay the host, or get paid by them.",
    "Losers pay in first, then the host pays the winners.",
    "Rather pay each other? The host can work that out on the night’s page, and share it.",
  ] },
  { id: "brag", title: "Brag about it", who: "Everyone", clip: "brag", steps: [
    "Tap the arrows to go round the leaderboards, and drag the object to turn it.",
    "Every player has a card. Tilt it, or tap to turn it over.",
    "Rivals puts two of you head to head.",
    "Every trophy says the night you won it.",
  ] },
  { id: "setup", title: "Set up a game", who: "Host", clip: "setup", steps: [
    "Say who’s playing.",
    "Every setting is a box. Tap one and the choices come out.",
    "Pick a buy-in and it tells you which chips to hand out.",
    "Then tap Deal them in.",
  ] },
  { id: "table", title: "Run the table", who: "Host", clip: "table", steps: [
    "The clock and the blinds stay in the middle.",
    "Tap a player to give them a rebuy, or to bust them out.",
    "More has side pots, the shot clock, drawing seats and fixing a mistake.",
    "End the game when you’re done. Everybody counts up, then you see who won.",
  ] },
  { id: "omaha-rules", title: "Omaha", who: "New to it", clip: "omaha", steps: [
    "You get four cards. The table gets five, and everyone shares those.",
    "Three come down first. You can bet after each time.",
    "Your hand is exactly two of yours and three from the table. Never one, never three.",
    "Here’s the catch. One heart of your own is not enough, even with four on the table.",
  ] },
  { id: "ranks", title: "What beats what", who: "New to it", clip: "beats", steps: [
    "The higher up the list, the better.",
    "If two people have the same kind of hand, the bigger cards win.",
    "An exact tie splits the pot.",
  ] },
  { id: "tournament", title: "Tournaments", who: "Host", clip: "cup", steps: [
    "Start a new game as usual, then tap Tournament.",
    "Say how long you want to play for, and it works out how fast the blinds go up.",
    "Everybody pays once and starts with the same chips.",
    "When somebody’s out, say who knocked them out.",
    "The last one with chips wins.",
  ] },
  { id: "who-won", title: "Who won it?", who: "Host", clip: "keep", steps: [
    "Not sure who won a hand? Tap More, then Who wins?",
    "Put in the cards on the table, then the cards people have shown.",
    "It names the winner and says why.",
    "Save a good one as Hand of the Night, and it stays with the night.",
  ] },
  // Not on the table: it opens from Quick answers.
  { id: "holdem", title: "Hold’em", who: "New to it", clip: "holdem", steps: [
    "You get two cards. The table gets five, and everyone shares those.",
    "Three come down first. You can bet after each time.",
    "Your hand is the best five of all seven.",
    "One card of your own is enough. With four hearts on the table, one more makes a flush.",
    "If the best five are all on the table, everybody has them and the pot is shared.",
  ] },
];

/** The ones dealt onto the table: one suit, ace to king. */
export const DEALT = LESSONS.slice(0, 13);

/** The one after it, round and round. Hold’em isn’t on the table, so it goes to what beats what. */
export const after = (l: Lesson) => DEALT[l.id === "holdem" ? 10 : (DEALT.indexOf(l) + 1) % DEALT.length];
