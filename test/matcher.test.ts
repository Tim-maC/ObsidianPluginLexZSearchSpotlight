import { test } from "node:test";
import assert from "node:assert/strict";
import { findHits, fold, lowerBound, vaultQueryTerms } from "../src/matcher.ts";

const CI = { matchCase: false, ignoreAccents: false };
const CS = { matchCase: true, ignoreAccents: false };
const AI = { matchCase: false, ignoreAccents: true };

test("substring hits inside words", () => {
	assert.deepEqual(findHits("123abcdef", ["abc"], CI), [{ from: 3, to: 6 }]);
	assert.deepEqual(findHits("abcdef", ["abc"], CI), [{ from: 0, to: 3 }]);
	assert.deepEqual(findHits("123abc", ["abc"], CI), [{ from: 3, to: 6 }]);
});

test("case-insensitive by default", () => {
	const hits = findHits("siege Siege SIEGE", ["siege"], CI);
	assert.equal(hits.length, 3);
	assert.equal(findHits("siege", ["SIEGE"], CI).length, 1);
});

test("matchCase is case-sensitive", () => {
	assert.deepEqual(findHits("siege Siege SIEGE", ["Siege"], CS), [{ from: 6, to: 11 }]);
	assert.equal(findHits("siege", ["SIEGE"], CS).length, 0);
});

test("ignoreAccents maps positions to original text", () => {
	const text = "un Café et un CAFÉ";
	const hits = findHits(text, ["cafe"], AI);
	assert.equal(hits.length, 2);
	assert.equal(text.slice(hits[0]!.from, hits[0]!.to), "Café");
	assert.equal(text.slice(hits[1]!.from, hits[1]!.to), "CAFÉ");
	assert.equal(findHits(text, ["cafe"], CI).length, 0);
});

test("fold keeps length (Turkish)", () => {
	const s = "İstanbul ışık ŞEHİR";
	for (const o of [CI, CS, AI, { matchCase: true, ignoreAccents: true }]) {
		assert.equal(fold(s, o).length, s.length);
	}
});

test("fold keeps length (emoji)", () => {
	const s = "siege 🏰 Café 😀 İ";
	for (const o of [CI, CS, AI]) assert.equal(fold(s, o).length, s.length);
});

test("findHits respects max", () => {
	assert.equal(findHits("aaaaaaaaaa", ["a"], CI, 3).length, 3);
	assert.equal(findHits("aa bb aa bb aa", ["aa", "bb"], CI, 2).length, 2);
});

test("empty terms or text give no hits", () => {
	assert.deepEqual(findHits("abc", [], CI), []);
	assert.deepEqual(findHits("abc", [""], CI), []);
	assert.deepEqual(findHits("", ["a"], CI), []);
});

test("multiple terms merge sorted and drop nested hits", () => {
	assert.deepEqual(findHits("warfare war", ["war", "warfare"], CI), [
		{ from: 0, to: 7 },
		{ from: 8, to: 11 },
	]);
	const hits = findHits("castle siege", ["siege", "castle"], CI);
	assert.deepEqual(hits, [
		{ from: 0, to: 6 },
		{ from: 7, to: 12 },
	]);
});

test("lowerBound", () => {
	const hits = [
		{ from: 2, to: 3 },
		{ from: 5, to: 6 },
		{ from: 9, to: 10 },
	];
	assert.equal(lowerBound(hits, 0), 0);
	assert.equal(lowerBound(hits, 2), 0);
	assert.equal(lowerBound(hits, 3), 1);
	assert.equal(lowerBound(hits, 9), 2);
	assert.equal(lowerBound(hits, 10), 3);
	assert.equal(lowerBound([], 4), 0);
});

test("vaultQueryTerms", () => {
	assert.deepEqual(vaultQueryTerms("siege castle"), ["siege", "castle"]);
	assert.deepEqual(vaultQueryTerms('"siege engine" path:Games tag:#tw -boring OR walls'), ["siege engine", "walls"]);
	assert.deepEqual(vaultQueryTerms("line:(siege tower)"), ["siege", "tower"]);
	assert.deepEqual(vaultQueryTerms("/regex/ word"), ["word"]);
});

import { findHitsInFolded } from "../src/matcher.ts";
test("Turkish capital İ stays on the fast path and keeps positions", () => {
	const text = "İSTANBUL kuşatması, İzmir ve istanbul";
	const opts = { matchCase: false, ignoreAccents: true };
	assert.equal(fold(text, opts).length, text.length);
	const hits = findHits(text, ["istanbul"], opts);
	assert.deepEqual(hits.map((h) => text.slice(h.from, h.to)), ["İSTANBUL", "istanbul"]);
	assert.deepEqual(findHitsInFolded(fold(text, opts), ["istanbul"], opts), hits);
});

import { normalizeHex } from "../src/settings.ts";
test("normalizeHex accepts pasted hex codes in common forms", () => {
	assert.equal(normalizeHex("#FDFF7A"), "#fdff7a");
	assert.equal(normalizeHex(" fdff7a "), "#fdff7a");
	assert.equal(normalizeHex("#abc"), "#aabbcc");
	assert.equal(normalizeHex("abc"), "#aabbcc");
	assert.equal(normalizeHex("#abcd"), null);
	assert.equal(normalizeHex("yellow"), null);
});

import { blendHex } from "../src/settings.ts";
test("blendHex takes the midpoint and darkens it", () => {
	assert.equal(blendHex("#ff0000", "#0000ff", 0), "#800080");
	assert.equal(blendHex("#ffffff", "#ffffff", 0.5), "#808080");
});
