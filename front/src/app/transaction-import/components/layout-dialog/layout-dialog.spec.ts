import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { of, Subject } from 'rxjs';
import { buildAccount } from '../../../shared/accounts/account-fixture';
import { buildCategory } from '../../../shared/categories/category-fixture';
import { buildImportReading } from '../../testing/import-fixtures';
import { ImportLayoutInput } from '../../types/import-layout';
import { LayoutDialog, LayoutDialogData } from './layout-dialog';
import { isDisabled } from '../../../shared/button/testing/is-disabled';

const NUBANK = buildAccount({ id: 'conta-nubank', name: 'Nubank' });
const ITAU = buildAccount({ id: 'conta-itau', name: 'Itaú' });
const OUTROS = buildCategory({ id: 'outros', name: 'Outros' });
const MERCADO = buildCategory({ id: 'mercado', name: 'Mercado' });
const READING = buildImportReading();

describe('LayoutDialog', () => {
	let fixture: ComponentFixture<LayoutDialog>;
	let element: HTMLElement;
	let loader: HarnessLoader;
	let close: ReturnType<typeof vi.fn>;
	let saveRequest: ReturnType<typeof vi.fn>;
	let dialogRef: { close: typeof close; disableClose: boolean };
	let scrolled: Element[];

	// jsdom has no layout to scroll.
	beforeEach(() => {
		scrolled = [];
		Element.prototype.scrollIntoView = function () {
			scrolled.push(this);
		};
	});

	afterEach(() => {
		Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
	});

	async function render(overrides: Partial<LayoutDialogData> = {}) {
		close = vi.fn();
		saveRequest = vi.fn(() => of({}));
		dialogRef = { close, disableClose: false };
		const data: LayoutDialogData = {
			mode: 'new',
			name: '',
			accountId: null,
			categoryId: null,
			reading: READING,
			accounts: signal([NUBANK, ITAU]),
			categories: signal([OUTROS, MERCADO]),
			save: saveRequest as unknown as LayoutDialogData['save'],
			...overrides,
		};
		TestBed.configureTestingModule({
			providers: [
				{ provide: MatDialogRef, useValue: dialogRef },
				{ provide: MAT_DIALOG_DATA, useValue: data },
			],
		});
		fixture = TestBed.createComponent(LayoutDialog);
		element = fixture.nativeElement;
		loader = TestbedHarnessEnvironment.loader(fixture);
		await fixture.whenStable();
	}

	function title() {
		return element.querySelector('[mat-dialog-title]')?.textContent?.trim();
	}

	function field(label: string) {
		return loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
	}

	async function select(label: string) {
		return (await field(label)).getControl(MatSelectHarness) as Promise<MatSelectHarness>;
	}

	async function nameInput() {
		return (await field('Nome')).getControl(MatInputHarness) as Promise<MatInputHarness>;
	}

	async function typeName(value: string) {
		await (await nameInput()).setValue(value);
		await fixture.whenStable();
	}

	async function pick(label: string, text: string) {
		const control = await select(label);
		await control.open();
		await control.clickOptions({ text });
		await fixture.whenStable();
	}

	async function optionsOf(label: string) {
		const control = await select(label);
		await control.open();
		const texts = await Promise.all((await control.getOptions()).map((option) => option.getText()));
		await control.close();
		return texts;
	}

	async function save() {
		element.querySelector('form')!.dispatchEvent(new Event('submit'));
		await fixture.whenStable();
	}

	function actionButton(label: string) {
		return Array.from(element.querySelectorAll<HTMLButtonElement>('mat-dialog-actions button')).find(
			(button) => button.textContent?.trim() === label,
		)!;
	}

	function counter() {
		return element.querySelector('mat-hint')?.textContent?.trim();
	}

	describe('what would be lost by closing it', () => {
		const lost = () => fixture.componentInstance.unsaved.exist();

		it.each(['new', 'save', 'edit'] as const)(
			'should have nothing to lose when it opens, in the "%s" mode',
			async (mode) => {
				await render({ mode, name: 'Nubank', accountId: NUBANK.id });

				expect(lost()).toBe(false);
			},
		);

		it('should have the name typed, until it is undone', async () => {
			await render({ mode: 'edit', name: 'Nubank' });

			await typeName('Outro');
			expect(lost()).toBe(true);

			await typeName('Nubank');
			expect(lost()).toBe(false);
		});

		it('should have a default chosen', async () => {
			await render({ mode: 'edit', name: 'Nubank' });

			await pick('Conta padrão', 'Itaú');

			expect(lost()).toBe(true);
		});

		it('should have the definition changed, until it is undone', async () => {
			await render({ mode: 'edit', name: 'Nubank' });
			const checkbox = element.querySelector<HTMLInputElement>('app-reading-form mat-checkbox input')!;

			checkbox.click();
			await fixture.whenStable();
			expect(lost()).toBe(true);

			checkbox.click();
			await fixture.whenStable();
			expect(lost()).toBe(false);
		});

		it('should not have the character typed in "Outro" once the separator is back to what it was', async () => {
			await render({ mode: 'edit', name: 'Nubank' });

			await pick('Separador', 'Outro');
			const other = element.querySelector<HTMLInputElement>('input[formControlName="otherSeparator"]')!;
			other.value = '#';
			other.dispatchEvent(new Event('input'));
			await fixture.whenStable();
			expect(lost()).toBe(true);

			await pick('Separador', 'Ponto e vírgula');
			expect(lost()).toBe(false);
		});
	});

	describe.each([
		['new', 'Novo layout'],
		['save', 'Salvar layout'],
		['edit', 'Editar layout'],
	] as const)('in the "%s" mode', (mode, expectedTitle) => {
		beforeEach(() => render({ mode, name: mode === 'new' ? '' : 'Nubank' }));

		it('should be titled by the mode', () => {
			expect(title()).toBe(expectedTitle);
		});

		it('should have the name, the default account and the default category', () => {
			const labels = Array.from(element.querySelectorAll('.layout-fields mat-label')).map((label) =>
				label.textContent?.trim(),
			);
			expect(labels).toEqual(['Nome', 'Conta padrão', 'Categoria padrão']);
		});

		it('should limit the name to 100 characters and count them', async () => {
			const input = element.querySelector('input[formControlName="name"]')!;
			expect(input.getAttribute('maxlength')).toBe('100');

			await typeName('a'.repeat(100));
			expect(counter()).toBe('100/100');
		});

		it('should offer "Nenhuma" and every account and category', async () => {
			expect(await optionsOf('Conta padrão')).toEqual(['Nenhuma', 'Nubank', 'Itaú']);
			expect(await optionsOf('Categoria padrão')).toEqual(['Nenhuma', 'Outros', 'Mercado']);
		});

		it('should not save without a name', async () => {
			await typeName('');
			await save();

			expect(saveRequest).not.toHaveBeenCalled();
			expect(close).not.toHaveBeenCalled();
			expect(element.querySelector('mat-error')?.textContent).toBe('Informe um nome');
		});

		it('should not save a name of spaces only', async () => {
			await (await nameInput()).setValue('   ');
			await save();

			expect(saveRequest).not.toHaveBeenCalled();
			expect(element.querySelector('mat-error')?.textContent).toBe('Informe um nome');
		});

		it('should offer "Cancelar", which closes with nothing', () => {
			expect(actionButton('Cancelar').hasAttribute('mat-dialog-close')).toBe(true);
			expect(actionButton('Salvar').getAttribute('type')).toBe('submit');
		});
	});

	describe('layout', () => {
		it('should space the stacked fields so an error does not cover the next label', async () => {
			await render({ mode: 'edit', name: 'Nubank' });

			const container = element.querySelector('.layout-fields')!;
			expect(parseFloat(getComputedStyle(container).rowGap)).toBeGreaterThan(0);
		});
	});

	describe('"Novo layout" and "Salvar layout"', () => {
		it('should start "Novo layout" with an empty name and the defaults of the screen', async () => {
			await render({ mode: 'new', name: '', accountId: ITAU.id, categoryId: MERCADO.id });

			expect(await (await nameInput()).getValue()).toBe('');
			expect(counter()).toBe('0/100');
			expect(await (await select('Conta padrão')).getValueText()).toBe('Itaú');
			expect(await (await select('Categoria padrão')).getValueText()).toBe('Mercado');
		});

		it('should start "Novo layout" with "Nenhuma" when the screen has no defaults', async () => {
			await render({ mode: 'new', name: '', accountId: null, categoryId: null });

			expect(await (await select('Conta padrão')).getValueText()).toBe('Nenhuma');
			expect(await (await select('Categoria padrão')).getValueText()).toBe('Nenhuma');
		});

		it('should start "Salvar layout" with the name of the layout and the defaults of the screen', async () => {
			await render({ mode: 'save', name: 'Nubank', accountId: NUBANK.id, categoryId: OUTROS.id });

			expect(await (await nameInput()).getValue()).toBe('Nubank');
			expect(counter()).toBe('6/100');
			expect(await (await select('Conta padrão')).getValueText()).toBe('Nubank');
		});

		it.each(['new', 'save'] as const)('should not show the definition of the reading in the "%s" mode', async (mode) => {
			await render({ mode, name: 'Nubank' });

			expect(element.querySelector('app-reading-form')).toBeNull();
		});

		it('should save the name and the defaults with the reading as it came', async () => {
			await render({ mode: 'new', accountId: NUBANK.id, categoryId: OUTROS.id });
			await typeName('Nubank');
			await save();

			const expected: ImportLayoutInput = {
				name: 'Nubank',
				defaultAccountId: NUBANK.id,
				defaultCategoryId: OUTROS.id,
				reading: READING,
			};
			expect(saveRequest).toHaveBeenCalledWith(expected);
			expect(saveRequest.mock.calls[0][0].reading).toBe(READING);
		});

		it('should save "Nenhuma" as no default', async () => {
			await render({ mode: 'new', accountId: NUBANK.id, categoryId: OUTROS.id });
			await typeName('Nubank');
			await pick('Conta padrão', 'Nenhuma');
			await pick('Categoria padrão', 'Nenhuma');
			await save();

			expect(saveRequest).toHaveBeenCalledWith({
				name: 'Nubank',
				defaultAccountId: null,
				defaultCategoryId: null,
				reading: READING,
			});
		});

		it('should save the defaults picked', async () => {
			await render({ mode: 'save', name: 'Nubank', accountId: NUBANK.id, categoryId: OUTROS.id });
			await pick('Conta padrão', 'Itaú');
			await pick('Categoria padrão', 'Mercado');
			await save();

			expect(saveRequest).toHaveBeenCalledWith({
				name: 'Nubank',
				defaultAccountId: ITAU.id,
				defaultCategoryId: MERCADO.id,
				reading: READING,
			});
		});
	});

	describe('"Editar layout"', () => {
		beforeEach(() => render({ mode: 'edit', name: 'Nubank', accountId: NUBANK.id, categoryId: OUTROS.id }));

		it('should show the name, the defaults and the definition of the reading', async () => {
			expect(await (await nameInput()).getValue()).toBe('Nubank');
			expect(await (await select('Conta padrão')).getValueText()).toBe('Nubank');
			expect(await (await select('Categoria padrão')).getValueText()).toBe('Outros');
			expect(element.querySelector('app-reading-form')).not.toBeNull();
			expect(await (await select('Separador')).getValueText()).toBe('Ponto e vírgula');
			expect(await (await select('Coluna da data')).getValueText()).toBe('1');
		});

		it('should have no file and no preview', () => {
			expect(element.querySelector('input[type="file"]')).toBeNull();
			expect(element.querySelector('app-file-start, app-import-preview-table')).toBeNull();
		});

		it('should save the reading as it came when nothing in it changed', async () => {
			await save();

			expect(saveRequest).toHaveBeenCalledWith({
				name: 'Nubank',
				defaultAccountId: NUBANK.id,
				defaultCategoryId: OUTROS.id,
				reading: READING,
			});
		});

		it('should save the reading as edited', async () => {
			await pick('Separador', 'Vírgula');
			await pick('Formato do valor', '1,234.56');
			await save();

			expect(saveRequest).toHaveBeenCalledWith({
				name: 'Nubank',
				defaultAccountId: NUBANK.id,
				defaultCategoryId: OUTROS.id,
				reading: buildImportReading({
					delimitedText: { separator: ',', columnCount: 3 },
					fields: [
						{ position: 1, destination: 'date', dateFormat: 'dayMonthYear' },
						{ position: 2, destination: 'description' },
						{ position: 3, destination: 'value', valueFormat: 'dotDecimal' },
					],
				}),
			});
		});

		it('should not save while the definition is invalid, with the error in the field', async () => {
			await ((await (await field('Linhas a ignorar')).getControl(MatInputHarness)) as MatInputHarness).setValue('101');
			await fixture.whenStable();
			await save();

			expect(saveRequest).not.toHaveBeenCalled();
			expect(close).not.toHaveBeenCalled();
			expect(await (await field('Linhas a ignorar')).getTextErrors()).toEqual(['Informe de 0 a 100 linhas.']);
		});

		it('should save again once the definition is fixed', async () => {
			const lines = (await (await field('Linhas a ignorar')).getControl(MatInputHarness)) as MatInputHarness;
			await lines.setValue('101');
			await save();
			await lines.setValue('2');
			await save();

			expect(saveRequest).toHaveBeenCalledOnce();
			expect(saveRequest.mock.calls[0][0].reading.skippedLines).toBe(2);
		});
	});

	describe('the focus when "Salvar" is refused, as the field may be out of sight', () => {
		it('should go to the column of the description, emptied by another field (FR-042)', async () => {
			await render({ mode: 'edit', name: 'Nubank', reading: READING });
			await pick('Coluna do valor', '2');

			await save();

			expect(document.activeElement).toBe(await focusable('Coluna da descrição'));
		});

		it('should go to the first of the fields with an error', async () => {
			await render({ mode: 'edit', name: '', reading: READING });
			await pick('Coluna do valor', '2');

			await save();
			expect(document.activeElement).toBe(await focusable('Nome'));

			await typeName('Nubank');
			await save();
			expect(document.activeElement).toBe(await focusable('Coluna da descrição'));
		});

		async function focusable(label: string) {
			const control = await (await field(label)).getControl();
			return TestbedHarnessEnvironment.getNativeElement(await control!.host());
		}
	});

	describe('a default that is not in the lists, created since (FR-042)', () => {
		const accounts = signal([NUBANK, ITAU]);

		beforeEach(async () => {
			accounts.set([NUBANK, ITAU]);
			await render({ mode: 'edit', name: 'Itaú', accountId: 'nova', categoryId: 'nova-tambem', accounts });
		});

		it('should show nothing chosen and be saved as it was', async () => {
			expect(await (await select('Conta padrão')).getValueText()).toBe('');
			expect(await (await select('Categoria padrão')).getValueText()).toBe('');

			await save();

			expect(saveRequest).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ defaultAccountId: 'nova', defaultCategoryId: 'nova-tambem' }),
			);
		});

		it('should show its name once the lists read again bring it', async () => {
			accounts.set([NUBANK, ITAU, buildAccount({ id: 'nova', name: 'Conta nova' })]);
			await fixture.whenStable();

			expect(await (await select('Conta padrão')).getValueText()).toBe('Conta nova');
		});

		it('should give way to "Nenhuma" when that is chosen', async () => {
			await pick('Conta padrão', 'Nenhuma');

			await save();

			expect(saveRequest).toHaveBeenCalledExactlyOnceWith(
				expect.objectContaining({ defaultAccountId: null, defaultCategoryId: 'nova-tambem' }),
			);
		});
	});

	describe('waiting for the API', () => {
		let response: Subject<unknown>;

		beforeEach(async () => {
			await render({ mode: 'edit', name: 'Nubank', accountId: NUBANK.id, categoryId: OUTROS.id });
			response = new Subject();
			saveRequest.mockReturnValue(response);
			await save();
		});

		it('should send the layout and close only after the API accepts it, with what was sent', () => {
			expect(saveRequest).toHaveBeenCalledOnce();
			expect(close).not.toHaveBeenCalled();

			response.next({});

			expect(close).toHaveBeenCalledWith(saveRequest.mock.calls[0][0]);
		});

		it('should block "Salvar", "Cancelar", Esc and a click outside, with a spinner on "Salvar"', () => {
			expect(actionButton('Salvar').getAttribute('aria-disabled')).toBe('true');
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).not.toBeNull();
			expect(isDisabled(actionButton('Cancelar'))).toBe(true);
			expect(dialogRef.disableClose).toBe(true);
		});

		it('should lock the fields of the definition while waiting', async () => {
			expect(await (await select('Separador')).isDisabled()).toBe(true);
			expect(await (await nameInput()).isDisabled()).toBe(true);
			expect(await (await select('Conta padrão')).isDisabled()).toBe(true);
		});

		it('should not save again while waiting', async () => {
			await save();

			expect(saveRequest).toHaveBeenCalledOnce();
		});

		it('should stay open with what was typed when the API refuses, and save again', async () => {
			response.error(new Error('refused'));
			await fixture.whenStable();

			expect(close).not.toHaveBeenCalled();
			expect(await (await nameInput()).getValue()).toBe('Nubank');
			expect(actionButton('Salvar').getAttribute('aria-disabled')).toBeNull();
			expect(actionButton('Salvar').querySelector('mat-progress-spinner')).toBeNull();
			expect(isDisabled(actionButton('Cancelar'))).toBe(false);
			expect(dialogRef.disableClose).toBe(false);
			expect(await (await select('Separador')).isDisabled()).toBe(false);

			saveRequest.mockReturnValue(of({}));
			await save();

			expect(saveRequest).toHaveBeenCalledTimes(2);
			expect(close).toHaveBeenCalledOnce();
		});

		it('should give the focus back to a field of the definition when the API refuses', async () => {
			response.error(new Error('refused'));
			await fixture.whenStable();
			const control = (await (await field('Linhas a ignorar')).getControl(MatInputHarness))!;
			const skippedLines = TestbedHarnessEnvironment.getNativeElement(await control.host()) as HTMLInputElement;
			response = new Subject();
			saveRequest.mockReturnValue(response);
			skippedLines.focus();
			await save();
			expect(skippedLines.disabled).toBe(true);
			// The browser takes the focus of what is disabled; jsdom doesn't.
			const other = document.createElement('button');
			document.body.append(other);
			other.focus();
			other.remove();

			response.error(new Error('refused'));
			await fixture.whenStable();

			expect(document.activeElement).toBe(skippedLines);
		});
	});

	it('should go to "Nenhuma" when a default is gone from the lists read again, keeping the other (FR-073)', async () => {
		const accounts = signal([NUBANK, ITAU]);
		await render({ mode: 'edit', name: 'Itaú', accountId: ITAU.id, categoryId: MERCADO.id, accounts });
		await typeName('Itaú novo');

		accounts.set([NUBANK]);
		await fixture.whenStable();

		expect(await (await select('Conta padrão')).getValueText()).toBe('Nenhuma');
		expect(await (await select('Categoria padrão')).getValueText()).toBe('Mercado');
		expect(await (await nameInput()).getValue()).toBe('Itaú novo');
	});

	describe('the notice of a default that is gone (FR-073)', () => {
		async function notice(label: string) {
			return (await (await field(label)).getTextHints()).join();
		}

		async function dropItau(overrides: Partial<LayoutDialogData> = {}) {
			const accounts = signal([NUBANK, ITAU]);
			await render({ mode: 'edit', name: 'Itaú', accountId: ITAU.id, categoryId: MERCADO.id, accounts, ...overrides });
			expect(await notice('Conta padrão')).toBe('');
			accounts.set([NUBANK]);
			await fixture.whenStable();
		}

		it('should say in the field which account is gone, and only there', async () => {
			await dropItau();

			expect(await notice('Conta padrão')).toBe('"Itaú" foi excluída.');
			expect(await notice('Categoria padrão')).toBe('');
		});

		it('should say which category is gone, bringing its field into view', async () => {
			const categories = signal([OUTROS, MERCADO]);
			await render({ mode: 'edit', name: 'Itaú', accountId: ITAU.id, categoryId: MERCADO.id, categories });

			categories.set([OUTROS]);
			await fixture.whenStable();

			expect(await notice('Categoria padrão')).toBe('"Mercado" foi excluída.');
			expect(await notice('Conta padrão')).toBe('');
			expect(scrolled.map((item) => item.querySelector('mat-label')?.textContent)).toEqual(['Categoria padrão']);
		});

		it('should cut a long name', async () => {
			const long = buildAccount({ id: 'longa', name: 'a'.repeat(100) });
			const accounts = signal([NUBANK, long]);
			await render({ mode: 'edit', name: 'Itaú', accountId: long.id, accounts });

			accounts.set([NUBANK]);
			await fixture.whenStable();

			expect(await notice('Conta padrão')).toBe(`"${'a'.repeat(39)}…" foi excluída.`);
		});

		it('should leave once another account is chosen, and come back with "Nenhuma"', async () => {
			await dropItau();

			await pick('Conta padrão', 'Nubank');
			expect(await notice('Conta padrão')).toBe('');

			await pick('Conta padrão', 'Nenhuma');
			expect(await notice('Conta padrão')).toBe('"Itaú" foi excluída.');
		});

		it('should bring the field into view, without moving the focus', async () => {
			await dropItau();

			expect(scrolled.map((item) => item.querySelector('mat-label')?.textContent)).toEqual(['Conta padrão']);
			expect(element.contains(document.activeElement)).toBe(false);
		});

		it('should scroll nothing when the defaults are still there', async () => {
			const accounts = signal([NUBANK, ITAU]);
			await render({ mode: 'edit', name: 'Itaú', accountId: ITAU.id, accounts });

			accounts.set([ITAU]);
			await fixture.whenStable();

			expect(await notice('Conta padrão')).toBe('');
			expect(scrolled).toEqual([]);
		});
	});
});
