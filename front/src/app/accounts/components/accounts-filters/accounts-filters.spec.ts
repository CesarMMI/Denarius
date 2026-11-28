import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { By } from '@angular/platform-browser';
import { provideLocale } from '../../../core/providers/locale.providers';
import { MonthField } from '../../../shared/date/components/month-field/month-field';
import { AccountFilters } from '../../types/account-filters';
import { AccountsFilters } from './accounts-filters';

@Component({
	imports: [AccountsFilters],
	template: `<app-accounts-filters [(filters)]="filters" />`,
})
class Host {
	readonly filters = signal<AccountFilters>({ name: '', withTransaction: '', balanceSign: '', month: null });
}

describe('AccountsFilters', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let loader: HarnessLoader;

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		loader = TestbedHarnessEnvironment.loader(fixture);
		await fixture.whenStable();
	});

	function field(label: string) {
		return loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
	}

	function clearButton(label: string) {
		return loader.getHarnessOrNull(MatButtonHarness.with({ selector: `[aria-label="${label}"]` }));
	}

	async function select(label: string) {
		return (await (await field(label)).getControl(MatSelectHarness))!;
	}

	async function name() {
		return (await (await field('Nome')).getControl(MatInputHarness))!;
	}

	it('should offer the name, the transactions, the balance sign and the month, which cannot be cleared', async () => {
		const labels = await Promise.all((await loader.getAllHarnesses(MatFormFieldHarness)).map((f) => f.getLabel()));
		expect(labels).toEqual(['Nome', 'Transações', 'Saldo no fim do mês', 'Mês']);

		host.filters.update((filters) => ({ ...filters, month: new Date(2026, 8, 1) }));
		await fixture.whenStable();
		expect(await clearButton('Limpar mês')).toBeNull();
	});

	it('should filter by the month picked', async () => {
		fixture.debugElement.query(By.directive(MonthField)).componentInstance.value.set(new Date(2026, 8, 1));
		await fixture.whenStable();

		expect(host.filters()).toEqual({ name: '', withTransaction: '', balanceSign: '', month: new Date(2026, 8, 1) });
	});

	it('should offer every option of the selects', async () => {
		const transactions = await select('Transações');
		await transactions.open();
		expect(await Promise.all((await transactions.getOptions()).map((o) => o.getText()))).toEqual([
			'Todas',
			'Com transações',
			'Sem transações',
		]);
		await transactions.close();

		const sign = await select('Saldo no fim do mês');
		await sign.open();
		expect(await Promise.all((await sign.getOptions()).map((o) => o.getText()))).toEqual([
			'Todos',
			'Positivo',
			'Negativo',
			'Zero',
		]);
	});

	it('should filter by the transactions and the balance sign chosen', async () => {
		await (await select('Transações')).clickOptions({ text: 'Com transações' });
		await (await select('Saldo no fim do mês')).clickOptions({ text: 'Negativo' });

		expect(host.filters()).toEqual({ name: '', withTransaction: true, balanceSign: 'negative', month: null });
	});

	it('should filter by the name after a pause in the typing', async () => {
		await (await name()).setValue('corr');
		expect(host.filters().name).toBe('');

		await new Promise((resolve) => setTimeout(resolve, 300));
		expect(host.filters().name).toBe('corr');
	});

	it('should filter by the name at once when leaving the field', async () => {
		const input = await name();
		await input.setValue('corr');
		await input.blur();

		expect(host.filters().name).toBe('corr');
	});

	it.each([
		['Limpar nome', 'name'],
		['Limpar transações', 'withTransaction'],
		['Limpar saldo no fim do mês', 'balanceSign'],
	] as const)('should only offer "%s" while the filter is set, and empty it', async (label, filter) => {
		expect(await clearButton(label)).toBeNull();

		const month = new Date(2026, 8, 1);
		const filters: AccountFilters = { name: 'corr', withTransaction: false, balanceSign: 'zero', month };
		host.filters.set(filters);
		await fixture.whenStable();
		await (await clearButton(label))!.click();

		expect(host.filters()).toEqual({ ...filters, [filter]: '' });
		expect(await clearButton(label)).toBeNull();
	});
});
