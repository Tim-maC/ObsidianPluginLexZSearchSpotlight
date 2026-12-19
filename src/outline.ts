/**
 * The Outline part: colours the search term inside Outline headings (CSS Custom Highlight API, so
 * Obsidian's own DOM is never changed) and draws hit marks on the Outline panel's scrollbar.
 * Relies on the core Outline view's internals (see _work/obsidian-internals.md); fails soft.
 */
import { WorkspaceLeaf } from "obsidian";
import { SpotlightSettings, effectiveColors } from "./settings";
import { MatchOptions, findHits, fold } from "./matcher";
import { MarkLayer } from "./marks";
import { thumbAlignedFraction } from "./density";

const HIGHLIGHT_NAME = "lss-outline";

interface OutlineNode {
	el?: HTMLElement;
	collapsed?: boolean;
	headingText?: string;
	heading?: { heading?: string };
	vChildren?: { children?: OutlineNode[] };
}

interface OutlineViewish {
	containerEl: HTMLElement;
	contentEl?: HTMLElement;
	tree?: { root?: OutlineNode };
}

interface Attached {
	observer: MutationObserver;
	resize: ResizeObserver;
	marks: MarkLayer;
	view: OutlineViewish;
}

export class OutlineSpotlight {
	private attached = new Map<WorkspaceLeaf, Attached>();
	private terms: string[] = [];
	private frame = 0;

	constructor(
		private readonly getLeaves: () => WorkspaceLeaf[],
		private readonly getSettings: () => SpotlightSettings,
	) {}

	setTerms(terms: string[]): void {
		if (terms.length === this.terms.length && terms.every((t, i) => t === this.terms[i])) return;
		this.terms = terms;
		this.schedule();
	}

	/** Start watching new Outline panels; forget closed ones. */
	attach(): void {
		const leaves = this.getLeaves();
		for (const [leaf, a] of this.attached) {
			if (!leaves.includes(leaf)) this.detach(leaf, a);
		}
		for (const leaf of leaves) {
			if (this.attached.has(leaf)) continue;
			const view = leaf.view as unknown as OutlineViewish;
			const content = view.contentEl;
			if (!content) continue;
			const observer = new MutationObserver(() => this.schedule());
			observer.observe(content, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class"] });
			const resize = new ResizeObserver(() => this.schedule());
			resize.observe(content);
			view.containerEl.addClass("lss-marks-host");
			this.attached.set(leaf, { observer, resize, marks: new MarkLayer(view.containerEl, "lss-marks lss-marks-outline"), view });
		}
		this.schedule();
	}

	schedule(): void {
		if (this.frame) return;
		this.frame = window.requestAnimationFrame(() => {
			this.frame = 0;
			this.apply();
		});
	}

	destroy(): void {
		if (this.frame) window.cancelAnimationFrame(this.frame);
		this.frame = 0;
		for (const [leaf, a] of this.attached) this.detach(leaf, a);
		CSS.highlights?.delete(HIGHLIGHT_NAME);
	}

	private detach(leaf: WorkspaceLeaf, a: Attached): void {
		a.observer.disconnect();
		a.resize.disconnect();
		a.marks.destroy();
		a.view.containerEl.removeClass("lss-marks-host");
		this.attached.delete(leaf);
	}

	private apply(): void {
		const s = this.getSettings();
		const on = s.findEnabled && s.findOutline && this.terms.length > 0;
		const opts: MatchOptions = { matchCase: s.findMatchCase, ignoreAccents: s.ignoreAccents };
		const ranges: StaticRange[] = [];
		for (const a of this.attached.values()) {
			try {
				if (on) ranges.push(...this.headingRanges(a.view, opts));
				a.marks.draw(on && s.outlineMarks ? this.measure(a.view, opts, s) : null, s);
			} catch (e) {
				console.error("Search Spotlight: outline", e);
			}
		}
		if (typeof Highlight === "undefined" || !CSS.highlights) return;
		if (ranges.length) CSS.highlights.set(HIGHLIGHT_NAME, new Highlight(...ranges));
		else CSS.highlights.delete(HIGHLIGHT_NAME);
	}

	/** Ranges over the term inside each rendered heading (headings may be split into several text nodes). */
	private headingRanges(view: OutlineViewish, opts: MatchOptions): StaticRange[] {
		const out: StaticRange[] = [];
		const doc = view.containerEl.doc;
		view.contentEl?.querySelectorAll<HTMLElement>(".tree-item-inner").forEach((inner) => {
			const nodes: Text[] = [];
			const starts: number[] = [];
			let text = "";
			const walker = doc.createTreeWalker(inner, NodeFilter.SHOW_TEXT);
			for (let n = walker.nextNode(); n; n = walker.nextNode()) {
				nodes.push(n as Text);
				starts.push(text.length);
				text += n.nodeValue ?? "";
			}
			if (!text) return;
			const locate = (pos: number, end: boolean): [Text, number] => {
				let i = nodes.length - 1;
				while (i > 0 && (end ? starts[i]! >= pos : starts[i]! > pos)) i--;
				return [nodes[i]!, pos - starts[i]!];
			};
			for (const h of findHits(text, this.terms, opts, 200)) {
				const [sn, so] = locate(h.from, false);
				const [en, eo] = locate(h.to, true);
				out.push(new StaticRange({ startContainer: sn, startOffset: so, endContainer: en, endOffset: eo }));
			}
		});
		return out;
	}

	/** Marks from the Outline's own heading list (it renders only what is on screen, so the DOM is not enough). */
	private measure(view: OutlineViewish, opts: MatchOptions, s: SpotlightSettings) {
		const content = view.contentEl;
		const root = view.tree?.root;
		if (!content || !root) return null;
		const barWidth = content.offsetWidth - content.clientWidth;
		if (barWidth <= 0 || content.scrollHeight <= content.clientHeight + 1) return null;

		const items: OutlineNode[] = [];
		const walk = (node: OutlineNode) => {
			for (const child of node.vChildren?.children ?? []) {
				if (child.el?.hasClass("is-filtered-out")) continue;
				items.push(child);
				if (!child.collapsed) walk(child);
			}
		};
		walk(root);
		if (!items.length) return null;
		const needles = this.terms.map((t) => fold(t, opts));
		const fractions: number[] = [];
		items.forEach((item, i) => {
			const label = fold(item.headingText ?? item.heading?.heading ?? "", opts);
			const y = ((i + 0.5) / items.length) * content.scrollHeight;
			if (needles.some((n) => n && label.includes(n))) fractions.push(thumbAlignedFraction(y, content.clientHeight, content.scrollHeight));
		});
		if (!fractions.length) return null;
		const colors = effectiveColors(s);
		return {
			sets: [{ fractions, hex: colors.marks.hex, transparency: colors.marks.transparency }],
			left: content.offsetLeft + content.clientLeft + content.clientWidth,
			top: content.offsetTop,
			width: barWidth,
			height: content.clientHeight,
		};
	}
}
