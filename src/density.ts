/** Pure maths for scrollbar hit marks. No Obsidian imports, so it can be unit-tested with plain Node. */

export interface BandOptions {
	bandHeight: number; // px
	density: boolean; // darker where more hits
	fullAt: number; // hits in a band for full shade
	lightest: number; // 0-100: opacity of a band with one hit
}

export interface Band {
	y: number; // px from the top of the track
	height: number; // px
	count: number;
	alpha: number; // 0-1
	strength: number; // 0-1: how dense the band is (0 without density shading)
}

/**
 * Group hit positions (fractions 0-1 of the track) into bands and give each band an opacity.
 * Opacity = lightest + (1 - lightest) * sqrt(min(1, count / fullAt)); without density every band is opaque.
 */
export function computeBands(fractions: readonly number[], trackHeight: number, opts: BandOptions): Band[] {
	if (trackHeight <= 0 || fractions.length === 0) return [];
	const bh = Math.max(1, Math.round(opts.bandHeight));
	const n = Math.max(1, Math.ceil(trackHeight / bh));
	const counts = new Map<number, number>();
	for (const f of fractions) {
		if (!Number.isFinite(f)) continue;
		const clamped = Math.min(1, Math.max(0, f));
		const idx = Math.min(n - 1, Math.floor(clamped * n));
		counts.set(idx, (counts.get(idx) ?? 0) + 1);
	}
	const lightest = Math.min(100, Math.max(0, opts.lightest)) / 100;
	const fullAt = Math.max(1, opts.fullAt);
	const bands: Band[] = [];
	for (const [idx, count] of [...counts.entries()].sort((a, b) => a[0] - b[0])) {
		const strength = opts.density ? Math.sqrt(Math.min(1, count / fullAt)) : 0;
		const alpha = opts.density ? lightest + (1 - lightest) * strength : 1;
		const y = Math.min(idx * bh, Math.max(0, trackHeight - 2));
		bands.push({ y, height: Math.max(2, Math.min(bh, trackHeight - y)), count, alpha, strength });
	}
	return bands;
}

export interface MixedBand {
	y: number;
	height: number;
	counts: number[]; // hits per set in this band
	alpha: number;
	strength: number;
}

/**
 * Like computeBands, but for several sets of hits on one shared grid, so overlapping sets can be drawn
 * as one full-width mark. Density uses the total number of hits in the band.
 */
export function computeMixedBands(sets: readonly (readonly number[])[], trackHeight: number, opts: BandOptions): MixedBand[] {
	if (trackHeight <= 0 || sets.every((f) => f.length === 0)) return [];
	const bh = Math.max(1, Math.round(opts.bandHeight));
	const n = Math.max(1, Math.ceil(trackHeight / bh));
	const counts = new Map<number, number[]>();
	sets.forEach((fractions, si) => {
		for (const f of fractions) {
			if (!Number.isFinite(f)) continue;
			const idx = Math.min(n - 1, Math.floor(Math.min(1, Math.max(0, f)) * n));
			const c = counts.get(idx) ?? new Array<number>(sets.length).fill(0);
			c[si]!++;
			counts.set(idx, c);
		}
	});
	const lightest = Math.min(100, Math.max(0, opts.lightest)) / 100;
	const fullAt = Math.max(1, opts.fullAt);
	return [...counts.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([idx, c]) => {
			const total = c.reduce((x, y) => x + y, 0);
			const strength = opts.density ? Math.sqrt(Math.min(1, total / fullAt)) : 0;
			const y = Math.min(idx * bh, Math.max(0, trackHeight - 2));
			return {
				y,
				height: Math.max(2, Math.min(bh, trackHeight - y)),
				counts: c,
				alpha: opts.density ? lightest + (1 - lightest) * strength : 1,
				strength,
			};
		});
}

/** Smallest thumb length the plugin enforces in styles.css, so the thumb's size is predictable. */
export const MIN_THUMB = 40;

/**
 * Where on the scrollbar track (0-1) a point of the content belongs, so that its mark lines up with the
 * thumb when that point is on screen. A plain y / scrollHeight drifts away from the thumb whenever the thumb
 * is longer than its proportional size (themes give it a minimum length).
 * y: offset in the scrolled content; view: visible height (= track length); total: scrollHeight.
 */
export function thumbAlignedFraction(y: number, view: number, total: number, minThumb = MIN_THUMB): number {
	if (view <= 0 || total <= view) return total > 0 ? Math.min(1, Math.max(0, y / total)) : 0;
	const maxScroll = total - view;
	const thumb = Math.min(view, Math.max(minThumb, (view * view) / total));
	const scroll = Math.min(maxScroll, Math.max(0, y - view / 2)); // scroll position that centres the point
	const pos = (scroll / maxScroll) * (view - thumb) + ((y - scroll) / view) * thumb;
	return Math.min(1, Math.max(0, pos / view));
}

/** Blend two "#rrggbb" colours: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
	const parse = (hex: string) => {
		const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
		const n = parseInt(m ? m[1]! : "fff176", 16);
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	};
	const k = Math.min(1, Math.max(0, t));
	const pa = parse(a);
	const pb = parse(b);
	return "#" + pa.map((v, i) => Math.round(v + (pb[i]! - v) * k).toString(16).padStart(2, "0")).join("");
}

/** "#rrggbb" darkened by `amount` (0-1), for the thin edge that keeps light marks visible. */
export function darken(hex: string, amount: number): string {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
	const n = parseInt(m ? m[1]! : "fff176", 16);
	const k = 1 - Math.min(1, Math.max(0, amount));
	const ch = (v: number) => Math.round(v * k).toString(16).padStart(2, "0");
	return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
