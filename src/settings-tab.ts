import { App, ColorComponent, PluginSettingTab, Setting, SettingDefinition, SettingDefinitionItem, TextComponent } from "obsidian";
import type SpotlightPlugin from "./main";
import { normalizeHex, type SpotlightSettings } from "./settings";

type Key = keyof SpotlightSettings;

const NATIVE_OPTIONS = { leave: "Leave as it is", recolour: "Use the search hit colour", off: "Turn off" };
const STYLE_OPTIONS = { solid: "Solid", dashed: "Dashed", dotted: "Dotted", double: "Double" };
const OVERLAP_OPTIONS = { mix: "Blend the colours", split: "Keep them apart" };
const percent = (v: number) => `${v}%`;
const pixels = (v: number) => `${v} px`;

/**
 * Settings page built with Obsidian's declarative settings API (1.13+), so every row is searchable.
 * Obsidian's setting rows have no tooltips, so every row carries a description instead.
 */
export class SpotlightSettingTab extends PluginSettingTab {
	constructor(
		app: App,
		private readonly plugin: SpotlightPlugin,
	) {
		super(app, plugin);
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as Key];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		await this.plugin.updateSettings({ [key]: value });
		this.refreshDomState(); // re-evaluate the `visible` predicates below
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const s = () => this.plugin.settings;
		const toggle = (name: string, key: Key, desc: string, visible?: () => boolean): SettingDefinition => ({
			name, desc, visible, control: { type: "toggle", key },
		});
		// A colour row: a hex text box (copy and paste work there) kept in sync with the colour picker.
		const color = (name: string, key: Key, desc: string, visible?: () => boolean): SettingDefinition => ({
			name,
			desc: `${desc} Type or paste a hex code such as #fff176, or pick one.`,
			visible,
			render: (setting: Setting) => {
				let text: TextComponent | null = null;
				let picker: ColorComponent | null = null;
				const current = () => String(this.plugin.settings[key]);
				setting.addText((t) => {
					text = t;
					t.inputEl.addClass("lss-hex-input");
					t.setPlaceholder("Hex code").setValue(current()).onChange(async (value) => {
						const hex = normalizeHex(value);
						t.inputEl.toggleClass("lss-invalid", hex === null);
						if (!hex) return;
						picker?.setValue(hex);
						await this.setControlValue(key, hex);
					});
				});
				setting.addColorPicker((c) => {
					picker = c;
					c.setValue(current()).onChange(async (value) => {
						text?.setValue(value);
						text?.inputEl.removeClass("lss-invalid");
						await this.setControlValue(key, value);
					});
				});
			},
		});
		const slider = (
			name: string, key: Key, desc: string, min: number, max: number, step: number,
			opts: { visible?: () => boolean; format?: (v: number) => string } = {},
		): SettingDefinition => ({
			name, desc, visible: opts.visible,
			control: { type: "slider", key, min, max, step, displayFormat: opts.format },
		});
		const dropdown = (
			name: string, key: Key, desc: string, options: Record<string, string>, visible?: () => boolean,
		): SettingDefinition => ({ name, desc, visible, control: { type: "dropdown", key, options } });

		const contourOn = () => s().contourEnabled;
		const marksOn = () => s().marksEnabled;
		const densityOn = () => s().marksEnabled && s().densityEnabled;

