import { registerLocaleData } from '@angular/common';
import { provideLocale } from '../../../core/providers/locale.providers';
import localePt from '@angular/common/locales/pt';
import { resourceFromSnapshots, ResourceSnapshot, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { MatChipColor } from '../../../shared/mat-chip-color/mat-chip-color';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { PagedList } from '../../../shared/paging/paged-list';
import { Account } from '../../../shared/accounts/account';
import { AccountsTable } from './accounts-table';

registerLocaleData(localePt);

/** A page holding the accounts, out of a larger list. */
function page(items: Account[]): PagedList<Account> {
	return { items, total: items.length + 20 };
}

describe('AccountsTable', () => {
	const corrente = buildAccount({
		id: 'corrente',
		name: 'Conta corrente',
		color: '#1E88E5',
		currentBalance: 1200.5,
		balance: -1842.55,
		monthBalance: -300,
		canDelete: false,
	});
	const carteira = buildAccount({ id: 'carteira', name: 'Carteira', color: '#F6BF26' });
	const poupanca = buildAccount({
		id: 'poupanca',
		name: 'Poupança',
		color: '#43A047',
		currentBalance: -10,
		balance: 8600,
		monthBalance: 100,
		canDelete: false,
	});

	let fixture: ComponentFixture<AccountsTable>;
	let element: HTMLElement;
	let accounts: WritableSignal<ResourceSnapshot<PagedList<Account> | undefined>>;

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale(), provideRouter([])] });
		accounts = signal({ status: 'resolved', value: page([corrente, carteira, poupanca]) });

		fixture = TestBed.createComponent(AccountsTable);
		element = fixture.nativeElement;
		fixture.componentRef.setInput('accounts', resourceFromSnapshots(accounts));
		fixture.componentRef.setInput('month', new Date(2026, 8, 1));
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
		return element.querySelector('td[colspan]')?.textContent?.trim();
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

	it('should show the name and the three balances, in this order', () => {
		expect(headers()).toEqual(['Nome', 'Saldo atual', 'Saldo no fim do mês', 'Movimento do mês', '']);
	});

	it('should list the accounts as chips in their colors', () => {
		expect(column('name')).toEqual(['Conta corrente', 'Carteira', 'Poupança']);
		expect(
			fixture.debugElement.queryAll(By.directive(MatChipColor)).map((chip) => chip.injector.get(MatChipColor).color()),
		).toEqual(['#1E88E5', '#F6BF26', '#43A047']);
	});

	it('should show the balances in BRL, the negative ones in red', () => {
		expect(column('currentBalance')[0]).toContain('1.200,50');
		expect(column('balance')[0]).toContain('1.842,55');
		expect(column('monthBalance')[2]).toContain('100,00');

		const negatives = (name: string) => cells(name).map((cell) => cell.classList.contains('negative'));
		expect(negatives('currentBalance')).toEqual([false, false, true]);
		expect(negatives('balance')).toEqual([true, false, false]);
		expect(negatives('monthBalance')).toEqual([true, false, false]);
	});

	it('should link the month movement to the transactions of the account in that month', async () => {
		const href = () => cells('monthBalance')[1].querySelector('a')!.getAttribute('href');
		expect(href()).toBe('/transactions?accountId=carteira&month=2026-09');

		fixture.componentRef.setInput('month', new Date(2027, 0, 1));
		await fixture.whenStable();
		expect(href()).toBe('/transactions?accountId=carteira&month=2027-01');
	});

	it('should show a name with markup as plain text in the chip', async () => {
		accounts.set({ status: 'resolved', value: page([buildAccount({ id: 'markup', name: '<b>teste</b>' })]) });
		await fixture.whenStable();

		const chip = element.querySelector('tr[mat-row] mat-chip')!;
		expect(chip.textContent?.trim()).toBe('<b>teste</b>');
		expect(chip.querySelector('b')).toBeNull();
	});

	it('should show a spinner while loading', async () => {
		accounts.set({ status: 'loading', value: undefined });
		await fixture.whenStable();

		expect(element.querySelector('td[colspan] mat-progress-spinner')).not.toBeNull();
	});

	it('should say when the accounts fail to load', async () => {
		accounts.set({ status: 'error', error: new Error('Server Error') });
		await fixture.whenStable();

		expect(column('name')).toEqual([]);
		expect(noDataRow()).toBe('Não foi possível carregar as contas.');
	});

	it('should say when there are no accounts', async () => {
		accounts.set({ status: 'resolved', value: page([]) });
		await fixture.whenStable();

		expect(noDataRow()).toBe('Nenhuma conta encontrada.');
	});

	it('should emit the account to edit or delete', () => {
		const edit = vi.fn();
		const remove = vi.fn();
		fixture.componentInstance.edit.subscribe(edit);
		fixture.componentInstance.delete.subscribe(remove);

		rowButton(2, 'Editar').click();
		rowButton(1, 'Excluir').click();

		expect(edit).toHaveBeenCalledWith(poupanca);
		expect(remove).toHaveBeenCalledWith(carteira);
	});

	it('should disable deleting an account with transactions and say why', () => {
		const remove = vi.fn();
		fixture.componentInstance.delete.subscribe(remove);
		const [withTransactions, withoutTransactions] = [rowButton(0, 'Excluir'), rowButton(1, 'Excluir')];

		withTransactions.click();

		expect(remove).not.toHaveBeenCalled();
		expect(withTransactions.getAttribute('aria-disabled')).toBe('true');
		expect(withoutTransactions.getAttribute('aria-disabled')).toBeNull();
		expect(tooltip(withTransactions)).toBe('Não é possível excluir uma conta com transações, mesmo que em outros meses.');
		expect(tooltip(withoutTransactions)).toBe('Excluir');
		expect(tooltip(rowButton(0, 'Editar'))).toBe('Editar');
	});

	it('should block the row of an account being deleted, with a spinner in "Excluir"', async () => {
		fixture.componentRef.setInput('deleting', new Set([carteira.id]));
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
		expect(rowButton(2, 'Editar').getAttribute('aria-disabled')).toBeNull();
	});
});
