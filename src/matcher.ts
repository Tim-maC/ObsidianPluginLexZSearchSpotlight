/** Pure text matching. No Obsidian or CodeMirror imports, so it can be unit-tested with plain Node. */

export interface MatchOptions {
	matchCase: boolean;
	ignoreAccents: boolean;
}

export interface Hit {
	from: number;
	to: number;
}

const ACCENTED = /[\u00C0-\u024F\u1E00-\u1EFF]/g;

function foldChar(ch: string, opts: MatchOptions): string {
	let c = opts.matchCase ? ch : ch.toLowerCase();
	if (c.length !== ch.length) c = ch; // e.g. "İ" lower-cases to two code units: keep positions stable
	if (opts.ignoreAccents) {
		const base = c.normalize("NFD").replace(/\p{M}/gu, "");
		if (base.length === c.length) c = base;
	}
	return c;
}

/**
 * Fold text for comparison WITHOUT changing its length, so an index in the folded
 * string is the same index in the original text.
 */
export function fold(text: string, opts: MatchOptions): string {
	// "İ" (U+0130) is the only character whose lower case is longer ("i̇"): map it to "i" first so the fast path holds.
	let out = opts.matchCase ? text : text.replace(/\u0130/g, "i").toLowerCase();
	if (out.length !== text.length) {
		// Rare: some character changes length when lower-cased. Fold char by char.
		let s = "";
		for (const ch of text) s += foldChar(ch, opts);
		return s;
	}
	if (opts.ignoreAccents) {
		out = out.replace(ACCENTED, (ch) => {
			const base = ch.normalize("NFD").replace(/\p{M}/gu, "");
			return base.length === ch.length ? base : ch;
		});
	}
	return out;
}

/** All non-overlapping hits of each term in text, sorted by position, at most `max`. Substrings count. */
export function findHits(text: string, terms: readonly string[], opts: MatchOptions, max = 20000): Hit[] {
	return findHitsInFolded(fold(text, opts), terms, opts, max);
}

/** Same as findHits, for a text already passed through fold() with the same options (lets callers cache it). */
export function findHitsInFolded(hay: string, terms: readonly string[], opts: MatchOptions, max = 20000): Hit[] {
	const wanted = terms.filter((t) => t.length > 0);
	if (wanted.length === 0 || hay.length === 0) return [];
	const hits: Hit[] = [];
	for (const term of wanted) {
		const needle = fold(term, opts);
		let i = hay.indexOf(needle);
		while (i !== -1 && hits.length < max) {
			hits.push({ from: i, to: i + needle.length });
			i = hay.indexOf(needle, i + needle.length);
		}
	}
	if (wanted.length > 1) {
		hits.sort((a, b) => a.from - b.from || b.to - a.to);
		// Drop hits fully inside an earlier one (e.g. "war" inside "warfare" when both are terms).
		const merged: Hit[] = [];
		for (const h of hits) {
			const last = merged[merged.length - 1];
			if (last && h.to <= last.to) continue;
			merged.push(h);
		}
		return merged.slice(0, max);
	}
	return hits;
}

/** Index of the first hit with from >= pos (hits sorted by from). */
export function lowerBound(hits: readonly Hit[], pos: number): number {
	let lo = 0;
	let hi = hits.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (hits[mid]!.from < pos) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

/**
 * Turn a raw vault-search query into plain terms to highlight.
 * Drops operators (path:, tag:, file:, line:(...) etc.), negated terms, OR, and regexes; keeps quoted phrases.
 */
export function vaultQueryTerms(query: string): string[] {
	const terms: string[] = [];
	const re = /(-?)(?:(\w[\w-]*):)?(?:"([^"]*)"|\/((?:\\.|[^/])*)\/|\(([^)]*)\)|(\S+))/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(query)) !== null) {
		const [, neg, op, quoted, regex, group, word] = m;
		if (neg || regex !== undefined) continue;
		if (op) {
			// Operators that search inside the note text: keep their content.
			const textOps = ["line", "block", "section", "content"];
			if (!textOps.includes(op.toLowerCase())) continue;
		}
		const inner = quoted ?? group ?? word ?? "";
		if (group !== undefined) {
			terms.push(...vaultQueryTerms(inner));
			continue;
		}
		const t = inner.trim();
		if (!t || t === "OR" || t === "AND") continue;
		terms.push(t);
	}
	return Array.from(new Set(terms));
}
