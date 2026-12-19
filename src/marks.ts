/** A see-through canvas laid over a scrollbar, showing where the hits are. Clicks pass through it. */
import { SpotlightSettings } from "./settings";
import { computeBands, computeMixedBands, darken, mix } from "./density";
import { blendHex } from "./settings";

export interface MarkSet {
	fractions: number[]; // 0-1 positions on the track
	hex: string;
	transparency: number; // 0-100
}

export interface MarkGeometry {
	sets: MarkSet[];
	left: number; // px, relative to the layer's parent
	top: number;
	width: number;
	height: number;
}

export class MarkLayer {
	private el: HTMLElement | null = null;
	private canvas: HTMLCanvasElement | null = null;
	/** A redraw scheduled before destroy() can still arrive afterwards: ignore it, or it would leave an orphan layer. */
	private destroyed = false;

	constructor(
		private readonly parent: HTMLElement,
		private readonly cls: string,
	) {}

	draw(m: MarkGeometry | null, s: SpotlightSettings): void {
		if (this.destroyed) return;
		if (!m || m.sets.length === 0) {
			this.el?.hide();
			return;
		}
		if (!this.el || !this.canvas) {
			this.el = this.parent.createDiv({ cls: this.cls });
			this.canvas = this.el.createEl("canvas");
		}
		this.el.show();
		this.el.setCssStyles({ left: `${m.left}px`, top: `${m.top}px`, width: `${m.width}px`, height: `${m.height}px` });

		const dpr = this.el.win.devicePixelRatio || 1;
		this.canvas.width = Math.max(1, Math.round(m.width * dpr));
		this.canvas.height = Math.max(1, Math.round(m.height * dpr));
		const ctx = this.canvas.getContext("2d");
		if (!ctx) return;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, m.width, m.height);

		const inset = s.marksFullWidth || m.width < 8 ? 0 : 2;
		const bandOpts = {
			bandHeight: s.bandHeight,
			density: s.densityEnabled,
			fullAt: s.densityFullAt,
			lightest: s.densityLightest,
		};
		const paint = (x: number, w: number, y: number, h: number, hex: string, strength: number, alpha: number) => {
			// "Darker where more hits": denser bands get more opaque AND shift toward a deeper shade of the colour.
			const fill = mix(hex, darken(hex, 0.55), strength);
			ctx.globalAlpha = alpha;
			ctx.fillStyle = fill;
			ctx.fillRect(x, y, w, h);
			if (s.markEdges) {
				ctx.strokeStyle = s.markEdgeAuto ? darken(fill, 0.35) : s.markEdgeColor;
				ctx.lineWidth = 1;
				ctx.strokeRect(x + 0.5, y + 0.5, Math.max(0, w - 1), Math.max(0, h - 1));
			}
		};
		const opacity = (transparency: number) => Math.max(0, Math.min(100, 100 - transparency)) / 100;

		if (m.sets.length > 1 && s.markOverlap === "mix") {
			// One full-width mark per band; where several sets meet, their colours are blended and darkened.
			const w = m.width - 2 * inset;
			for (const b of computeMixedBands(m.sets.map((x) => x.fractions), m.height, bandOpts)) {
				const present = m.sets.filter((_, i) => b.counts[i]! > 0);
				const hex = present.length > 1
					? present.slice(1).reduce((acc, x) => blendHex(acc, x.hex, 0), present[0]!.hex)
					: present[0]!.hex;
				const final = present.length > 1 ? darken(hex, s.overlapDarken / 100) : hex;
				const base = present.reduce((acc, x) => acc + opacity(x.transparency), 0) / present.length;
				paint(inset, w, b.y, b.height, final, b.strength, b.alpha * base);
			}
			ctx.globalAlpha = 1;
			return;
		}

		const laneWidth = (m.width - 2 * inset) / m.sets.length;
		m.sets.forEach((set, lane) => {
			const x = inset + lane * laneWidth;
			for (const b of computeBands(set.fractions, m.height, bandOpts)) {
				paint(x, laneWidth, b.y, b.height, set.hex, b.strength, b.alpha * opacity(set.transparency));
			}
		});
		ctx.globalAlpha = 1;
	}

	destroy(): void {
		this.destroyed = true;
		this.el?.remove();
		this.el = null;
		this.canvas = null;
	}
}
