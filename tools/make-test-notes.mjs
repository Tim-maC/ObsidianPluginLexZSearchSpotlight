// Usage: node tools/make-test-notes.mjs <targetFolder>
// Writes made-up Markdown test notes plus expected.json (search hit counts). Deterministic.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const target = process.argv[2];
if (!target) {
	console.error("Usage: node tools/make-test-notes.mjs <targetFolder>");
	process.exit(1);
}
mkdirSync(target, { recursive: true });

// Seeded PRNG (mulberry32)
let seed = 20261219;
function rand() {
	seed = (seed + 0x6d2b79f5) | 0;
	let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

// Filler vocabulary: must not contain "siege", "cafe" or "castle" (even as substrings).
const WORDS = (
	"river stone lantern harvest meadow winter copper bridge falcon orchard shadow market ember " +
	"voyage thistle granite horizon whisper anvil blossom compass drift echo forest glacier harbor " +
	"island juniper kettle lagoon marble nectar oasis pebble quartz ripple summit timber valley " +
	"willow yonder zephyr amber basalt cedar dune fable gable hollow ivory jade kindle linen mosaic " +
	"north opal prairie quill raven sable tundra umber velvet wander yarrow zenith the of and a to in " +
	"with over under across beyond near far slow bright quiet old new small wide narrow gentle"
).split(" ");

function sentence() {
	const n = 8 + Math.floor(rand() * 10);
	const w = [];
	for (let i = 0; i < n; i++) w.push(pick(WORDS));
	w[0] = w[0][0].toUpperCase() + w[0].slice(1);
	return w.join(" ") + ".";
}
function paragraph(sentences = 4 + Math.floor(rand() * 4)) {
	const s = [];
	for (let i = 0; i < sentences; i++) s.push(sentence());
	return s.join(" ");
}
const countWords = (s) => s.split(/\s+/).filter(Boolean).length;

// ---------- Long note ----------
const TARGET_WORDS = 60000;
const SIEGE_FORMS = ["siege", "Siege", "SIEGE", "sieges", "besieged", "siege", "Sieges"];
const sp = (i) => SIEGE_FORMS[i % SIEGE_FORMS.length];

const BLOCKS = []; // each entry is a string block
BLOCKS.push(
	"---\ntitle: Long test note\ntags:\n  - test\n  - spotlight\naliases: [Big note]\n---",
);
BLOCKS.push("# Long test note");
BLOCKS.push("This is made-up filler text for testing scrolling, highlighting and scrollbar marks.");

const HEADING_TITLES = [
	"Overview", "Background", "Siege tactics", "Supplies", "Maps and routes", "The Siege of Nowhere",
	"Weather", "Roads", "Notes on cafe culture", "Towns", "Rivers", "Siege engines", "Villages",
	"Harvest", "Winter camp", "Signals", "Messengers", "Granaries", "Bridges", "Walls",
	"Great Siege chronicle", "Orchards", "Markets", "Boats", "Tools", "Calendars", "Songs",
	"Law and order", "Archives", "Mountains", "Plains", "Forests", "Islands", "Ports",
	"Lighthouses", "Wells", "Mills", "Forges", "Stables", "Gardens", "Schools", "Festivals",
	"Siege diary", "Appendix",
];
const sectionCount = HEADING_TITLES.length;
const wordsPerSection = Math.floor(TARGET_WORDS / sectionCount);

// Special "siege" placements by section index (fractions of the document).
const idxAt = (f) => Math.min(sectionCount - 1, Math.floor(f * sectionCount));
const secTop = 1;
const sec30 = idxAt(0.3);
const sec85 = idxAt(0.85);

let siegeCounter = 0;
for (let i = 0; i < sectionCount; i++) {
	const level = i % 7 === 0 ? 1 : i % 3 === 0 ? 3 : 2;
	BLOCKS.push(`${"#".repeat(level === 1 ? 2 : level)} ${HEADING_TITLES[i]}`);

	let words = 0;
	const extras = [];
	if (i === 3) {
		extras.push(
			"| Item | Count | Notes |\n|------|-------|-------|\n| Barrels | 12 | Stored near the gate |\n| Ropes | 40 | Coiled |\n| Lanterns | 7 | One cracked |",
		);
		extras.push("> [!note] A callout\n> This callout holds a short made-up remark about nothing in particular.");
	}
	if (i === 5) extras.push("```js\nfunction count(items) {\n  return items.length;\n}\n```");
	if (i === 6) extras.push("![[missing.png]]\n\n![[another-missing-image.jpg|300]]");
	if (i === 10) extras.push("- first item\n- second item\n  - nested item\n- third item\n\n1. one\n2. two\n3. three");
	if (i === 14) extras.push("![alt text](missing-folder/picture.png)");
	if (i === 20) extras.push("- [ ] open task\n- [x] done task\n- [ ] another open task");

	if (i === 8) extras.push("We met at the cafe near the river. Another Café stood by the bridge, and a CAFÉ sign hung by the road. The cafe closed early.");
	if (i === 12) extras.push("Şehir means city. The sehir was quiet, and the ŞEHİR sign was bright. Café again, and cafe once more.");
	if (i === 30) extras.push("A last cafe, a last Café, and a Şehir at the end.");

	// siege placements
	if (i === secTop) {
		extras.push(`Near the start there is one ${sp(siegeCounter++)} mentioned only once.`);
	}
	if (i === sec30) {
		extras.push(
			`In this paragraph the ${sp(siegeCounter++)} begins, the ${sp(siegeCounter++)} continues, and the ${sp(siegeCounter++)} ends before the quiet returns.`,
		);
	}
	if (i === sec85) {
		const bits = [];
		for (let k = 0; k < 25; k++) bits.push(`The ${sp(siegeCounter++)} went on, day ${k + 1}.`);
		extras.push(bits.join(" "));
	}
	// words in headings containing "Siege" also count; computed from the text later.

	// castle appears a few times too
	if (i % 9 === 4) extras.push("The old castle stood on the hill, and another Castle appeared on the map.");

	for (const e of extras) {
		BLOCKS.push(e);
		words += countWords(e);
	}
	while (words < wordsPerSection) {
		const p = paragraph();
		BLOCKS.push(p);
		words += countWords(p);
	}
}
BLOCKS.push("The end.");
const longText = BLOCKS.join("\n\n") + "\n";

// ---------- Short note ----------
const shortText = [
	"# Short note",
	"",
	"A few lines that fit on one screen.",
	"The first siege was short.",
	"The second Siege was shorter, with a cafe nearby.",
	"",
].join("\n");

// ---------- Selection test ----------
const selLines = ["# Selection test", ""];
for (let i = 0; i < 30; i++) {
	selLines.push(`Line ${i + 1}: the castle number ${i + 1} stands beside ${paragraph(1)}`);
	if (i % 5 === 0) selLines.push("A cascade of cases, a cask, and a cassette: all contain cas.");
	if (i % 6 === 0) selLines.push("hold the gate at dawn\nthen light the beacon at dusk");
	selLines.push("");
}
const selText = selLines.join("\n") + "\n";

// ---------- Write ----------
const files = {
	"Long note - 60k words.md": longText,
	"Short note.md": shortText,
	"Selection test.md": selText,
};
for (const [name, text] of Object.entries(files)) writeFileSync(join(target, name), text, "utf8");

// ---------- Expected counts ----------
const stripAccents = (s) => s.normalize("NFD").replace(/\p{M}/gu, "");
function countSub(hay, needle) {
	let n = 0;
	let i = hay.indexOf(needle);
	while (i !== -1) {
		n++;
		i = hay.indexOf(needle, i + needle.length);
	}
	return n;
}
const expected = {};
for (const [name, text] of Object.entries(files)) {
	const lower = text.toLowerCase();
	expected[name] = {
		words: countWords(text),
		"siege (case-insensitive)": countSub(lower, "siege"),
		"Siege (case-insensitive)": countSub(lower, "siege"),
		"Siege (case-sensitive)": countSub(text, "Siege"),
		"cafe (accents ignored, case-insensitive)": countSub(stripAccents(lower), "cafe"),
		"castle (case-insensitive)": countSub(lower, "castle"),
	};
}
writeFileSync(join(target, "expected.json"), JSON.stringify(expected, null, 2) + "\n", "utf8");
console.log(JSON.stringify(expected, null, 2));
