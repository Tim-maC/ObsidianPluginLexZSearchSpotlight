/**
 * Colours and switches that live in CSS (styles.css uses them): custom properties on <html> and classes on <body>.
 * The properties must sit on <html>: ::highlight() rules (Outline) do not see variables set lower down.
 */
import { SpotlightSettings, effectiveColors } from "./settings";

const VARS = [
	"--lss-find-bg",
	"--lss-sel-bg",
	"--lss-outline-bg",
	"--lss-scrollbar-width",
	"--lss-outline-scrollbar-width",
	"--lss-thumb-radius",
	"--lss-overlap-bg",
	"--lss-contour-color",
	"--lss-contour-width",
	"--lss-contour-style",
];
const CLASSES = [
	"lss-widen-note",
	"lss-widen-outline",
	"lss-native-vault-off",
	"lss-native-vault-recolour",
	"lss-native-outline-off",
	"lss-native-outline-recolour",
	"lss-contour-on",
	"lss-contour-off",
	"lss-contour-all",
	"lss-hide-other-selection",
	"lss-square-thumb",
	"lss-mix-overlap",
];

/** Obsidian's own scrollbar width (12px on desktop), read from <body> where the plugin never changes it. */
function baseScrollbarWidth(body: HTMLElement): number {
	const v = parseFloat(getComputedStyle(body).getPropertyValue("--scrollbar-width"));
	return Number.isFinite(v) && v > 0 ? v : 12;
}

export function applyAppearance(s: SpotlightSettings, body: HTMLElement = document.body): void {
	const c = effectiveColors(s);
	document.documentElement.setCssProps({
		"--lss-find-bg": c.find,
		"--lss-sel-bg": c.selection,
		"--lss-outline-bg": c.outline,
		"--lss-scrollbar-width": `${Math.round(baseScrollbarWidth(body) * s.scrollbarFactor)}px`,
		"--lss-outline-scrollbar-width": `${Math.round(baseScrollbarWidth(body) * s.outlineScrollbarFactor)}px`,
		"--lss-contour-color": s.contourColor,
		"--lss-contour-width": `${s.contourWidth}px`,
		"--lss-contour-style": s.contourStyle,
		"--lss-thumb-radius": `${s.thumbRadius}px`,
		"--lss-overlap-bg": c.overlap,
	});
	body.toggleClass("lss-widen-note", s.scrollbarFactor > 1);
	body.toggleClass("lss-widen-outline", s.outlineScrollbarFactor > 1);
	body.toggleClass("lss-hide-other-selection", s.selectionEnabled && s.hideOtherSelection);
	body.toggleClass("lss-square-thumb", s.thumbSquare);
	body.toggleClass("lss-mix-overlap", s.markOverlap === "mix");
	body.toggleClass("lss-native-vault-off", s.nativeVaultSearch === "off");
	body.toggleClass("lss-native-vault-recolour", s.nativeVaultSearch === "recolour");
	body.toggleClass("lss-native-outline-off", s.nativeOutlineFilter === "off");
	body.toggleClass("lss-native-outline-recolour", s.nativeOutlineFilter === "recolour");
	body.toggleClass("lss-contour-on", s.contourEnabled);
	body.toggleClass("lss-contour-off", !s.contourEnabled);
	body.toggleClass("lss-contour-all", s.contourEnabled && s.contourAll);
}

export function removeAppearance(body: HTMLElement = document.body): void {
	for (const v of VARS) document.documentElement.style.removeProperty(v);
	for (const c of CLASSES) body.removeClass(c);
}