		return [
			{
				type: "group",
				items: [
					toggle("Highlight search hits", "findEnabled",
						"Colour every hit of the term typed in the note's search bar (Ctrl+F), in the whole note, for as long as the term is there."),
					toggle("Also highlight in the outline", "findOutline",
						"Also colour the term in the headings of the Outline panel.", () => s().findEnabled),
					toggle("Highlight selected text", "selectionEnabled",
						"When you select text, colour its other occurrences in the note."),
				],
			},
			{
				type: "group",
				heading: "Search hits",
				items: [
					color("Colour", "findColor", "Background colour of the search hits in the note."),
					slider("Transparency", "findTransparency",
						"How see-through the hit colour is. 0% is solid; higher lets more of the text background show.",
						0, 90, 5, { format: percent }),
					toggle("Match case", "findMatchCase",
						'Off: "word" also finds "Word" and "WORD". On: only the exact upper and lower case you typed.'),
					toggle("Ignore accents", "ignoreAccents",
						'On: "apercu" also finds "aperçu", and "cafe" also finds "café". Applies to search hits, selected text and the outline.'),
					toggle("Contour hits", "contourEnabled",
						"Draw a line around the current hit, the one the search bar's arrows move to. Off removes it, including Obsidian's own ring."),
					toggle("Contour every hit", "contourAll",
						"Also draw the contour around every other hit, not just the current one.", contourOn),
					color("Contour colour", "contourColor", "Colour of the contour line.", contourOn),
					slider("Contour thickness", "contourWidth", "Width of the contour line.", 1, 4, 1,
						{ format: pixels, visible: contourOn }),
					dropdown("Contour style", "contourStyle", "Look of the contour line.", STYLE_OPTIONS, contourOn),
				],
			},
			{
				type: "group",
				heading: "Scrollbar",
				items: [
					slider("Scrollbar width in notes", "scrollbarFactor",
						"How wide the scrollbar of notes is, as a multiple of Obsidian's normal width. 1× leaves it as your theme has it.",
						1, 4, 0.5, { format: (v) => `${v}×` }),
					slider("Scrollbar width in the outline", "outlineScrollbarFactor",
						"How wide the scrollbar of the Outline panel is, as a multiple of Obsidian's normal width. 1× leaves it as your theme has it.",
						1, 4, 0.5, { format: (v) => `${v}×` }),
					toggle("Squarer scrollbar thumb", "thumbSquare",
						"Make the part of the scrollbar you drag closer to a rectangle, instead of your theme's rounded pill shape."),
					slider("Thumb corner rounding", "thumbRadius",
						"How rounded the thumb's corners are. 0 px is a sharp rectangle; higher is rounder.",
						0, 20, 1, { format: pixels, visible: () => s().thumbSquare }),
					toggle("Hit marks", "marksEnabled",
						"Show marks on the note's scrollbar where the hits are in the whole note, including parts that are off screen."),
					toggle("Same colour as search hits", "marksSameColor",
						"Draw the marks in the search hit colour, at full strength so they stand out on the scrollbar.", marksOn),
					color("Mark colour", "marksColor", "Colour of the scrollbar marks.", () => marksOn() && !s().marksSameColor),
					slider("Mark transparency", "marksTransparency", "How see-through the marks are. 0% is solid.", 0, 90, 5,
						{ format: percent, visible: () => marksOn() && !s().marksSameColor }),
					toggle("Marks fill the whole width", "marksFullWidth",
						"Draw the marks across the full width of the scrollbar. Off leaves a small gap at each side.", marksOn),
					toggle("Mark edges", "markEdges",
						"Draw a thin line around each mark, so pale marks stay visible on a light scrollbar.", marksOn),
					toggle("Automatic edge colour", "markEdgeAuto",
						"Use a darker shade of the mark's own colour for its edge.", () => marksOn() && s().markEdges),
					color("Edge colour", "markEdgeColor", "Colour of the line around each mark.",
						() => marksOn() && s().markEdges && !s().markEdgeAuto),
					toggle("Darker where there are more hits", "densityEnabled",
						"Marks get darker and more solid where many hits sit close together, like a heat map.", marksOn),
					slider("Hits for full shade", "densityFullAt",
						"How many hits in one stretch of scrollbar give the darkest mark. Lower makes a few hits look dark already.",
						1, 20, 1, { visible: densityOn }),
					slider("Lightest shade", "densityLightest",
						"Strength of a mark with a single hit. Lower makes single hits fainter, so clusters stand out more.",
						10, 100, 5, { format: percent, visible: densityOn }),
					slider("Band height", "bandHeight",
						"Height of one stretch of scrollbar whose hits are counted together. Bigger merges nearby hits into one mark.",
						2, 12, 1, { format: pixels, visible: densityOn }),
					toggle("Hit marks on the outline's scrollbar", "outlineMarks",
						"Also mark, on the Outline panel's scrollbar, where the headings that contain the term are.",
						() => s().findEnabled && s().findOutline),
				],
			},
			{
				type: "group",
				heading: "Outline",
				visible: () => s().findEnabled && s().findOutline,
				items: [
					toggle("Same colour as search hits", "outlineSameColor",
						"Colour the term in Outline headings exactly like the hits in the note."),
					color("Colour", "outlineColor", "Background colour of the term in Outline headings.", () => !s().outlineSameColor),
					slider("Transparency", "outlineTransparency", "How see-through that colour is. 0% is solid.", 0, 90, 5,
						{ format: percent, visible: () => !s().outlineSameColor }),
				],
			},
			{
				type: "group",
				heading: "Selected text",
				visible: () => s().selectionEnabled,
				items: [
					toggle("Same colour as search hits", "selSameColor",
						"Colour the other occurrences of selected text like search hits. Off gives them their own colour."),
					color("Colour", "selColor", "Background colour of the other occurrences of the selected text.", () => !s().selSameColor),
					slider("Transparency", "selTransparency", "How see-through that colour is. 0% is solid.", 0, 90, 5,
						{ format: percent, visible: () => !s().selSameColor }),
					slider("Minimum length", "selMinLength",
						"How many characters you must select before other occurrences light up. Stops single letters from lighting up the whole note.",
						1, 10, 1),
					toggle("Match case", "selMatchCase",
						'Off: selecting "word" also lights up "Word" and "WORD". On: only the exact same case.'),
					toggle("Allow selections over several lines", "selMultiLine",
						"Also look for selections that span more than one line. Off ignores them."),
					toggle("Hit marks on the scrollbar", "selMarks",
						"Also mark the other occurrences on the scrollbar, including those off screen."),
					toggle("Colour the selected text too", "selColorSelf",
						"Give the text you selected the same colour as its other occurrences, instead of the normal selection colour. Only when there are other occurrences."),
					toggle("Skip when the selection is the search term", "selHideWhenSearched",
						"If you select exactly the term that is in the search bar, don't highlight its occurrences a second time, in the text or on the scrollbar."),
					dropdown("Where search hits and selected text meet", "markOverlap",
						"Blend: text that is both gets one mixed colour, and shared spots on the scrollbar get one full-width mark in the mixed colour. Apart: each keeps its own colour, and the scrollbar is split into two side-by-side columns.",
						OVERLAP_OPTIONS),
					slider("Darken blended colours", "overlapDarken",
						"How much darker the mixed colour is than the plain average, to show that several hits meet there.",
						0, 50, 5, { format: percent, visible: () => s().markOverlap === "mix" }),
				],
			},
			{
				type: "group",
				heading: "Vault search and compatibility",
				items: [
					toggle("Use the vault search term", "vaultSearchSource",
						"When the note's own search bar is closed, highlight the words searched in the vault search panel (left sidebar) instead."),
					dropdown("Obsidian's vault search highlighting", "nativeVaultSearch",
						"How Obsidian itself marks the hits in a note you open from the vault search. Turning it off also turns off the flash when you jump to a heading.",
						NATIVE_OPTIONS),
					dropdown("Obsidian's outline filter highlighting", "nativeOutlineFilter",
						"How the Outline's own search box marks what it matches. It keeps filtering the headings either way.",
						NATIVE_OPTIONS),
					toggle("Take over from other plugins' selection highlighting", "hideOtherSelection",
						"Some plugins also colour the other occurrences of selected text, painting over this plugin's colour. On hides their colour so this plugin's shows; their other features keep working."),
				],
			},
		];
	}
}
