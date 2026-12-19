/**
 * Where the search terms come from. This is the only module that relies on Obsidian internals
 * (see _work/obsidian-internals.md); everything here fails soft and returns "no term".
 */
import { App, editorInfoField } from "obsidian";
import type { EditorView } from "@codemirror/view";
import { vaultQueryTerms } from "./matcher";

/** The shape of Obsidian's in-note find bar that we read (undocumented). */
interface FindBar {
	isActive?: boolean;
	getQuery?: () => string;
	searchInputEl?: HTMLInputElement;
	searchContainerEl?: HTMLElement;
}

function findBarOf(view: EditorView): FindBar | null {
	try {
		const owner = view.state.field(editorInfoField, false) as unknown as
			| { editMode?: { search?: FindBar }; currentMode?: { search?: FindBar } }
			| undefined;
		const bar = owner?.editMode?.search ?? owner?.currentMode?.search;
		if (bar && (typeof bar.getQuery === "function" || bar.searchInputEl)) return bar;
	} catch {
		// fall through to the DOM fallback
	}
	return null;
}

/** Current text in this editor's find bar, or "" when the bar is closed. */
export function findBarQuery(view: EditorView): string {
	const bar = findBarOf(view);
	if (bar) {
		const open = bar.isActive ?? !!bar.searchContainerEl?.isConnected;
		if (!open) return "";
		return bar.getQuery?.() ?? bar.searchInputEl?.value ?? "";
	}
	// DOM fallback: the bar is a direct child of .markdown-source-view, the editor's parent.
	const input = view.dom.parentElement?.querySelector<HTMLInputElement>(
		":scope > .document-search-container .document-search-input input",
	);
	return input?.value ?? "";
}

/** True when the event target is an input of a find bar or of the vault search panel. */
export function isSearchInput(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLInputElement)) return false;
	return !!target.closest(".document-search-container, .workspace-leaf-content[data-type='search']");
}

/** Plain terms from the vault search panel ([] when it is empty or missing). */
export function vaultSearchTerms(app: App): string[] {
	try {
		const leaf = app.workspace.getLeavesOfType("search")[0];
		const view = leaf?.view as unknown as { getQuery?: () => string } | undefined;
		const q = view?.getQuery?.() ?? "";
		return q ? vaultQueryTerms(q) : [];
	} catch {
		return [];
	}
}
