import { test } from "node:test";
import assert from "node:assert/strict";
import { computeBands, darken } from "../src/density.ts";

const opts = { bandHeight: 4, density: true, fullAt: 5, lightest: 40 };

test("empty input or no track gives no bands", () => {
	assert.deepEqual(computeBands([], 100, opts), []);
	assert.deepEqual(computeBands([0.5], 0, opts), []);
});

test("fraction 1.0 clamps into the last band", () => {
	const bands = computeBands([1], 100, opts);
	assert.equal(bands.length, 1);
	assert.equal(bands[0]!.y, 96);
	assert.equal(bands[0]!.height, 4);
	const out = computeBands([-1, 2], 100, opts);
	assert.deepEqual(out.map((b) => b.y), [0, 96]);
});

test("hits in the same band are counted together", () => {
	const bands = computeBands([0.01, 0.02, 0.03], 100, opts);
	assert.equal(bands.length, 1);
	assert.equal(bands[0]!.count, 3);
});

test("density alpha", () => {
	const one = computeBands([0.5], 100, opts)[0]!;
	assert.ok(Math.abs(one.alpha - (0.4 + 0.6 * Math.sqrt(1 / 5))) < 1e-9);
	const lightestOnly = computeBands([0.5], 100, { ...opts, fullAt: 1 })[0]!;
	assert.equal(lightestOnly.alpha, 1);
	const full = computeBands(Array(5).fill(0.5), 100, opts)[0]!;
	assert.equal(full.alpha, 1);
	const more = computeBands(Array(20).fill(0.5), 100, opts)[0]!;
	assert.equal(more.alpha, 1);
	// A single hit at lightest=40 with fullAt large is close to, and not below, lightest.
	const faint = computeBands([0.5], 100, { ...opts, fullAt: 1e9 })[0]!;
	assert.ok(faint.alpha >= 0.4 && faint.alpha < 0.41);
});

test("density off gives alpha 1", () => {
	assert.equal(computeBands([0.5], 100, { ...opts, density: false })[0]!.alpha, 1);
});

test("minimum height is 2px", () => {
	const bands = computeBands([0.5, 1], 100, { ...opts, bandHeight: 1 });
	for (const b of bands) assert.ok(b.height >= 2);
	const tiny = computeBands([1], 3, { ...opts, bandHeight: 4 });
	assert.ok(tiny[0]!.height >= 2);
});

test("bands are sorted by position", () => {
	const bands = computeBands([0.9, 0.1, 0.5], 100, opts);
	assert.deepEqual(bands.map((b) => b.y), [...bands.map((b) => b.y)].sort((a, b) => a - b));
});

test("darken", () => {
	assert.equal(darken("#ffffff", 0), "#ffffff");
	assert.equal(darken("#ffffff", 1), "#000000");
	assert.equal(darken("#ff8000", 0.5), "#804000");
	assert.equal(darken("not a colour", 0), "#fff176");
	assert.equal(darken("#fff176", 5), "#000000");
});

import { mix } from "../src/density.ts";
test("mix blends two colours and clamps t", () => {
	assert.equal(mix("#000000", "#ffffff", 0), "#000000");
	assert.equal(mix("#000000", "#ffffff", 1), "#ffffff");
	assert.equal(mix("#000000", "#ffffff", 0.5), "#808080");
	assert.equal(mix("#102030", "#ffffff", 7), "#ffffff");
});
test("band strength is 0 without density and sqrt(count/fullAt) with it", () => {
	const on = computeBands([0.5, 0.5, 0.5, 0.5], 100, { bandHeight: 4, density: true, fullAt: 16, lightest: 35 });
	assert.equal(on[0]!.strength, 0.5);
	const off = computeBands([0.5], 100, { bandHeight: 4, density: false, fullAt: 16, lightest: 35 });
	assert.equal(off[0]!.strength, 0);
});

import { computeMixedBands } from "../src/density.ts";
test("mixed bands share one grid and count each set", () => {
	const b = computeMixedBands([[0.1, 0.1, 0.9], [0.1]], 100, { bandHeight: 4, density: true, fullAt: 3, lightest: 35 });
	assert.equal(b.length, 2);
	assert.deepEqual(b[0]!.counts, [2, 1]);
	assert.equal(b[0]!.strength, 1); // 3 hits in total = fullAt
	assert.deepEqual(b[1]!.counts, [1, 0]);
	assert.deepEqual(computeMixedBands([[], []], 100, { bandHeight: 4, density: true, fullAt: 3, lightest: 35 }), []);
});

import { thumbAlignedFraction } from "../src/density.ts";
test("thumb-aligned marks sit inside the thumb when their point is on screen", () => {
	const view = 700, total = 20000, minThumb = 40;
	// top and bottom of the content map to the ends of the track
	assert.equal(thumbAlignedFraction(0, view, total, minThumb), 0);
	assert.equal(thumbAlignedFraction(total, view, total, minThumb), 1);
	// a point 143 px below the top of the viewport, when scrolled to the very end
	const scroll = total - view, y = scroll + 143;
	const thumbTop = view - minThumb; // thumb is at the bottom
	const px = thumbAlignedFraction(y, view, total, minThumb) * view;
	assert.ok(px >= thumbTop && px <= view, `mark at ${px} should be inside the thumb ${thumbTop}-${view}`);
	// monotonic
	let last = -1;
	for (let y2 = 0; y2 <= total; y2 += 250) { const f = thumbAlignedFraction(y2, view, total, minThumb); assert.ok(f >= last); last = f; }
	// short content that does not scroll: plain proportion
	assert.equal(thumbAlignedFraction(50, 700, 600, minThumb), 50 / 600);
});
