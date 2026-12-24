# Sends picture ideas to ComfyUI on this computer and saves what comes back. Nothing leaves the machine.
# python make.py <look> <size> <seeds e.g. 1,2> [names e.g. safe,lamp]
import json, os, sys, time, urllib.request, urllib.parse, urllib.error

HOST = "http://127.0.0.1:8188"
HERE = os.path.dirname(os.path.abspath(__file__))
UNET, CLIP, VAE = "ming_image_0.2_design_int8_convrot.safetensors", "ming_image_0.2_ling_mini_2.0_w4a8.safetensors", "ming_image_vae_bf16.safetensors"

LOOKS = {
    # The one Toby's app uses. The neon edge is added afterwards by finish.py, so it's the same on every picture.
    "neon": "RGBA, 4-channel, transparent background. A stylised premium 3D render of {what}. It looks like a hero item from a high-end mobile "
            "game: smooth glossy materials, clean simple shapes with rounded edges, rich saturated colours, deep shadows, soft key light from the "
            "top left with crisp white highlights, sharp focus. Seen from slightly above at a three-quarter angle. The whole object is visible, "
            "centred, large in the frame with a small even margin. A single isolated object group, no backdrop, no base plate, no rounded square "
            "behind it, no floor, no border, no caption.",
    # The same, but face-on, for things that must look level.
    "neon-front": "RGBA, 4-channel, transparent background. A stylised premium 3D render of {what}. It looks like a hero item from a high-end mobile "
            "game: smooth glossy materials, clean simple shapes with rounded edges, rich saturated colours, deep shadows, soft key light from the "
            "top left with crisp white highlights, sharp focus. Seen straight on from directly in front at eye level, perfectly level and symmetrical, the left side a mirror image of the right side. The whole object is visible, "
            "centred, large in the frame with a small even margin. A single isolated object group, no backdrop, no base plate, no rounded square "
            "behind it, no floor, no border, no caption.",
    "glossy": "RGBA, 4-channel, transparent background. A premium 3D render of {what}. Rich physically based materials, "
              "soft studio light from the top left, clean white highlights, deep saturated colours, fine surface "
              "detail, sharp focus. Seen from slightly above at a three-quarter angle. The whole object is visible, centred, large in the "
              "frame with a small even margin. A single isolated object group, no backdrop, no base plate, no rounded square behind it, no floor, no border, no caption.",
    "photo": "RGBA, 4-channel, transparent background. A photorealistic studio product photograph of {what}. Real materials with "
             "natural wear, shallow highlights, moody casino lighting from the top left high dynamic range, "
             "85mm lens, razor sharp. The whole object is visible, centred, large in the frame with a small even margin. A single isolated "
             "object group cut out cleanly, no backdrop, no base plate, no rounded square behind it, no floor, no border, no caption.",
}

