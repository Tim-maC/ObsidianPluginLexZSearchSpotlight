/**
 * The editor part (Live Preview and Source mode, CodeMirror 6):
 * - colours every hit of the find-bar term and of the selected text, on the lines on screen;
 * - draws hit marks over the editor's scrollbar for the whole note.
 */
import { App } from "obsidian";
import { EditorState, Range, StateEffect, Text } from "@codemirror/state";
import { Decoration, DecorationSet, EditorView, PluginValue, ViewPlugin, ViewUpdate } from "@codemirror/view";
import { SpotlightSettings, effectiveColors } from "./settings";
import { Hit, MatchOptions, findHitsInFolded, fold, lowerBound } from "./matcher";
import { findBarQuery } from "./query";
import { MarkLayer, MarkSet } from "./marks";
import { thumbAlignedFraction } from "./density";

/** Dispatched by the plugin to make every editor re-read terms and settings. */
export const refreshEffect = StateEffect.define<null>();

/** What the editor part needs from the plugin. */
export interface SpotlightHost {
	app: App;
	settings: SpotlightSettings;
	/** Plain terms from the vault search panel ([] when the option is off). */
	vaultTerms(): string[];
	/** Called when this editor's find terms change (the Outline follows the active editor). */
	onTermsChanged(view: EditorView, terms: string[]): void;
}

const findMark = Decoration.mark({ class: "lss-find-match" });
const selMark = Decoration.mark({ class: "lss-sel-match" });
/** The selected text itself, coloured like its occurrences (styles.css clears the native selection colour on it). */
const selSelfMark = Decoration.mark({ class: "lss-sel-match lss-sel-self" });
const MAX_SELECTION = 500;
/** Marks hold still while the user scrolls; they are re-measured this long after scrolling stops. */
const SCROLL_SETTLE_MS = 300;

function selectionTerm(state: EditorState, s: SpotlightSettings): string {
	const r = state.selection.main;
	if (r.empty || r.to - r.from > MAX_SELECTION || r.to - r.from < s.selMinLength) return "";
	const text = state.sliceDoc(r.from, r.to);
	if (text.trim().length === 0) return "";
	if (!s.selMultiLine && text.includes("\n")) return "";
	return text;
}

export class SpotlightEditor implements PluginValue {
	decorations: DecorationSet = Decoration.none;
	/** Current find terms (find bar, or vault search when that option is on). */
	findTerms: string[] = [];
	private findKey = "";
	private selKey = "";
	private findHits: Hit[] = [];
	private selHits: Hit[] = [];
	private selSelf: Hit | null = null;
	private hitsDoc: Text | null = null;
	/** Folded copies of the note, reused while only the term changes (folding a long note is the costly part). */
	private folded = new Map<string, { doc: Text; text: string }>();
	private marks: MarkLayer;
	private lastScroll = 0;
	private settleTimer = 0;
	private readonly onScroll = () => {
		this.lastScroll = Date.now();
	};

	constructor(
		private readonly view: EditorView,
		private readonly host: SpotlightHost,
	) {
		this.marks = new MarkLayer(view.dom, "lss-marks lss-marks-editor");
		view.scrollDOM.addEventListener("scroll", this.onScroll, { passive: true });
		this.recompute(true);
		this.decorations = this.buildDecorations();
		this.scheduleMarks();
	}

	update(u: ViewUpdate): void {
		const force = u.transactions.some((tr) => tr.effects.some((e) => e.is(refreshEffect)));
		const changed = this.recompute(force || u.docChanged);
		if (changed || force || u.viewportChanged || u.docChanged) this.decorations = this.buildDecorations();
		if (changed || force || u.docChanged) this.scheduleMarks();
		// Height estimates of off-screen text get corrected while scrolling: wait until scrolling settles.
		else if (u.geometryChanged || u.heightChanged) this.scheduleMarksWhenSettled();
	}

	destroy(): void {
		this.view.scrollDOM.removeEventListener("scroll", this.onScroll);
		window.clearTimeout(this.settleTimer);
		this.marks.destroy();
		this.folded.clear();
	}

