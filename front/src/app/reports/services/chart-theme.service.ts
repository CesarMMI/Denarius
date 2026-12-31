import { DOCUMENT } from '@angular/common';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';

/** The colors of the design the charts paint with. */
export interface ChartColors {
	/** Money out, the same red as everywhere else. */
	expense: string;
	/** Money in. */
	income: string;
	/** Whatever is context, like "Outras". */
	neutral: string;
	/** What is there to compare with, like the previous month. */
	muted: string;
	text: string;
	grid: string;
	/** The card behind the charts, which separates touching marks. */
	surface: string;
}

/** The font families the charts write with. */
export interface ChartFonts {
	/** The legend and the tooltip. */
	text: string;
	/** The values and dates of the axes. */
	figure: string;
}

/** The look of the tooltips, the same in every chart. */
export interface ChartTooltipStyle {
	backgroundColor: string;
	titleColor: string;
	bodyColor: string;
	titleFont: { family: string };
	bodyFont: { family: string };
}

/**
 * The colors and fonts of the design as concrete values: a canvas can't read CSS variables, nor the `light-dark()`
 * the colors are defined with. The colors are read again when the system switches between light and dark.
 */
@Injectable({
	providedIn: 'root',
})
export class ChartThemeService {
	private readonly document = inject(DOCUMENT);
	private readonly darkScheme = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
	private readonly dark = signal(this.darkScheme?.matches ?? false);
	private readonly fontsLoaded = signal(false);

	readonly colors = computed<ChartColors>(() => {
		this.dark();
		return {
			expense: this.resolve('data-expense'),
			income: this.resolve('data-income'),
			neutral: this.resolve('data-other'),
			muted: this.resolve('text-muted'),
			text: this.resolve('text-default'),
			grid: this.resolve('line-subtle'),
			surface: this.resolve('surface-raised'),
		};
	});

	/** Chart.js measures each text once for each font name, so the app's fonts are named only when they are there. */
	readonly fonts = computed<ChartFonts>(() => {
		const system = { text: 'system-ui, sans-serif', figure: 'ui-monospace, Consolas, monospace' };
		return this.fontsLoaded()
			? { text: `'Source Sans 3', ${system.text}`, figure: `'Source Code Pro', ${system.figure}` }
			: system;
	});

	readonly tooltip = computed<ChartTooltipStyle>(() => {
		const { text, surface } = this.colors();
		const font = { family: this.fonts().text };
		return { backgroundColor: text, titleColor: surface, bodyColor: surface, titleFont: font, bodyFont: font };
	});

	constructor() {
		const changed = (event: MediaQueryListEvent) => this.dark.set(event.matches);
		this.darkScheme?.addEventListener('change', changed);
		inject(DestroyRef).onDestroy(() => this.darkScheme?.removeEventListener('change', changed));
		this.loadFonts();
	}

	/** The faces the charts write with, the bold one being the tooltip's title. */
	private loadFonts() {
		const fonts = this.document.fonts;
		if (!fonts) return;
		const faces = ["12px 'Source Sans 3'", "bold 12px 'Source Sans 3'", "12px 'Source Code Pro'"];
		Promise.all(faces.map((face) => fonts.load(face))).then(
			() => this.fontsLoaded.set(true),
			// The system's fonts stay.
			() => undefined,
		);
	}

	private resolve(token: string) {
		const probe = this.document.createElement('span');
		probe.style.color = `var(--color-${token})`;
		this.document.body.append(probe);
		const color = this.document.defaultView?.getComputedStyle(probe).color ?? '';
		probe.remove();
		return color;
	}
}
