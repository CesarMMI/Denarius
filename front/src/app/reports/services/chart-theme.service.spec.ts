import { TestBed } from '@angular/core/testing';
import { ChartThemeService } from './chart-theme.service';

describe('ChartThemeService', () => {
	let schemeChanged: ((event: Pick<MediaQueryListEvent, 'matches'>) => void) | undefined;

	beforeEach(() => {
		schemeChanged = undefined;
		vi.stubGlobal('matchMedia', (query: string) => ({
			matches: false,
			media: query,
			addEventListener: (_: string, listener: typeof schemeChanged) => (schemeChanged = listener),
			removeEventListener: vi.fn(),
		}));
		// jsdom resolves no CSS variable: echo the color the probe asked for.
		vi
			.spyOn(window, 'getComputedStyle')
			.mockImplementation((element) => ({ color: (element as HTMLElement).style.color }) as CSSStyleDeclaration);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		// jsdom has no `document.fonts`: take away the one a test put there.
		Reflect.deleteProperty(document, 'fonts');
	});

	const systemFonts = { text: 'system-ui, sans-serif', figure: 'ui-monospace, Consolas, monospace' };
	const appFonts = {
		text: "'Source Sans 3', system-ui, sans-serif",
		figure: "'Source Code Pro', ui-monospace, Consolas, monospace",
	};

	/** Stands in for `document.fonts`, whose `load` answers with what the test says. */
	function stubFonts(answer: Promise<unknown>) {
		const load = vi.fn((font: string) => answer.then(() => [font]));
		Object.defineProperty(document, 'fonts', { configurable: true, value: { load } });
		return load;
	}

	/** Lets the pending promises run. */
	function settle() {
		return new Promise((resolve) => setTimeout(resolve));
	}

	it('should read each color from the token of the design with its role', () => {
		const colors = TestBed.inject(ChartThemeService).colors();

		expect(colors).toEqual({
			expense: 'var(--color-data-expense)',
			income: 'var(--color-data-income)',
			neutral: 'var(--color-data-other)',
			muted: 'var(--color-text-muted)',
			text: 'var(--color-text-default)',
			grid: 'var(--color-line-subtle)',
			surface: 'var(--color-surface-raised)',
		});
		expect(document.body.querySelector('span')).toBeNull();
	});

	it("should name the app's fonts only once they have arrived", async () => {
		let arrive!: () => void;
		const load = stubFonts(new Promise<void>((resolve) => (arrive = resolve)));
		const service = TestBed.inject(ChartThemeService);

		await settle();
		expect(service.fonts()).toEqual(systemFonts);
		expect(load.mock.calls.flat()).toEqual([
			"12px 'Source Sans 3'",
			"bold 12px 'Source Sans 3'",
			"12px 'Source Code Pro'",
		]);
		arrive();
		await settle();

		expect(service.fonts()).toEqual(appFonts);
		expect(service.tooltip().titleFont).toEqual({ family: appFonts.text });
	});

	it("should keep the system's fonts when the app's fail to load", async () => {
		stubFonts(Promise.reject(new Error('Network error')));
		const service = TestBed.inject(ChartThemeService);
		await settle();

		expect(service.fonts()).toEqual(systemFonts);
	});

	it("should keep the system's fonts where there is no `document.fonts`", async () => {
		const service = TestBed.inject(ChartThemeService);
		await settle();

		expect(service.fonts()).toEqual(systemFonts);
	});

	it('should write the tooltips in paper over ink, in the text font', () => {
		expect(TestBed.inject(ChartThemeService).tooltip()).toEqual({
			backgroundColor: 'var(--color-text-default)',
			titleColor: 'var(--color-surface-raised)',
			bodyColor: 'var(--color-surface-raised)',
			titleFont: { family: systemFonts.text },
			bodyFont: { family: systemFonts.text },
		});
	});

	it('should read the colors again when the color scheme changes', () => {
		const service = TestBed.inject(ChartThemeService);
		const before = service.colors();

		expect(service.colors()).toBe(before);
		schemeChanged!({ matches: true });

		expect(service.colors()).not.toBe(before);
		expect(service.colors()).toEqual(before);
	});
});