	/** Re-read terms; recompute hits over the whole note when terms, options or text changed. */
	private recompute(force: boolean): boolean {
		const s = this.host.settings;
		const state = this.view.state;

		let terms: string[] = [];
		if (s.findEnabled) {
			const q = findBarQuery(this.view);
			terms = q ? [q] : s.vaultSearchSource ? this.host.vaultTerms() : [];
		}
		const findOpts: MatchOptions = { matchCase: s.findMatchCase, ignoreAccents: s.ignoreAccents };

		let sel = s.selectionEnabled ? selectionTerm(state, s) : "";
		// The selection is exactly a search term: no selection highlighting anywhere (text and scrollbar), if chosen.
		if (sel && s.selHideWhenSearched && terms.some((t) => fold(t, findOpts) === fold(sel, findOpts))) sel = "";
		const selOpts: MatchOptions = { matchCase: s.selMatchCase, ignoreAccents: s.ignoreAccents };

		const fKey = JSON.stringify([terms, findOpts]);
		const main = state.selection.main;
		const sKey = JSON.stringify([sel, selOpts, sel ? main.from : -1, s.selColorSelf]);
		const docChanged = state.doc !== this.hitsDoc;
		if (!force && !docChanged && fKey === this.findKey && sKey === this.selKey) return false;

		let text: string | null = null;
		const getText = () => (text ??= state.doc.toString());
		const hay = (opts: MatchOptions) => {
			const key = JSON.stringify(opts);
			const hit = this.folded.get(key);
			if (hit && hit.doc === state.doc) return hit.text;
			const f = fold(getText(), opts);
			this.folded.set(key, { doc: state.doc, text: f });
			return f;
		};
		const termsChanged = fKey !== this.findKey;

		if (force || docChanged || termsChanged) this.findHits = terms.length ? findHitsInFolded(hay(findOpts), terms, findOpts) : [];
		if (force || docChanged || sKey !== this.selKey) {
			this.selHits = sel ? findHitsInFolded(hay(selOpts), [sel], selOpts).filter((h) => h.from !== main.from) : [];
			// Only when the selection really has other occurrences, so a lone word keeps the normal selection look.
			this.selSelf = sel && s.selColorSelf && this.selHits.length > 0 ? { from: main.from, to: main.to } : null;
		}
		this.findKey = fKey;
		this.selKey = sKey;
		this.hitsDoc = state.doc;
		if (termsChanged) {
			this.findTerms = terms;
			this.host.onTermsChanged(this.view, terms);
		}
		return true;
	}

	/** Decorations for the hits inside the visible ranges only. */
	private buildDecorations(): DecorationSet {
		const ranges: Range<Decoration>[] = [];
		const add = (hits: Hit[], deco: Decoration) => {
			if (!hits.length) return;
			for (const { from, to } of this.view.visibleRanges) {
				let i = lowerBound(hits, from);
				if (i > 0 && hits[i - 1]!.to > from) i--;
				for (; i < hits.length && hits[i]!.from < to; i++) ranges.push(deco.range(hits[i]!.from, hits[i]!.to));
			}
		};
		add(this.findHits, findMark);
		add(this.selHits, selMark);
		if (this.selSelf) ranges.push(selSelfMark.range(this.selSelf.from, this.selSelf.to));
		return ranges.length ? Decoration.set(ranges, true) : Decoration.none;
	}

	private scheduleMarksWhenSettled(): void {
		if (this.settleTimer) return;
		const check = () => {
			const idle = Date.now() - this.lastScroll;
			if (idle < SCROLL_SETTLE_MS) {
				this.settleTimer = window.setTimeout(check, SCROLL_SETTLE_MS - idle);
				return;
			}
			this.settleTimer = 0;
			this.scheduleMarks();
		};
		this.settleTimer = window.setTimeout(check, SCROLL_SETTLE_MS);
	}

	private scheduleMarks(): void {
		this.view.requestMeasure({
			key: this,
			read: (view) => this.measureMarks(view),
			write: (m) => this.marks.draw(m, this.host.settings),
		});
	}

	/** Positions of hits as fractions of the scrollable height (read phase: layout reads only). */
	private measureMarks(view: EditorView) {
		const s = this.host.settings;
		const sets: MarkSet[] = [];
		const wantFind = s.findEnabled && s.marksEnabled && this.findHits.length > 0;
		const wantSel = s.selectionEnabled && s.selMarks && this.selHits.length > 0;
		const sd = view.scrollDOM;
		const barWidth = sd.offsetWidth - sd.clientWidth;
		if ((!wantFind && !wantSel) || barWidth <= 0 || sd.scrollHeight <= sd.clientHeight + 1) return null;

		const contentTop = view.documentTop - sd.getBoundingClientRect().top + sd.scrollTop;
		const total = sd.scrollHeight;
		const visible = sd.clientHeight;
		const doc = view.state.doc;
		const fractions = (hits: Hit[]) => {
			const out: number[] = [];
			for (const h of hits) {
				// A long paragraph is one line that wraps over many rows: place the hit within it by its offset.
				const block = view.lineBlockAt(h.from);
				const line = doc.lineAt(h.from);
				const within = line.length > 0 ? (h.from - line.from) / line.length : 0;
				const y = contentTop + block.top + block.height * within;
				out.push(thumbAlignedFraction(y, visible, total));
			}
			return out;
		};
		const colors = effectiveColors(s);
		if (wantFind) sets.push({ fractions: fractions(this.findHits), hex: colors.marks.hex, transparency: colors.marks.transparency });
		if (wantSel) sets.push({ fractions: fractions(this.selHits), hex: colors.selectionHex, transparency: 0 });
		return {
			sets,
			left: sd.offsetLeft + sd.clientLeft + sd.clientWidth,
			top: sd.offsetTop,
			width: barWidth,
			height: sd.clientHeight,
		};
	}
}

export function createEditorPlugin(host: SpotlightHost) {
	return ViewPlugin.define((view) => new SpotlightEditor(view, host), {
		decorations: (v) => v.decorations,
	});
}
