import { signal } from '@angular/core';
import { initialReadingDraft, readingToDraft } from '../../reading/reading-draft';
import { buildImportLayout, buildImportReading } from '../../testing/import-fixtures';
import { ImportLayout } from '../../types/import-layout';
import { LayoutInUse, NEW_DEFINITION } from './layout-in-use';

const nubank = buildImportLayout({
	id: 'nubank',
	name: 'Nubank',
	defaultAccountId: 'conta-nubank',
	defaultCategoryId: 'outros',
	reading: buildImportReading({ invertSign: true }),
});
const itau = buildImportLayout({
	id: 'itau',
	name: 'Itaú',
	defaultAccountId: 'conta-itau',
	defaultCategoryId: 'mercado',
	reading: buildImportReading({ skippedLines: 2 }),
});
const noDefaults = buildImportLayout({ id: 'sem-padroes', name: 'Sem padrões' });

function setup(saved: ImportLayout[] | null = [nubank, itau, noDefaults]) {
	const layouts = signal(saved);
	const accounts = signal([{ id: 'conta-nubank' }, { id: 'conta-itau' }, { id: 'carteira' }]);
	const categories = signal([{ id: 'outros' }, { id: 'mercado' }, { id: 'lazer' }]);
	return { layouts, accounts, categories, inUse: new LayoutInUse({ layouts, accounts, categories }) };
}

/** The layout already chosen. */
function using(layout: ImportLayout) {
	const context = setup();
	context.inUse.choose(layout.id);
	return context;
}

