/** Settings model for Search Spotlight. Pure data: no Obsidian imports. */

/** What to do with one of Obsidian's own built-in highlights. */
export type NativeMode = "leave" | "recolour" | "off";

/** Line style of the contour drawn around hits. */
export type ContourStyle = "solid" | "dashed" | "dotted" | "double";

/** Where search hits and selection occurrences meet: blend their colours, or keep them apart (side by side on the scrollbar). */
export type OverlapMode = "mix" | "split";

export interface SpotlightSettings {
	// On/off switches
	findEnabled: boolean;
	findOutline: boolean;
	selectionEnabled: boolean;

	// Find-bar highlighting
	findColor: string; // #rrggbb
	findTransparency: number; // 0-100 (% transparent)
	findMatchCase: boolean;
	ignoreAccents: boolean;
	contourEnabled: boolean; // contour around the current hit
	contourAll: boolean; // ...and around every other hit
	contourColor: string;
	contourWidth: number; // px
	contourStyle: ContourStyle;

	// Scrollbar
	scrollbarFactor: number; // notes: 1-4, multiple of Obsidian's own width (1 = unchanged)
	outlineScrollbarFactor: number; // Outline panel: same
	thumbSquare: boolean; // reshape the scrollbar thumb
	thumbRadius: number; // px, corner radius of the thumb
	marksFullWidth: boolean;
	markOverlap: OverlapMode;
	overlapDarken: number; // 0-50 (%): how much darker a blended overlap is
	marksEnabled: boolean;
	marksSameColor: boolean;
	marksColor: string;
	marksTransparency: number;
	densityEnabled: boolean;
	densityFullAt: number; // hits in one band for full shade
	densityLightest: number; // 0-100 (% opacity of a band with one hit)
	bandHeight: number; // px
	markEdges: boolean;
	markEdgeAuto: boolean; // edge = a darker shade of the mark colour
	markEdgeColor: string;

	// Outline
	outlineMarks: boolean; // hit marks on the Outline panel's scrollbar
	outlineSameColor: boolean;
	outlineColor: string;
	outlineTransparency: number;

	// Selection highlighting
	selSameColor: boolean;
	selColor: string;
	selTransparency: number;
	selMinLength: number;
	selMatchCase: boolean;
	selMultiLine: boolean;
	selMarks: boolean;
	selHideWhenSearched: boolean; // no selection highlighting when the selection is the search term
	selColorSelf: boolean; // the selected text itself takes the occurrence colour too

	// Vault search and compatibility
	vaultSearchSource: boolean;
	nativeVaultSearch: NativeMode;
	nativeOutlineFilter: NativeMode;
	hideOtherSelection: boolean; // hide other plugins' selection highlights (e.g. Occura's), which cover ours
}

export const DEFAULT_SETTINGS: SpotlightSettings = {
	findEnabled: true,
	findOutline: true,
	selectionEnabled: true,

	findColor: "#fff176",
	findTransparency: 40,
	findMatchCase: false,
	ignoreAccents: true,
	contourEnabled: true,
	contourAll: false,
	contourColor: "#8a5cf5", // Obsidian's default accent purple
	contourWidth: 2,
	contourStyle: "solid",

	scrollbarFactor: 2,
	outlineScrollbarFactor: 2,
	thumbSquare: true,
	thumbRadius: 5,
	marksFullWidth: true,
	markOverlap: "mix",
	overlapDarken: 15,
	marksEnabled: true,
	marksSameColor: true,
	marksColor: "#fbc02d",
	marksTransparency: 0,
	densityEnabled: true,
	densityFullAt: 5,
	densityLightest: 35,
	bandHeight: 4,
	markEdges: true,
	markEdgeAuto: true,
	markEdgeColor: "#7a6a00",

	outlineMarks: true,
	outlineSameColor: true,
	outlineColor: "#fff176",
	outlineTransparency: 40,

	selSameColor: false,
	selColor: "#ffcc80",
	selTransparency: 40,
	selMinLength: 3,
	selMatchCase: false,
	selMultiLine: false,
	selMarks: false,
	selHideWhenSearched: true,
	selColorSelf: true,

	vaultSearchSource: false,
	nativeVaultSearch: "leave",
	nativeOutlineFilter: "leave",
	hideOtherSelection: true,
};

/** Merge saved data over defaults, dropping unknown keys and wrong types. */
export function mergeSettings(saved: unknown): SpotlightSettings {
	const out: SpotlightSettings = { ...DEFAULT_SETTINGS };
	if (!saved || typeof saved !== "object") return out;
	const rec = saved as Record<string, unknown>;
	const target = out as unknown as Record<string, unknown>;
	for (const key of Object.keys(DEFAULT_SETTINGS)) {
		const value = rec[key];
		if (value !== undefined && typeof value === typeof target[key]) target[key] = value;
	}
	return out;
}

/** "#rrggbb" + transparency (0-100) -> "rgba(r, g, b, a)". Invalid colours fall back to yellow. */
export function toRgba(hex: string, transparency: number): string {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	const n = parseInt(m ? m[1]! : "fff176", 16);
	const a = Math.max(0, Math.min(100, 100 - transparency)) / 100;
	return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** "#abc", "abc", "#aabbcc" or "aabbcc" (any case, spaces ignored) -> "#aabbcc"; anything else -> null. */
export function normalizeHex(input: string): string | null {
	const v = input.trim().replace(/^#/, "").toLowerCase();
	if (/^[0-9a-f]{6}$/.test(v)) return `#${v}`;
	if (/^[0-9a-f]{3}$/.test(v)) return `#${v[0]}${v[0]}${v[1]}${v[1]}${v[2]}${v[2]}`;
	return null;
}

/** Midpoint of two "#rrggbb" colours, darkened by `darken` (0-1). */
export function blendHex(a: string, b: string, darken: number): string {
	const rgb = (hex: string) => {
		const n = parseInt(normalizeHex(hex)?.slice(1) ?? "fff176", 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	};
	const k = 1 - Math.min(1, Math.max(0, darken));
	const pa = rgb(a);
	const pb = rgb(b);
	return "#" + pa.map((v, i) => Math.round(((v + pb[i]!) / 2) * k).toString(16).padStart(2, "0")).join("");
}

/** Colour for text that is both a search hit and an occurrence of the selection. */
function overlapColor(s: SpotlightSettings): string {
	const sel = s.selSameColor ? s.findColor : s.selColor;
	const transparency = s.selSameColor ? s.findTransparency : (s.findTransparency + s.selTransparency) / 2;
	return toRgba(blendHex(s.findColor, sel, s.overlapDarken / 100), transparency);
}

/** Effective colours after the "same colour" ticks. */
export function effectiveColors(s: SpotlightSettings) {
	return {
		find: toRgba(s.findColor, s.findTransparency),
		marks: s.marksSameColor ? { hex: s.findColor, transparency: 0 } : { hex: s.marksColor, transparency: s.marksTransparency },
		outline: s.outlineSameColor ? toRgba(s.findColor, s.findTransparency) : toRgba(s.outlineColor, s.outlineTransparency),
		selection: s.selSameColor ? toRgba(s.findColor, s.findTransparency) : toRgba(s.selColor, s.selTransparency),
		selectionHex: s.selSameColor ? s.findColor : s.selColor,
		overlap: overlapColor(s),
	};
}
