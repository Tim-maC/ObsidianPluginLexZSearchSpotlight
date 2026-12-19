import { MarkdownView, Plugin, debounce } from "obsidian";
import type { EditorView, ViewPlugin } from "@codemirror/view";
import { SpotlightSettings, mergeSettings } from "./settings";
import { SpotlightSettingTab } from "./settings-tab";
import { SpotlightEditor, SpotlightHost, createEditorPlugin, refreshEffect } from "./editor";
import { OutlineSpotlight } from "./outline";
import { applyAppearance, removeAppearance } from "./appearance";
import { isSearchInput, vaultSearchTerms } from "./query";

/** Obsidian's Editor wraps a CodeMirror 6 view as `.cm` (widely used, not in the typings). */
function cmOf(editor: unknown): EditorView | undefined {
	return (editor as { cm?: EditorView } | undefined)?.cm;
}

export default class SpotlightPlugin extends Plugin implements SpotlightHost {
	settings!: SpotlightSettings;
	private outline!: OutlineSpotlight;
	private editorPlugin!: ViewPlugin<SpotlightEditor>;
	private refreshFrame = 0;
	/** Sliders fire on every step: save to disk once the user stops. */
	private readonly saveSoon = debounce(() => void this.saveData(this.settings), 400, true);

	async onload(): Promise<void> {
		this.settings = mergeSettings(await this.loadData());
		applyAppearance(this.settings);

		this.outline = new OutlineSpotlight(
			() => this.app.workspace.getLeavesOfType("outline"),
			() => this.settings,
		);
		this.editorPlugin = createEditorPlugin(this);
		this.registerEditorExtension([this.editorPlugin]);
		this.addSettingTab(new SpotlightSettingTab(this.app, this));

		// Typing in a find bar or in the vault search panel: make editors re-read the term.
		this.registerDomEvent(document, "input", (e) => {
			if (isSearchInput(e.target)) this.requestRefresh();
		}, { capture: true });
		// Closing a find bar with Escape clears it without an input event.
		this.registerDomEvent(document, "keyup", (e) => {
			if (e.key === "Escape" || e.key === "Enter") this.requestRefresh();
		}, { capture: true });
		this.registerDomEvent(document, "click", (e) => {
			if (e.target instanceof Element && e.target.closest(".document-search-container")) this.requestRefresh();
		}, { capture: true });

		this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.syncOutline()));
		this.registerEvent(this.app.workspace.on("layout-change", () => {
			this.outline.attach();
			this.syncOutline();
		}));
		this.app.workspace.onLayoutReady(() => {
			this.outline.attach();
			this.requestRefresh();
		});
	}

	onunload(): void {
		if (this.refreshFrame) window.cancelAnimationFrame(this.refreshFrame);
		this.saveSoon.run();
		this.outline.destroy();
		removeAppearance();
	}

	async updateSettings(patch: Partial<SpotlightSettings>): Promise<void> {
		Object.assign(this.settings, patch);
		this.saveSoon();
		applyAppearance(this.settings);
		this.requestRefresh();
	}

	// --- SpotlightHost ---

	vaultTerms(): string[] {
		return this.settings.vaultSearchSource ? vaultSearchTerms(this.app) : [];
	}

	onTermsChanged(view: EditorView, terms: string[]): void {
		if (view === cmOf(this.app.workspace.activeEditor?.editor)) this.outline.setTerms(terms);
	}

	// ---

	/** Once per frame: make every Markdown editor and the Outline re-read terms and settings. */
	requestRefresh(): void {
		if (this.refreshFrame) return;
		this.refreshFrame = window.requestAnimationFrame(() => {
			this.refreshFrame = 0;
			this.app.workspace.iterateAllLeaves((leaf) => {
				if (leaf.view instanceof MarkdownView) cmOf(leaf.view.editor)?.dispatch({ effects: refreshEffect.of(null) });
			});
			this.syncOutline();
			this.outline.schedule();
		});
	}

	/** The Outline follows the active note: show that editor's terms. */
	private syncOutline(): void {
		const cm = cmOf(this.app.workspace.activeEditor?.editor);
		this.outline.setTerms(cm?.plugin(this.editorPlugin)?.findTerms ?? []);
	}
}
