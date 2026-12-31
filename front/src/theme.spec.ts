// The style files are read as text: what is only in CSS has no component to test it through.
interface FileSystem {
	readFileSync(path: string, encoding: 'utf8'): string;
	readdirSync(path: string, options: { recursive: true; encoding: 'utf8' }): string[];
	statSync(path: string): { size: number };
}

describe('theme', async () => {
	const { readdirSync, readFileSync, statSync } = await vi.importActual<FileSystem>('node:fs');
	const read = (path: string) => readFileSync(`src/${path}`, 'utf8');
	const tokens = new Map(
		[...read('_tokens.scss').matchAll(/--color-([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map(
			([, name, light, dark]) => [name, { light, dark }],
		),
	);

	describe('contrast', () => {
		const luminance = (hex: string) => {
			const [r, g, b] = [1, 3, 5]
				.map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
				.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r + 0.7152 * g + 0.0722 * b;
		};
		const contrast = (a: string, b: string) => {
			const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
			return (high + 0.05) / (low + 0.05);
		};

		const surfaces = ['surface-page', 'surface-raised', 'surface-stripe', 'surface-hover'];
		const pairs: [string, string, number][] = [
			...['text-default', 'text-muted'].flatMap((mark) =>
				surfaces.map((surface): [string, string, number] => [mark, surface, 4.5]),
			),
			...['text-positive', 'feedback-danger'].flatMap((mark) =>
				['surface-raised', 'surface-hover'].map((surface): [string, string, number] => [mark, surface, 4.5]),
			),
			['surface-page', 'text-default', 4.5],
			// The buttons, also under the pointer.
			['surface-page', 'action-hover', 4.5],
			['feedback-danger', 'surface-page', 4.5],
			['text-default', 'line-subtle', 4.5],
			['line-control', 'surface-page', 3],
			['line-control', 'surface-hover', 3],
			...['line-control', 'feedback-focus', 'data-income', 'data-expense', 'data-other', 'text-muted'].map(
				(mark): [string, string, number] => [mark, 'surface-raised', 3],
			),
		];

		it.each(pairs)('should keep %s readable on %s, at %s:1 or more', (mark, surface, minimum) => {
			expect([tokens.get(mark), tokens.get(surface)]).not.toContain(undefined);

			(['light', 'dark'] as const).forEach((scheme) => {
				const ratio = contrast(tokens.get(mark)![scheme], tokens.get(surface)![scheme]);
				expect(ratio, scheme).toBeGreaterThanOrEqual(minimum);
			});
		});
	});

	it('should carry its five fonts, in 150 kB at most', () => {
		const files = [...read('_fonts.scss').matchAll(/url\('\.\/(fonts\/[\w-]+\.woff2)'\)/g)].map(([, file]) => file);

		expect(files).toHaveLength(5);
		expect(files.reduce((total, file) => total + statSync(`src/${file}`).size, 0)).toBeLessThanOrEqual(150_000);
	});

	it('should ask nothing of another address in index.html', () => {
		const addresses = [...read('index.html').matchAll(/(?:href|src)="([^"]*)"/g)].map(([, address]) => address);

		expect(addresses.length).toBeGreaterThan(0);
		expect(addresses.filter((address) => /^(https?:)?\/\//.test(address))).toEqual([]);
	});

	describe('icons', () => {
		const sources = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
			.filter((path) => /\.(html|ts)$/.test(path) && !path.endsWith('.spec.ts'))
			.map((path) => read(`app/${path}`));

		it('should draw exactly the icons the app names', () => {
			// In a template, `fontIcon="x"` or the `icon="x"` of a button; in the links of the menu, `icon: 'x'`.
			const named = sources.flatMap((source) =>
				[...source.matchAll(/\b(?:fontIcon|icon)="(\w+)"|\bicon: '(\w+)'/g)].map(
					([, attribute, link]) => attribute ?? link,
				),
			);
			const drawn = [...read('_icons.scss').matchAll(/^\t'(\w+)':/gm)].map(([, icon]) => icon);

			expect(drawn.sort()).toEqual([...new Set(named)].sort());
			expect(drawn.length).toBeGreaterThan(0);
		});

		it('should quote each shape with the quotes it does not have inside, or the CSS breaks', () => {
			const icons = read('_icons.scss');

			expect(icons).not.toMatch(/<[^>]*="/);
			expect(icons).toContain('url("data:image/svg+xml,#{$shape}")');
		});

		it('should name no icon by a text, which would show while it is not drawn', () => {
			const texts = sources.flatMap((source) =>
				[...source.matchAll(/<mat-icon\b[^>]*>([^<]*)<\/mat-icon>/g)].map(([, text]) => text.trim()).filter(Boolean),
			);

			expect(texts).toEqual([]);
		});
	});

	describe('symbol', () => {
		const color = (name: string, scheme: 'light' | 'dark') => tokens.get(name)![scheme].toLowerCase();

		it('should paint the symbol of the menu with the ink of each theme', () => {
			const fills = [...readFileSync('public/icon/denarius-icon.svg', 'utf8').matchAll(/fill: (#\w{6})/g)];

			expect(fills.map(([, fill]) => fill.toLowerCase())).toEqual([
				color('text-default', 'light'),
				color('text-default', 'dark'),
			]);
		});

		it('should open the installed app on the light paper', () => {
			const manifest = JSON.parse(readFileSync('public/favicon/site.webmanifest', 'utf8')) as Record<string, string>;
			const paper = color('surface-page', 'light');

			expect([manifest['theme_color'].toLowerCase(), manifest['background_color'].toLowerCase()]).toEqual([paper, paper]);
		});
	});

	it('should give the fixed width to a field too, whose letters come from Material and not from its class', () => {
		expect(read('material.scss').replace(/\s+/g, ' ')).toContain(
			'.mat-mdc-form-field:has(.figure) { @include mat.form-field-overrides( ( container-text-font: var(--font-mono), ) ); }',
		);
	});

	it('should tell the open step of a stepper from the next ones, which Material paints almost as dark', () => {
		const stepper = /mat\.stepper-overrides\(\s*\(([^;]*)\)\s*\);/.exec(read('material.scss'))?.[1] ?? '';

		expect(stepper).toContain('header-icon-background-color: var(--color-surface-hover)');
		expect(stepper).toContain('header-icon-foreground-color: var(--color-text-muted)');
		expect(stepper).toContain('header-label-text-weight: 400');
		expect(stepper).toContain('header-selected-state-label-text-color: var(--color-text-default)');
	});

	it.each([
		['top', '"Entrada" and "Saída"', 'form', 'transactions/components/transaction-form/transaction-form.scss'],
		['bottom', 'the last colors', 'form', 'shared/name-color-form/name-color-form.scss'],
		['left', 'the filter of the preview', '.step-content', 'transaction-import/pages/import-page/import-page.scss'],
	])('should leave room at the %s for the focus of %s, which the scrolling block would cut', (side, _, block, path) => {
		const focus = /^:focus-visible \{\s*outline: (\d)px[^}]*outline-offset: (\d)px/m.exec(read('material.scss'))!;
		const styles = `\n${read(`app/${path}`)}`.split(`\n${block} {`)[1].split('}')[0];
		const room = new RegExp(`padding-${side}: (\\d+)px`).exec(styles)?.[1] ?? 0;

		expect(Number(room)).toBeGreaterThanOrEqual(Number(focus[1]) + Number(focus[2]));
	});

	it.each(['.mat-button-toggle-group', '.mdc-snackbar__surface'])(
		'should show the focus around %s, whose ink hides the blue inside it',
		(block) => {
			const [selectors, styles] = read('material.scss').split('--mat-focus-indicator-display: none;').slice(0, 2);

			expect(selectors.split('}').at(-1)).toContain(`${block}:has(:focus-visible)`);
			expect(styles.split('}')[0]).toContain('outline: 2px solid var(--color-feedback-focus)');
		},
	);

	it('should paint a field a tone above the page', () => {
		expect(read('material.scss')).toMatch(
			/\.mat-mdc-text-field-wrapper \{\s*background-color: var\(--color-surface-raised\)/,
		);
	});

	it('should paint the menu with the paper of the page', () => {
		expect(read('material.scss')).toMatch(
			/mat\.sidenav-overrides\([^;]*container-background-color: var\(--color-surface-page\)/,
		);
	});

	it.each([
		['icon-button', 'icon-color'],
		['list', 'list-item-leading-icon-color'],
		['form-field', 'leading-icon-color'],
		['form-field', 'trailing-icon-color'],
		['form-field', 'enabled-select-arrow-color'],
		['select', 'enabled-arrow-color'],
		['datepicker', 'toggle-icon-color'],
		['datepicker', 'calendar-navigation-button-icon-color'],
		['datepicker', 'calendar-period-button-icon-color'],
		['expansion', 'header-indicator-color'],
		['paginator', 'enabled-icon-color'],
	])('should draw the icons of %s in ink (%s), which Material makes weaker', (component, icon) => {
		expect(read('material.scss')).toMatch(
			new RegExp(`mat\\.${component}-overrides\\([^;]*\\s${icon}: var\\(--color-text-default\\)`),
		);
	});

	it('should set the title of a panel in the font of the titles', () => {
		expect(read('material.scss')).toMatch(/mat\.expansion-overrides\([^;]*header-text-font: var\(--font-serif\)/);
	});

	// Said in each one: the option for all of them would bring the code of the fields into the initial bundle.
	it('should outline every form field and size its hints to the content', () => {
		const fields = readdirSync('src/app', { recursive: true, encoding: 'utf8' })
			.filter((file) => /\.(html|ts)$/.test(file) && !file.endsWith('.spec.ts'))
			.flatMap((file) => [...read(`app/${file}`).matchAll(/<mat-form-field\b[^>]*>/g)].map(([tag]) => `${file}: ${tag}`));

		expect(fields.length).toBeGreaterThan(30);
		expect(
			fields.filter((field) => !field.includes(' appearance="outline"') || !field.includes(' subscriptSizing="dynamic"')),
		).toEqual([]);
	});

	// An attribute with no component behind it says nothing when it is wrong, or when the import is missing.
	it('should give every button one of the kinds of the design (SC-006)', () => {
		const files = readdirSync('src/app', { recursive: true, encoding: 'utf8' });
		const templates = files.filter((file) => file.endsWith('.html'));
		const tags = templates.flatMap((file) =>
			[
				...read(`app/${file}`).matchAll(/<button\b(?:[^>"]|"[^"]*")*>|<a\b(?:[^>"]|"[^"]*")*appButton(?:[^>"]|"[^"]*")*>/g),
			].map(([tag]) => ({ file, tag: tag.replace(/\s+/g, ' ') })),
		);
		// The color dots are not buttons of action.
		const own = tags.filter(({ tag }) => !tag.includes('[attr.aria-pressed]'));

		expect(own.length).toBeGreaterThan(50);
		expect(own.filter(({ tag }) => !/ appButton="(primary|secondary|danger|icon)"/.test(tag))).toEqual([]);
		expect(
			[...new Set(own.map(({ file }) => file.replace('.html', '.ts')))].filter(
				(file) => !read(`app/${file}`).includes("/button/button';"),
			),
		).toEqual([]);
		// Nor the attribute of a Material button, which the check above does not see on a link.
		expect(
			templates.filter((file) => /\s(mat(?:[A-Z]\w*)?Button|mat-[a-z-]*button)\b/.test(read(`app/${file}`))),
		).toEqual([]);
		expect(
			files.filter((file) => file.endsWith('.ts') && read(`app/${file}`).includes("'@angular/material/button'")),
		).toEqual([]);
	});

	it('should draw "Ver todas" as the other links, and not in the weaker color of its card (FR-003)', () => {
		expect(read('app/reports/components/transactions-list/transactions-list.scss')).toMatch(
			/^a \{\s*color: var\(--color-text-default\);/m,
		);
	});

	it('should draw the tab of a file as a text one can read', () => {
		expect(read('app/transaction-import/components/file-start/file-start.scss')).toMatch(
			/\.tab \{\s*color: var\(--color-text-muted\)/,
		);
	});

	it('should carry the copyright of the fonts with their license', () => {
		const licenses = readdirSync('src/fonts', { recursive: true, encoding: 'utf8' }).filter((file) =>
			file.endsWith('LICENSE.txt'),
		);

		expect(licenses).toHaveLength(3);
		for (const file of licenses) {
			expect(read(`fonts/${file}`)).toMatch(/^© .*Adobe.* with Reserved Font Name ‘Source’\./);
		}
	});

	it('should give every color role of Material a color of the design', () => {
		const material = read('material.scss');
		const roles = [...(/\$roles: \(([\s\S]*?)\n\);/.exec(material)?.[1] ?? '').matchAll(/^\t[\w-]+: (.+),$/gm)];

		expect(material).not.toContain('material-theme');
		expect(roles.length).toBeGreaterThan(30);
		expect(roles.map(([, value]) => value).filter((value) => !/^var\(--color-[\w-]+\)$/.test(value))).toEqual([]);
	});
});