# name: (colour of the tile it sits on, what it shows)
IDEAS = {
    "table": ("violet", 'an empty oval poker table seen from the front and slightly above, smooth deep purple felt with a thin gold line round it, a padded dark leather rail and dark polished wood, a small neat pile of purple and white poker chips and a deck of cards in the middle, no chairs and no people'),
    "seatfront": ("violet", 'one empty high-backed casino chair facing straight towards us, purple velvet with deep buttons and a thin gold frame, seen from slightly above'),
    "seatback": ("violet", 'one empty high-backed casino chair seen from directly behind, facing away from us, the plain back of the chair in purple velvet with a thin gold frame, seen from slightly above'),
    "chip": ("blue", 'one single royal blue poker chip with white edge stripes lying completely flat, seen from the front and slightly above so that we see its top as a wide flat oval and its striped edge, a small white spade in the middle of the top'),
    "chipface": ("blue", 'one single royal blue poker chip with white edge stripes standing upright and facing us exactly head-on as a perfect circle, a bold white spade in its middle'),
    "card": ("blue", 'one thick glossy midnight blue loyalty card with rounded corners standing upright and facing us almost head-on, wider than it is tall, a row of small white card suits along its top edge, and below them exactly ten empty round pale rings in two neat rows of five, no writing'),
    "safe": ("teal", 'an open heavy steel safe with a bright teal enamel finish, a square door with rounded corners, the same shape as the opening, swung open to the left with a polished five-spoke wheel handle, packed inside with neat stacks of teal and white poker chips, a few gold chips and banded bundles of invented green banknotes with a large plain £ sign, bright warm light glowing from inside'),
    "lamp": ("blue", 'a bright blue enamel pendant lamp on a thin cord hanging low over the middle of an oval poker table, the green felt brightly lit in a warm pool of light, polished walnut rail, five playing cards in a row and short stacks of blue and white poker chips on the felt, clear air between the lamp and the table with no haze, no light beam and no smoke'),
    "shades": ("violet", 'a poker player shown from the chest up: a weathered middle-aged man with a short grey beard and a completely blank poker face, wearing a purple baseball cap with a white spade on the front, black sunglasses and a purple hoodie. He holds a small fan of four playing cards up in front of his chest with the cards turned towards himself, so all we can see is the backs of the cards: plain purple with a simple white diamond pattern and a white border. No letters, no numbers and no suits on the cards'),
    "summit": ("orange", "a mountain made of stacked poker chips in orange, white and black, tall uneven towers rising to one peak, with a small "
               "red flag planted on top"),
    "moth": ("white", "one sad empty caramel brown leather wallet, wide open and gaping towards us like an open mouth so we can see right inside it, and there is nothing inside but plain dark brown leather, chunky cream stitching round the edge, and one pale grey moth flying up out of it. No money, no cards, no paper, nothing white inside the wallet"),
    "pizza": ("white", 'an open cardboard takeaway pizza box seen from the front, with only one big slice of pepperoni pizza left in the middle of it, melted cheese and a few crumbs'),
    "hourglass": ("blue", 'a tall hourglass with a polished blue metal top and bottom and slim blue posts, clear glass bulbs filled with tiny blue, white and gold poker chips instead of sand, the chips pouring through the narrow neck and piling up below'),
    "sleeve": ("green", "a cheating poker player's hand and forearm, reaching in from the right with the palm down, wearing a black suit sleeve, a white shirt cuff and an emerald cufflink, with a whole ace of spades playing card tucked into the opening of the sleeve on top of the wrist, most of the card sticking out over the back of the hand so its big black spade is easy to see"),
    "house": ("cyan", 'a small house built entirely out of playing cards, with a pitched roof of cards and a little wooden door, standing on a round patch of green poker felt, with a big red and white sign on a post in front of it that says "SOLD"'),
    "gremlin": ("orange", 'a cheeky green gremlin character with huge pointed ears, big glossy yellow eyes and a wide toothy grin, smooth skin, sitting down with its whole body and both feet visible, greedily clutching one big slice of pepperoni pizza with stretchy melted cheese'),
    # The rest of the set, made once Toby has picked a look.
    "heap": ("teal", "one big messy heap of poker chips in teal, white and gold, piled on a round patch of green poker felt with a stitched edge"),
    "aces": ("green", "a neat fan of four large glossy playing cards, in this order: king of hearts, king of spades, ace of hearts, ace of spades, with crisp accurate corner letters and suits"),
    "notes": ("teal", "a thick fold of invented teal banknotes with a large plain £ sign on them, held in a polished silver money clip engraved with a small spade"),
    "meter": ("teal", "a chunky vintage taxi fare meter, a rounded polished chrome and teal box with a little red flag lever on its side, a big glowing screen that says \"£99\", and a pile of teal and white poker chips and gold coins heaped up in front of it"),
    "bomb": ("orange", "a round glossy black cartoon bomb with a short brass cap and a curly fuse with a bright orange spark at its tip, a white spade painted on its front, sitting on a heap of orange, black and white poker chips"),
    "league": ("violet", "a wide round polished silver championship plate trophy standing upright on a small dark wooden stand, a big engraved spade in its middle and a thin purple enamel ring round the rim, long purple and white ribbons tied to its two small handles, a few purple and white poker chips in front"),
    "printer": ("gold", "a polished gold and brass money printing machine with a hand crank and a small green glowing display that says \"£££\", invented green banknotes with a large plain £ sign shooting out of the front and fluttering in the air"),
    "pit": ("red", 'a round torn scrap of green poker felt with ragged frayed edges, a deep dark hole ripped through the middle of it, an arm in a dark suit sleeve reaching straight up out of the hole and waving a white flag of surrender, red and white poker chips tumbling into the hole'),
    "chair": ("blue", "a big comfy worn blue velvet armchair seen from the front, with a messy pile of unopened white envelopes with red stamps on its seat, a steaming mug standing safely in the middle of the wide flat left armrest, and a pair of red tartan slippers on the ground right in front of the seat"),
    "jolt": ("purple", 'a big glossy red love heart with a glowing white heartbeat line running right across it like a heart monitor, and two purple defibrillator paddles with curly cables pressed against its two sides, small bright electric sparks where they touch'),
    "flag": ("gold", "a black and white chequered racing flag rippling on a gold pole"),
    "belt": ("gold", "a champion's boxing belt with one huge ornate gold plate in the middle, a large spade in green enamel at its centre, black leather strap and smaller gold side plates"),
    "slots": ("gold", "a classic red and chrome slot machine showing \"7 7 7\", a sign on top that says \"JACKPOT\", a pull lever with a red ball, and gold poker chips pouring out of the tray"),
    "hedge": ("green", "a neatly clipped topiary hedge in the exact shape of a £ pound sign growing out of a terracotta pot, with red-handled garden shears leaning on it and a few loose leaves"),
    "loaf": ("orange", "a golden crusty loaf of bread with two slices cut, on a wooden board, with a red first prize rosette pinned to it that says \"1\""),
    "heater": ("orange", "a glowing electric bar heater with a chrome grille and bright orange hot bars, and a stack of red and white poker chips on fire on top of it"),
    "patch": ("purple", "a purple tartan fabric patch with a white spade on it, half sewn on to a square of blue denim with chunky cream stitches, the needle and thread still attached"),
    "lazarus": ("white", 'a hand in a torn dark suit sleeve bursting up out of a mound of crumbly brown earth in front of a rounded grey gravestone that says "R.I.P.", triumphantly holding up a fat brown leather wallet stuffed with invented pale green banknotes, each printed only with one large plain £ sign, no portraits and no other writing on the notes'),
    "iced": ("blue", "a glossy red love heart frozen inside a clear block of ice, with frost, bubbles, cracks and small icicles"),
    "ladder": ("cool white", "a wooden step ladder with a pot of white paint tipping over on top and dripping, and a sleek black cat with bright green eyes walking underneath it"),
}
# The badges and yearly awards.
IDEAS.update({k: tuple(v) for k, v in json.load(open(os.path.join(HERE, "ideas2.json"), encoding="utf-8")).items()})


