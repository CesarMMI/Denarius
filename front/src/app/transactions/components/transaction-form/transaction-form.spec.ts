import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideLocale } from '../../../core/providers/locale.providers';
import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatDatepicker } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatSelectHarness } from '@angular/material/select/testing';
import { By } from '@angular/platform-browser';
import { of, Subject } from 'rxjs';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { Account } from '../../../shared/accounts/account';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { Category } from '../../../shared/categories/category';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { buildTransaction } from '../../testing/transaction-fixture';
import { Transaction } from '../../types/transaction';
import { TransactionForm } from './transaction-form';
import { isDisabled } from '../../../shared/button/testing/is-disabled';

const MERCADO_ID = '3f2a1c4e-0000-4000-8000-0000000000a1';
const SALARIO_ID = '3f2a1c4e-0000-4000-8000-0000000000a2';
const PAGAMENTO_ID = '7b1d2e3f-0000-4000-8000-0000000000b2';
const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';
const POUPANCA_ID = '7c1d2e3f-0000-4000-8000-0000000000c2';

describe('TransactionForm', () => {
	const categories = [
		buildCategory({ id: MERCADO_ID, name: 'Mercado' }),
		buildCategory({ id: SALARIO_ID, name: 'Salário' }),
	];
	const accounts = [
		buildAccount({ id: CORRENTE_ID, name: 'Conta corrente' }),
		buildAccount({ id: POUPANCA_ID, name: 'Poupança' }),
	];
	const feira = buildTransaction({
		id: PAGAMENTO_ID,
		description: 'Feira da semana',
		categoryId: SALARIO_ID,
		accountId: POUPANCA_ID,
		value: -186.42,
		date: '2026-09-24',
	});

	let fixture: ComponentFixture<TransactionForm>;
	let element: HTMLElement;
	let close: ReturnType<typeof vi.fn>;
	let saveRequest: ReturnType<typeof vi.fn>;
	let categoryList: WritableSignal<Category[]>;
	let accountList: WritableSignal<Account[]>;
	let dialogRef: { close: typeof close; disableClose: boolean };

	async function render(
		transaction: Transaction | undefined,
		options: Category[] = categories,
		accountOptions: Account[] = accounts,
		accountId = '',
	) {
		close = vi.fn();
		saveRequest = vi.fn(() => of({}));
		dialogRef = { close, disableClose: false };
		categoryList = signal(options);
		accountList = signal(accountOptions);
		TestBed.configureTestingModule({
			providers: [
				provideLocale(),
				{ provide: MatDialogRef, useValue: dialogRef },
				{
					provide: MAT_DIALOG_DATA,
					useValue: { transaction, categories: categoryList, accounts: accountList, accountId, save: saveRequest },
				},
			],
		});
		fixture = TestBed.createComponent(TransactionForm);
		element = fixture.nativeElement;
		await fixture.whenStable();
	}

	function input(name: string) {
		return element.querySelector<HTMLInputElement>(`input[formControlName="${name}"]`)!;
	}

	async function type(name: string, value: string) {
		input(name).value = value;
		input(name).dispatchEvent(new Event('input'));
		await fixture.whenStable();
	}

	function sign() {
		return fixture.debugElement.query(By.directive(MatButtonToggleGroup)).injector.get(MatButtonToggleGroup);
	}

	async function setSign(label: 'Entrada' | 'Saída') {
		const toggle = Array.from(element.querySelectorAll<HTMLButtonElement>('mat-button-toggle button')).find(
			(b) => b.textContent?.trim() === label,
		);
		toggle!.click();
		await fixture.whenStable();
	}

	function select(label: string) {
		return Array.from(element.querySelectorAll('mat-form-field'))
			.find((field) => field.querySelector('mat-label')?.textContent === label)!
			.querySelector('mat-select')!;
	}

	function errors() {
		return Array.from(element.querySelectorAll('mat-error')).map((error) => error.textContent?.trim());
	}

	async function save() {
		element.querySelector('form')!.dispatchEvent(new Event('submit'));
		await fixture.whenStable();
	}

	describe('what would be lost by closing it', () => {
		const lost = () => fixture.componentInstance.unsaved.exist();

		it.each([
			['new', undefined],
			['edited', feira],
		])('should have nothing to lose when it opens, %s', async (_, edited) => {
			await render(edited);

			expect(lost()).toBe(false);
		});

		it.each(['value', 'date', 'description'])('should have the %s typed, until it is undone', async (name) => {
			await render(feira);
			const before = input(name).value;

			await type(name, name === 'description' ? 'Outra' : name === 'date' ? '02/01/2026' : '99,90');
			expect(lost()).toBe(true);

			await type(name, before);
			expect(lost()).toBe(false);
		});

		it('should compare the date by its day, because today starts with the time', async () => {
			await render(undefined);
			const today = input('date').value;

			await type('date', '02/01/2026');
			expect(lost()).toBe(true);

			await type('date', today);
			expect(lost()).toBe(false);
		});

		it('should have the kind chosen', async () => {
			await render(undefined);

			await setSign('Entrada');

			expect(lost()).toBe(true);
		});

		it.each(['categoryId', 'accountId'])('should have the %s chosen', async (name) => {
			await render(undefined);

			const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(
				MatSelectHarness.with({ selector: `[formControlName="${name}"]` }),
			);
			await select.open();
			await (await select.getOptions()).at(-1)!.click();

			expect(lost()).toBe(true);
		});
	});

	describe('creating', () => {
		beforeEach(() => render(undefined));

		it('should start as an empty expense in the first category, dated today', () => {
			expect(element.querySelector('[mat-dialog-title]')?.textContent?.trim()).toBe('Nova transação');
			expect(input('value').value).toBe('');
			expect(sign().value).toBe('out');
			expect(element.querySelector('mat-select')?.textContent).toContain('Mercado');
			expect(select('Conta').textContent).toContain('Conta corrente');
		});

		it('should show the value and the date in the fixed-width font (FR-010)', () => {
			expect(input('value').classList).toContain('figure');
			expect(input('date').classList).toContain('figure');
			expect(input('description').classList).not.toContain('figure');
		});

		it('should ask for the account right after the category', () => {
			expect(Array.from(element.querySelectorAll('mat-label')).map((label) => label.textContent?.trim())).toEqual([
				'Valor',
				'Data',
				'Categoria',
				'Conta',
				'Descrição',
			]);
		});

		it('should submit from the save button of the dialog actions', () => {
			const button = element.querySelector<HTMLButtonElement>('mat-dialog-actions button[type="submit"]')!;

			expect(button.getAttribute('form')).toBe(element.querySelector('form')!.id);
		});

		it('should not save without a valid value', async () => {
			await type('value', '12,345');
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(element.querySelector('mat-error')?.textContent).toBe('Informe um valor válido');
		});

		it('should save an expense as a negative value, with the day and the description without the spaces around it', async () => {
			await type('value', '12,50');
			await type('description', '  Pão  ');
			await save();

			expect(close).toHaveBeenCalledWith({
				description: 'Pão',
				categoryId: MERCADO_ID,
				accountId: CORRENTE_ID,
				value: -12.5,
				date: DateUtils.toApiDate(new Date()),
			});
		});

		it('should save an income as a positive value', async () => {
			await setSign('Entrada');
			await type('value', '8600');
			await type('description', 'Salário');
			await save();

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: 8600, description: 'Salário' }));
		});

		it('should close without a result when cancelled', () => {
			element.querySelector<HTMLButtonElement>('button[mat-dialog-close]')!.click();

			expect(close).toHaveBeenCalledOnce();
			expect(close.mock.calls[0][0]).toBeFalsy();
		});
	});

	describe('requiring the description (FR-045)', () => {
		beforeEach(async () => {
			await render(undefined);
			await type('value', '12,50');
		});

		const hint = () => element.querySelector('mat-hint')?.textContent?.trim();

		it.each([
			['empty', ''],
			['with only spaces', '   '],
			['with only no-break spaces', '\u00a0\u00a0'],
		])('should not save it %s, and say it in the field', async (_, description) => {
			await type('description', description);
			await save();

			expect(saveRequest).not.toHaveBeenCalled();
			expect(close).not.toHaveBeenCalled();
			expect(errors()).toEqual(['Informe uma descrição']);
		});

		it('should save once the description is typed (scenario 34)', async () => {
			await save();
			expect(errors()).toEqual(['Informe uma descrição']);

			await type('description', 'Pão');
			expect(errors()).toEqual([]);

			await save();
			expect(close).toHaveBeenCalledWith(expect.objectContaining({ description: 'Pão' }));
		});

		it('should mark the field as required, like the others', () => {
			expect(input('description').required).toBe(true);
		});

		it('should show the error only after the field is left, in the place of the counter', async () => {
			expect(errors()).toEqual([]);
			expect(hint()).toBe('0/255');

			input('description').dispatchEvent(new Event('blur'));
			await fixture.whenStable();

			expect(errors()).toEqual(['Informe uma descrição']);
			expect(hint()).toBeUndefined();
		});
	});

	describe('validating', () => {
		beforeEach(async () => {
			await render(undefined);
			await type('description', 'Pão');
		});

		it('should not save without a date', async () => {
			await type('value', '12,50');
			await type('date', '');
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(errors()).toEqual(['Informe uma data válida']);
		});

		it.each(['0', '0,00', '00.0', '0,0'])('should not save a zero value: %s', async (value) => {
			await type('value', value);
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(saveRequest).not.toHaveBeenCalled();
			expect(errors()).toEqual(['Informe um valor válido']);
		});

		it('should save a value of one cent', async () => {
			await type('value', '0,01');
			await save();

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: -0.01 }));
		});

		it.each(['8.600,00', '-12'])('should not save the value %s', async (value) => {
			await type('value', value);
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(errors()).toEqual(['Informe um valor válido']);
		});

		it.each(['99999999999999,99', '12345678901234,56', '10000000000000', '999999999999999,99', '00000000000001'])(
			'should not save a value with more than 13 integer digits: %s',
			async (value) => {
				await type('value', value);
				await save();

				expect(close).not.toHaveBeenCalled();
				expect(errors()).toEqual(['Informe um valor válido']);
			},
		);

		it('should save the largest value with 13 integer digits exactly', async () => {
			await type('value', '9999999999999,99');
			await save();

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: -9999999999999.99 }));
			expect(JSON.stringify(close.mock.calls[0][0].value)).toBe('-9999999999999.99');
		});

		it('should save a value with a decimal point', async () => {
			await type('value', '12.50');
			await save();

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: -12.5 }));
		});

		it('should limit the description to 255 characters and count them', async () => {
			const hint = () => element.querySelector('mat-hint')?.textContent?.trim();
			expect(input('description').getAttribute('maxlength')).toBe('255');

			await type('description', 'Pão ');
			expect(hint()).toBe('4/255');

			await type('description', 'a'.repeat(255));
			expect(hint()).toBe('255/255');
		});
	});

	it('should not save without a category', async () => {
		await render(undefined, []);

		await type('value', '12,50');
		await type('description', 'Pão');
		await save();

		expect(close).not.toHaveBeenCalled();
		expect(errors()).toEqual(['Escolha uma categoria']);
	});

	it('should not save without an account', async () => {
		await render(undefined, categories, []);

		await type('value', '12,50');
		await type('description', 'Pão');
		await save();

		expect(close).not.toHaveBeenCalled();
		expect(errors()).toEqual(['Escolha uma conta']);
	});

	it('should start a new transaction in the account of the filter in use', async () => {
		await render(undefined, categories, accounts, POUPANCA_ID);

		expect(select('Conta').textContent).toContain('Poupança');
		await type('value', '12,50');
		await type('description', 'Pão');
		await save();
		expect(close).toHaveBeenCalledWith(expect.objectContaining({ accountId: POUPANCA_ID }));
	});

	it('should start in the first account when the account of the filter is not among them', async () => {
		await render(undefined, categories, accounts, '7c1d2e3f-0000-4000-8000-0000000000ff');

		expect(select('Conta').textContent).toContain('Conta corrente');
	});

	it('should show the account names as plain text', async () => {
		await render(undefined, categories, [buildAccount({ id: CORRENTE_ID, name: '<b>teste</b>' })]);

		const trigger = select('Conta').querySelector('.mat-mdc-select-value')!;
		expect(trigger.textContent).toContain('<b>teste</b>');
		expect(trigger.querySelector('b')).toBeNull();
	});

	it('should show the category names as plain text', async () => {
		await render(undefined, [buildCategory({ id: MERCADO_ID, name: '<b>teste</b>' })]);

		const trigger = element.querySelector('mat-select .mat-mdc-select-value')!;
		expect(trigger.textContent).toContain('<b>teste</b>');
		expect(trigger.querySelector('b')).toBeNull();

		await (await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness)).open();
		const options = Array.from(document.querySelectorAll('mat-option'));
		expect(options.map((option) => option.textContent?.trim())).toEqual(['<b>teste</b>']);
		expect(options.some((option) => option.querySelector('b'))).toBe(false);
	});

	describe('typing the date', () => {
		beforeEach(async () => {
			await render(undefined);
			await type('description', 'Pão');
		});

		it.each([
			['05/10/2026', '2026-10-05'],
			['5/9/2026', '2026-09-05'],
		])('should save a typed date as day/month/year: %s', async (typed, date) => {
			await type('value', '12,50');
			await type('date', typed);
			await save();

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ date }));
		});

		it('should show the typed date unchanged after leaving the field', async () => {
			await type('date', '5/9/2026');
			input('date').dispatchEvent(new Event('blur'));
			await fixture.whenStable();

			expect(input('date').value).toBe('05/09/2026');
		});

		it.each(['02/30/2026', '2026-09-24', '05/10/26'])('should not save the date %s', async (typed) => {
			await type('value', '12,50');
			await type('date', typed);
			await save();

			expect(close).not.toHaveBeenCalled();
			expect(errors()).toEqual(['Informe uma data válida']);
		});
	});

	describe('editing', () => {
		it('should prefill the transaction', async () => {
			await render(feira);

			expect(element.querySelector('[mat-dialog-title]')?.textContent?.trim()).toBe('Editar transação');
			expect(input('value').value).toBe('186,42');
			expect(input('description').value).toBe('Feira da semana');
			expect(sign().value).toBe('out');
			expect(element.querySelector('mat-select')?.textContent).toContain('Salário');
			expect(select('Conta').textContent).toContain('Poupança');
		});

		it('should keep the account of the transaction, even with another account in the filter', async () => {
			await render(feira, categories, accounts, CORRENTE_ID);

			expect(select('Conta').textContent).toContain('Poupança');
		});

		it('should save the changes keeping the calendar day', async () => {
			await render(feira);

			await setSign('Entrada');
			await type('value', '200');
			await save();

			expect(close).toHaveBeenCalledWith({
				description: 'Feira da semana',
				categoryId: SALARIO_ID,
				accountId: POUPANCA_ID,
				value: 200,
				date: '2026-09-24',
			});
		});

		it('should prefill a value of thousands that can be saved as is', async () => {
			await render({ ...feira, value: 8600 });

			expect(input('value').value).toBe('8600,00');
			expect(sign().value).toBe('in');

			await save();
			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: 8600 }));
		});

		it('should not save when the description is erased (scenario 35)', async () => {
			await render(feira);

			await type('description', '');
			await save();

			expect(saveRequest).not.toHaveBeenCalled();
			expect(close).not.toHaveBeenCalled();
			expect(errors()).toEqual(['Informe uma descrição']);
		});

		describe.each(['America/Sao_Paulo', 'UTC', 'Asia/Tokyo'])('in the time zone %s (SC-016)', (zone) => {
			beforeEach(() => vi.stubEnv('TZ', zone));
			afterEach(() => vi.unstubAllEnvs());

			it.each(['2026-09-24', '2026-09-24T00:00:00Z'])('should show and send the day of %s', async (date) => {
				await render({ ...feira, date });
				expect(input('date').value).toBe('24/09/2026');

				await save();
				expect(close).toHaveBeenCalledWith(expect.objectContaining({ date: '2026-09-24' }));
			});
		});
	});

	it('should name the date calendar controls in Portuguese', async () => {
		await render(feira);
		const toggle = element.querySelector<HTMLButtonElement>('mat-datepicker-toggle button')!;
		expect(toggle.getAttribute('aria-label')).toBe('Abrir calendário');

		const picker: MatDatepicker<Date> = fixture.debugElement.query(By.directive(MatDatepicker)).componentInstance;
		picker.open();
		await fixture.whenStable();

		const calendarButton = (selector: string) =>
			document.querySelector<HTMLButtonElement>(`.mat-datepicker-content ${selector}`)!;
		expect(calendarButton('.mat-calendar-period-button').getAttribute('aria-label')).toBe('Escolher mês e ano');
		expect(calendarButton('.mat-calendar-previous-button').getAttribute('aria-label')).toBe('Mês anterior');
		expect(calendarButton('.mat-calendar-next-button').getAttribute('aria-label')).toBe('Próximo mês');
		expect(calendarButton('.mat-datepicker-close-button').textContent?.trim()).toBe('Fechar calendário');

		picker.close();
		await fixture.whenStable();
	});

	describe('waiting for the API', () => {
		let response: Subject<unknown>;

		beforeEach(async () => {
			await render(undefined);
			response = new Subject();
			saveRequest.mockReturnValue(response);
			await type('value', '12,50');
			await type('description', 'Pão');
			await save();
		});

		function actionButton(label: string) {
			return Array.from(element.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find(
				(button) => button.textContent?.trim() === label,
			)!;
		}

		it('should send the transaction and close only after the API accepts it', () => {
			expect(saveRequest).toHaveBeenCalledWith(expect.objectContaining({ value: -12.5 }));
			expect(close).not.toHaveBeenCalled();

			response.next({});

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: -12.5 }));
		});

		it('should block "Salvar", "Cancelar", Esc and a click outside, with a spinner on "Salvar"', () => {
			expect(actionButton('Salvar').getAttribute('aria-disabled')).toBe('true');
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(isDisabled(actionButton('Cancelar'))).toBe(true);
			expect(dialogRef.disableClose).toBe(true);
		});

		it('should lock every field while waiting', () => {
			expect(input('value').disabled).toBe(true);
			expect(input('date').disabled).toBe(true);
			expect(input('description').disabled).toBe(true);
			expect(element.querySelector<HTMLButtonElement>('mat-datepicker-toggle button')!.disabled).toBe(true);
			const selects = Array.from(element.querySelectorAll('mat-select'));
			expect(selects.map((select) => select.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
			const types = Array.from(element.querySelectorAll<HTMLButtonElement>('mat-button-toggle button'));
			expect(types.map((type) => type.disabled)).toEqual([true, true]);
		});

		it('should not save again while waiting', async () => {
			await save();

			expect(saveRequest).toHaveBeenCalledOnce();
		});

		it('should stay open with what was typed when the API refuses, and save again', async () => {
			response.error(new Error('refused'));
			await fixture.whenStable();

			expect(close).not.toHaveBeenCalled();
			expect(input('value').value).toBe('12,50');
			expect(actionButton('Salvar').getAttribute('aria-disabled')).toBeNull();
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).toBeNull();
			expect(isDisabled(actionButton('Cancelar'))).toBe(false);
			expect(dialogRef.disableClose).toBe(false);
			expect(input('value').disabled).toBe(false);

			saveRequest.mockReturnValue(of({}));
			await save();

			expect(close).toHaveBeenCalledWith(expect.objectContaining({ value: -12.5 }));
		});
	});

	describe('when the lists are read again (FR-053)', () => {
		function select(name: string) {
			return TestbedHarnessEnvironment.loader(fixture).getHarness(
				MatSelectHarness.with({ selector: `[formControlName="${name}"]` }),
			);
		}

		function error(name: string) {
			return element
				.querySelector(`mat-select[formControlName="${name}"]`)!
				.closest('mat-form-field')!
				.querySelector('mat-error')
				?.textContent?.trim();
		}

		it.each([
			['categoryId', 'Escolha uma categoria', ['Mercado'], () => categoryList.set([categories[0]])],
			['accountId', 'Escolha uma conta', ['Conta corrente'], () => accountList.set([accounts[0]])],
		])('should empty %s when what was chosen is gone, asking for another', async (name, message, left, readAgain) => {
			await render(feira);
			expect(error(name)).toBeUndefined();

			readAgain();
			await fixture.whenStable();

			const field = await select(name);
			expect(await field.getValueText()).toBe('');
			expect(error(name)).toBe(message);
			await field.open();
			expect(await Promise.all((await field.getOptions()).map((option) => option.getText()))).toEqual(left);
			element.querySelector('form')!.dispatchEvent(new Event('submit'));
			expect(saveRequest).not.toHaveBeenCalled();
		});

		it('should keep what was chosen and is still there', async () => {
			await render(feira);

			categoryList.set([categories[1]]);
			accountList.set([accounts[1]]);
			await fixture.whenStable();

			expect(await (await select('categoryId')).getValueText()).toBe('Salário');
			expect(await (await select('accountId')).getValueText()).toBe('Poupança');
		});
	});
});
