import { resourceFromSnapshots, ResourceSnapshot, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Account } from '../../../shared/accounts/account';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { Category } from '../../../shared/categories/category';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { PagedList } from '../../../shared/paging/paged-list';
import { buildImportLayout } from '../../testing/import-fixtures';
import { ImportLayout } from '../../types/import-layout';
import { LayoutsTable } from './layouts-table';

/** A page holding the layouts, out of a larger list. */
function page(items: ImportLayout[]): PagedList<ImportLayout> {
	return { items, total: items.length + 20 };
}

describe('LayoutsTable', () => {
	const nubankAccount = buildAccount({ id: 'conta-nubank', name: 'Nubank', color: '#8E24AA' });
	const itauAccount = buildAccount({ id: 'conta-itau', name: 'Itaú', color: '#F4511E' });
	const outros = buildCategory({ id: 'outros', name: 'Outros', color: '#1E88E5' });

	const nubank = buildImportLayout({
		id: 'nubank',
		name: 'Nubank',
		defaultAccountId: nubankAccount.id,
		defaultCategoryId: outros.id,
	});
	const itau = buildImportLayout({ id: 'itau', name: 'Itaú' });
	const orphan = buildImportLayout({
		id: 'orphan',
		name: 'Antigo',
		defaultAccountId: 'conta-excluida',
		defaultCategoryId: 'categoria-excluida',
	});

	let fixture: ComponentFixture<LayoutsTable>;
	let element: HTMLElement;
	let layouts: WritableSignal<ResourceSnapshot<PagedList<ImportLayout> | undefined>>;
	let accounts: WritableSignal<ResourceSnapshot<Account[] | undefined>>;
	let categories: WritableSignal<ResourceSnapshot<Category[] | undefined>>;

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideRouter([])] });
		layouts = signal({ status: 'resolved', value: page([nubank, itau, orphan]) });
		accounts = signal({ status: 'resolved', value: [nubankAccount, itauAccount] });
		categories = signal({ status: 'resolved', value: [outros] });

		fixture = TestBed.createComponent(LayoutsTable);
		element = fixture.nativeElement;
		fixture.componentRef.setInput('layouts', resourceFromSnapshots(layouts));
		fixture.componentRef.setInput('accounts', resourceFromSnapshots(accounts));
		fixture.componentRef.setInput('categories', resourceFromSnapshots(categories));
		await fixture.whenStable();
	});

	function headers() {
		return Array.from(element.querySelectorAll('th')).map((cell) => cell.textContent?.trim());
	}

	function cells(name: string) {
		return Array.from(element.querySelectorAll<HTMLElement>(`tr[mat-row] .mat-column-${name}`));
	}

	function column(name: string) {
		return cells(name).map((cell) => cell.textContent?.trim());
	}

	function noDataRow() {
		return element.querySelector('td[colspan]');
	}

	function tooltip(button: HTMLButtonElement) {
		return fixture.debugElement
			.queryAll(By.directive(MatTooltip))
			.find((el) => el.nativeElement === button)!
			.injector.get(MatTooltip).message;
	}

	function rowButton(row: number, label: 'Editar' | 'Excluir') {
		return element.querySelectorAll<HTMLButtonElement>(`tr[mat-row] button[aria-label="${label}"]`)[row];
	}

	it('should show the name, the default account and the default category, in this order', () => {
		expect(headers()).toEqual(['Nome', 'Conta padrão', 'Categoria padrão', '']);
	});

	it('should list the layouts in the order received', () => {
		expect(column('name')).toEqual(['Nubank', 'Itaú', 'Antigo']);
	});

	it('should show the default account and category as chips in their colors', () => {
		expect(column('account')).toEqual(['Nubank', '', '']);
		expect(column('category')).toEqual(['Outros', '', '']);
		expect(
			fixture.debugElement.queryAll(By.directive(MatChipColor)).map((chip) => chip.injector.get(MatChipColor).color()),
		).toEqual(['#8E24AA', '#1E88E5']);
	});

	it('should leave a default that is not in the lists empty', () => {
		expect(cells('account')[2].querySelector('mat-chip')).toBeNull();
		expect(cells('category')[2].querySelector('mat-chip')).toBeNull();
	});

	it('should show a name with markup as plain text', async () => {
		layouts.set({ status: 'resolved', value: page([buildImportLayout({ id: 'markup', name: '<b>teste</b>' })]) });
		await fixture.whenStable();

		expect(column('name')).toEqual(['<b>teste</b>']);
		expect(cells('name')[0].querySelector('b')).toBeNull();
	});

	it('should emit the layout to edit or delete', () => {
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(2, 'Editar').click();
		rowButton(1, 'Excluir').click();

		expect(edit).toHaveBeenCalledWith(orphan);
		expect(remove).toHaveBeenCalledWith(itau);
		expect(tooltip(rowButton(0, 'Editar'))).toBe('Editar');
		expect(tooltip(rowButton(0, 'Excluir'))).toBe('Excluir');
	});

	it('should block the row of a layout being deleted, with a spinner in "Excluir"', async () => {
		fixture.componentRef.setInput('deleting', new Set([itau.id]));
		await fixture.whenStable();
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(1, 'Excluir').click();
		rowButton(1, 'Editar').click();

		expect(rowButton(1, 'Excluir').getAttribute('aria-disabled')).toBe('true');
		expect(rowButton(1, 'Editar').getAttribute('aria-disabled')).toBe('true');
		expect(rowButton(1, 'Excluir').querySelector('mat-progress-spinner')).not.toBeNull();
		expect(remove).not.toHaveBeenCalled();
		expect(edit).not.toHaveBeenCalled();
		expect(rowButton(0, 'Excluir').getAttribute('aria-disabled')).toBeNull();
		expect(rowButton(2, 'Editar').getAttribute('aria-disabled')).toBeNull();
	});

	describe('without rows', () => {
		it('should show a spinner while any list loads', async () => {
			accounts.set({ status: 'loading', value: undefined });
			await fixture.whenStable();

			expect(column('name')).toEqual([]);
			expect(noDataRow()?.querySelector('mat-progress-spinner')).not.toBeNull();
		});

		it.each(['layouts', 'accounts', 'categories'] as const)('should say when the %s fail to load', async (list) => {
			const failure: ResourceSnapshot<never> = { status: 'error', error: new Error('Server Error') };
			if (list === 'layouts') layouts.set(failure);
			else if (list === 'accounts') accounts.set(failure);
			else categories.set(failure);
			await fixture.whenStable();

			expect(column('name')).toEqual([]);
			expect(noDataRow()?.textContent).toContain('Não foi possível carregar os layouts.');
		});

		it('should offer to try again when a list fails, and emit it', async () => {
			layouts.set({ status: 'error', error: new Error('Server Error') });
			await fixture.whenStable();
			const retry = vi.fn();
			fixture.componentInstance.retry.subscribe(retry);

			const button = Array.from(noDataRow()!.querySelectorAll('button')).find(
				(candidate) => candidate.textContent?.trim() === 'Tentar de novo',
			)!;
			button.click();

			expect(retry).toHaveBeenCalledOnce();
		});

		it('should say when there are no layouts, with a link to the import', async () => {
			layouts.set({ status: 'resolved', value: page([]) });
			await fixture.whenStable();

			expect(noDataRow()?.textContent?.trim()).toBe('Nenhum layout salvo. Crie um ao importar um arquivo.');
			expect(noDataRow()?.querySelector('a')?.getAttribute('href')).toBe('/transactions/import');
		});
	});
});