def call(path, data=None, timeout=30):
    req = urllib.request.Request(HOST + path, data=json.dumps(data).encode() if data is not None else None, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def graph(text, seed, size, name):
    n = lambda kind, **inputs: {"class_type": kind, "inputs": inputs}
    return {
        "1": n("UNETLoader", unet_name=UNET, weight_dtype="default"),
        "2": n("ModelSamplingFlux", model=["1", 0], max_shift=1.15, base_shift=0.5, width=size, height=size),
        "3": n("CLIPLoader", clip_name=CLIP, type="qwen_image", device="default"),
        "4": n("CLIPTextEncode", clip=["3", 0], text=text),
        "5": n("BasicScheduler", model=["2", 0], scheduler="simple", steps=12, denoise=1.0),
        "6": n("BasicGuider", model=["2", 0], conditioning=["4", 0]),
        "7": n("KSamplerSelect", sampler_name="euler"),
        "8": n("RandomNoise", noise_seed=seed),
        "9": n("EmptyLatentImage", width=size, height=size, batch_size=1),
        "10": n("SamplerCustomAdvanced", noise=["8", 0], guider=["6", 0], sampler=["7", 0], sigmas=["5", 0], latent_image=["9", 0]),
        "11": n("VAELoader", vae_name=VAE),
        "12": n("VAEDecode", samples=["10", 0], vae=["11", 0]),
        "13": n("SaveImage", images=["12", 0], filename_prefix=name),
    }


def main():
    look, size, seeds = sys.argv[1], int(sys.argv[2]), [int(s) for s in sys.argv[3].split(",")]
    names = sys.argv[4].split(",") if len(sys.argv) > 4 else list(IDEAS)[:10]
    out = os.path.join(HERE, "out", look); os.makedirs(out, exist_ok=True); jobs = []
    for name in names:
        glow, what = IDEAS[name]
        for seed in seeds:
            text = LOOKS[look].format(what=what, glow=glow)
            try:
                jobs.append((name, seed, json.loads(call("/prompt", {"prompt": graph(text, seed, size, f"tiles/{look}-{name}-{seed}")}))["prompt_id"]))
            except urllib.error.HTTPError as e:
                print("REFUSED", name, e.read().decode()[:600]); return
    for name, seed, job in jobs:
        start = time.time()
        while True:
            done = json.loads(call("/history/" + job)).get(job)
            if done: break
            time.sleep(0.5)
        if done["status"]["status_str"] != "success":
            print("FAILED", name, seed, json.dumps(done["status"]["messages"][-1])[:500]); continue
        for picture in done["outputs"]["13"]["images"]:
            path = os.path.join(out, f"{name}-{seed}.png")
            with open(path, "wb") as f: f.write(call("/view?" + urllib.parse.urlencode({"filename": picture["filename"], "subfolder": picture["subfolder"], "type": picture["type"]}), timeout=60))
            print(f"{name}-{seed}.png after {time.time() - start:.0f}s", flush=True)


main()