describe('LayoutInUse', () => {
	describe('the choice', () => {
		it('should start with none while the layouts load and with layouts to choose from', () => {
			const { inUse, layouts } = setup(null);
			expect(inUse.choice()).toBeNull();

			layouts.set([nubank]);
			expect(inUse.choice()).toBeNull();
			expect(inUse.selected()).toBeNull();
		});

		it('should start in "Nova definição" without layouts', () => {
			const { inUse, layouts } = setup(null);
			layouts.set([]);
			expect(inUse.choice()).toBe(NEW_DEFINITION);
			expect(inUse.selected()).toBeNull();
		});

		it('should keep what was chosen when the layouts load again', () => {
			const { inUse, layouts } = using(nubank);
			layouts.set(null);
			expect(inUse.choice()).toBe('nubank');
			expect(inUse.selected()).toBeNull();

			layouts.set([itau, nubank]);
			expect(inUse.selected()).toBe(nubank);
		});

		it('should start with the initial definition, no account and no category', () => {
			const { inUse } = setup();
			expect(inUse.draft()).toEqual(initialReadingDraft());
			expect(inUse.accountId()).toBeNull();
			expect(inUse.categoryId()).toBeNull();
		});
	});

	describe('choosing (FR-030, FR-069)', () => {
		it('should take the definition, the account and the category of the layout', () => {
			const { inUse } = using(nubank);
			expect(inUse.selected()).toBe(nubank);
			expect(inUse.draft()).toEqual(readingToDraft(nubank.reading));
			expect(inUse.accountId()).toBe('conta-nubank');
			expect(inUse.categoryId()).toBe('outros');
		});

		it('should put the defaults of the new layout over what was chosen by hand', () => {
			const { inUse } = setup();
			inUse.accountId.set('carteira');
			inUse.categoryId.set('lazer');
			inUse.choose('itau');
			expect(inUse.accountId()).toBe('conta-itau');
			expect(inUse.categoryId()).toBe('mercado');
		});

		it.each([
			['a layout without defaults', noDefaults.id],
			['"Nova definição"', NEW_DEFINITION],
		])('should take the defaults of the previous layout off when going to %s', (_, choice) => {
			const { inUse } = using(nubank);
			inUse.choose(choice);
			expect(inUse.accountId()).toBeNull();
			expect(inUse.categoryId()).toBeNull();
		});

		it.each([
			['a layout without defaults', noDefaults.id],
			['"Nova definição"', NEW_DEFINITION],
		])('should keep what was chosen by hand in place of the defaults when going to %s', (_, choice) => {
			const { inUse } = using(nubank);
			inUse.accountId.set('carteira');
			inUse.categoryId.set('lazer');
			inUse.choose(choice);
			expect(inUse.accountId()).toBe('carteira');
			expect(inUse.categoryId()).toBe('lazer');
		});

		it('should look at the account and at the category apart', () => {
			const { inUse } = using(nubank);
			inUse.accountId.set('carteira');
			inUse.choose(noDefaults.id);
			expect(inUse.accountId()).toBe('carteira');
			expect(inUse.categoryId()).toBeNull();
		});

		it('should take a default that is no longer in the lists as none', () => {
			const { inUse, accounts, categories } = setup();
			accounts.set([{ id: 'carteira' }]);
			categories.set([{ id: 'lazer' }]);
			inUse.choose('nubank');
			expect(inUse.accountId()).toBeNull();
			expect(inUse.categoryId()).toBeNull();
		});

		it('should go back to the initial definition on "Nova definição"', () => {
			const { inUse } = using(nubank);
			inUse.choose(NEW_DEFINITION);
			expect(inUse.choice()).toBe(NEW_DEFINITION);
			expect(inUse.selected()).toBeNull();
			expect(inUse.draft()).toEqual(initialReadingDraft());
		});
	});

	describe('the reading', () => {
		it('should be what the API reads with, and null while the definition is invalid', () => {
			const { inUse } = using(nubank);
			expect(inUse.reading()).toEqual(nubank.reading);

			inUse.draft.update((draft) => ({ ...draft, descriptionColumn: null }));
			expect(inUse.reading()).toBeNull();
		});
	});

	describe('the hints of the empty fields (FR-030)', () => {
		it('should say what the layout does not give, only while the field is empty', () => {
			const { inUse } = using(noDefaults);
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([true, true]);

			inUse.accountId.set('carteira');
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([false, true]);
			inUse.categoryId.set('lazer');
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([false, false]);
		});

		it('should say so of a default that is no longer in the lists', () => {
			const { inUse, accounts } = setup();
			accounts.set([{ id: 'carteira' }]);
			inUse.choose('nubank');
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([true, false]);
		});

		it('should say nothing without a layout, nor of a layout that gives them', () => {
			const { inUse } = setup();
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([false, false]);
			inUse.choose(NEW_DEFINITION);
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([false, false]);
			inUse.choose('nubank');
			expect([inUse.lacksAccount(), inUse.lacksCategory()]).toEqual([false, false]);
		});
	});

	describe('what is not saved (FR-036, FR-039)', () => {
		it('should differ in nothing right after the layout is chosen', () => {
			const { inUse } = using(nubank);
			expect(inUse.differences()).toEqual([]);
			expect(inUse.definitionUnsaved()).toBe(false);
		});

		it('should name what differs, always in the same order', () => {
			const { inUse } = using(nubank);
			inUse.categoryId.set('lazer');
			expect(inUse.differences()).toEqual(['categoria']);
			inUse.accountId.set('carteira');
			expect(inUse.differences()).toEqual(['conta', 'categoria']);
			inUse.draft.update((draft) => ({ ...draft, invertSign: false }));
			expect(inUse.differences()).toEqual(['definição', 'conta', 'categoria']);
			expect(inUse.definitionUnsaved()).toBe(true);
		});

		it('should compare the values, so undoing by hand leaves nothing to save', () => {
			const { inUse } = using(nubank);
			inUse.draft.update((draft) => ({ ...draft, separator: 'other', otherSeparator: ';' }));
			expect(inUse.differences()).toEqual([]);
		});

		it('should count an invalid definition as changed', () => {
			const { inUse } = using(nubank);
			inUse.draft.update((draft) => ({ ...draft, valueColumn: null }));
			expect(inUse.differences()).toEqual(['definição']);
		});

		it('should take a default that is no longer in the lists as none', () => {
			const { inUse, accounts } = setup();
			accounts.set([{ id: 'carteira' }]);
			inUse.choose('nubank');
			expect(inUse.differences()).toEqual([]);
			inUse.accountId.set('carteira');
			expect(inUse.differences()).toEqual(['conta']);
		});

		it('should have "Nova definição" always as not saved, with nothing to compare', () => {
			const { inUse } = setup();
			expect(inUse.definitionUnsaved()).toBe(false);
			inUse.choose(NEW_DEFINITION);
			expect(inUse.definitionUnsaved()).toBe(true);
			expect(inUse.differences()).toEqual([]);
		});

		it('should compare with what was saved once the layouts load again', () => {
			const { inUse, layouts } = using(nubank);
			inUse.accountId.set('carteira');
			layouts.set([{ ...nubank, defaultAccountId: 'carteira' }, itau]);
			expect(inUse.differences()).toEqual([]);
		});
	});

	describe('going back to the layout (FR-036)', () => {
		it('should take the definition, the account and the category back', () => {
			const { inUse } = using(nubank);
			inUse.draft.update((draft) => ({ ...draft, invertSign: false, valueColumn: null }));
			inUse.accountId.set('carteira');
			inUse.categoryId.set('lazer');
			inUse.restore();
			expect(inUse.draft()).toEqual(readingToDraft(nubank.reading));
			expect(inUse.accountId()).toBe('conta-nubank');
			expect(inUse.categoryId()).toBe('outros');
			expect(inUse.differences()).toEqual([]);
		});

		it('should empty what the layout does not give', () => {
			const { inUse } = using(noDefaults);
			inUse.accountId.set('carteira');
			inUse.categoryId.set('lazer');
			inUse.restore();
			expect(inUse.accountId()).toBeNull();
			expect(inUse.categoryId()).toBeNull();
		});

		it('should change nothing without a layout', () => {
			const { inUse } = setup();
			inUse.choose(NEW_DEFINITION);
			inUse.draft.update((draft) => ({ ...draft, invertSign: true }));
			inUse.accountId.set('carteira');
			inUse.restore();
			expect(inUse.draft().invertSign).toBe(true);
			expect(inUse.accountId()).toBe('carteira');
		});
	});
});
