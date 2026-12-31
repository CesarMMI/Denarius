import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { initialReadingDraft, ReadingDraft } from '../../reading/reading-draft';
import { ReadingForm } from './reading-form';

@Component({
	imports: [ReadingForm],
	template: `<app-reading-form [(draft)]="draft" [disabled]="disabled()" />`,
})
class Host {
	readonly draft = signal<ReadingDraft>(initialReadingDraft());
	readonly disabled = signal(false);
}

describe('ReadingForm', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let element: HTMLElement;
	let loader: HarnessLoader;

	async function render(overrides: Partial<ReadingDraft> = {}) {
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		element = fixture.nativeElement;
		loader = TestbedHarnessEnvironment.loader(fixture);
		host.draft.set({ ...initialReadingDraft(), ...overrides });
		await fixture.whenStable();
	}

	function field(label: string) {
		return loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
	}

	async function select(label: string) {
		return (await field(label)).getControl(MatSelectHarness) as Promise<MatSelectHarness>;
	}

	async function input(label: string) {
		return (await field(label)).getControl(MatInputHarness) as Promise<MatInputHarness>;
	}

	function checkbox(label: string) {
		return loader.getHarness(MatCheckboxHarness.with({ label }));
	}

	async function pick(label: string, text: string) {
		const control = await select(label);
		await control.open();
		await control.clickOptions({ text });
		await fixture.whenStable();
	}

	async function type(label: string, value: string) {
		await (await input(label)).setValue(value);
		await fixture.whenStable();
	}

	async function errors(label: string) {
		return (await field(label)).getTextErrors();
	}

	async function optionsOf(label: string) {
		const control = await select(label);
		await control.open();
		const texts = await Promise.all((await control.getOptions()).map((option) => option.getText()));
		await control.close();
		return texts;
	}

	describe('layout', () => {
		it('should space the rows of fields so an error does not cover the next label', async () => {
			await render();

			const container = element.querySelector('.fields')!;
			expect(parseFloat(getComputedStyle(container).rowGap)).toBeGreaterThan(0);
		});
	});

	describe('showing the draft', () => {
		beforeEach(() => render());

		it('should show the first import values (FR-027)', async () => {
			expect(await (await select('Separador')).getValueText()).toBe('Ponto e vírgula');
			expect(await (await input('Linhas a ignorar')).getValue()).toBe('0');
			expect(await (await checkbox('O arquivo tem cabeçalho')).isChecked()).toBe(false);
			expect(await (await input('Número de colunas')).getValue()).toBe('3');
			expect(await (await select('Coluna da data')).getValueText()).toBe('1');
			expect(await (await select('Formato da data')).getValueText()).toBe('Dia/mês/ano');
			expect(await (await select('Coluna do valor')).getValueText()).toBe('3');
			expect(await (await select('Formato do valor')).getValueText()).toBe('1.234,56');
			expect(await (await select('Coluna da descrição')).getValueText()).toBe('2');
			expect(await (await checkbox('Inverter o sinal dos valores')).isChecked()).toBe(false);
		});

		it('should show the two numbers in the fixed-width font (FR-010)', () => {
			const numbers = Array.from(element.querySelectorAll('input[type="number"]'));

			expect(numbers.map((number) => number.classList.contains('figure'))).toEqual([true, true]);
		});

		it('should offer the separators, the date formats and the value formats', async () => {
			expect(await optionsOf('Separador')).toEqual(['Ponto e vírgula', 'Vírgula', 'Tabulação', 'Barra vertical', 'Outro']);
			expect(await optionsOf('Formato da data')).toEqual(['Dia/mês/ano', 'Mês/dia/ano', 'Ano/mês/dia']);
			expect(await optionsOf('Formato do valor')).toEqual(['1.234,56', '1,234.56']);
		});

		it('should offer the columns from 1 to the number of columns, with no "Nenhuma" for the description (FR-061)', async () => {
			expect(await optionsOf('Coluna da data')).toEqual(['1', '2', '3']);
			expect(await optionsOf('Coluna do valor')).toEqual(['1', '2', '3']);
			expect(await optionsOf('Coluna da descrição')).toEqual(['1', '2', '3']);
		});

		it('should offer more columns when the number of columns grows', async () => {
			await type('Número de colunas', '5');

			expect(await optionsOf('Coluna da data')).toEqual(['1', '2', '3', '4', '5']);
		});

		it('should show the description empty, and ask for it, when it has no column', async () => {
			host.draft.set({ ...initialReadingDraft(), descriptionColumn: null });
			await fixture.whenStable();

			expect(await (await select('Coluna da descrição')).getValueText()).toBe('');
			expect(await errors('Coluna da descrição')).toEqual(['Informe a coluna da descrição.']);
		});

		it('should follow a draft replaced from outside', async () => {
			host.draft.set({
				...initialReadingDraft(),
				separator: 'tab',
				skippedLines: 2,
				hasHeader: true,
				columnCount: 4,
				dateColumn: 2,
				dateFormat: 'yearMonthDay',
				valueColumn: 4,
				valueFormat: 'dotDecimal',
				descriptionColumn: 3,
				invertSign: true,
			});
			await fixture.whenStable();

			expect(await (await select('Separador')).getValueText()).toBe('Tabulação');
			expect(await (await input('Linhas a ignorar')).getValue()).toBe('2');
			expect(await (await checkbox('O arquivo tem cabeçalho')).isChecked()).toBe(true);
			expect(await (await input('Número de colunas')).getValue()).toBe('4');
			expect(await (await select('Coluna da data')).getValueText()).toBe('2');
			expect(await (await select('Formato da data')).getValueText()).toBe('Ano/mês/dia');
			expect(await (await select('Coluna do valor')).getValueText()).toBe('4');
			expect(await (await select('Formato do valor')).getValueText()).toBe('1,234.56');
			expect(await (await select('Coluna da descrição')).getValueText()).toBe('3');
			expect(await (await checkbox('Inverter o sinal dos valores')).isChecked()).toBe(true);
		});

		it('should be valid with no error shown', () => {
			expect(element.querySelectorAll('mat-error')).toHaveLength(0);
		});
	});

	describe('changing the draft', () => {
		beforeEach(() => render());

		it('should write the separator', async () => {
			await pick('Separador', 'Vírgula');
			expect(host.draft().separator).toBe('comma');

			await pick('Separador', 'Tabulação');
			expect(host.draft().separator).toBe('tab');
		});

		it('should write the skipped lines and the number of columns as numbers', async () => {
			await type('Linhas a ignorar', '2');
			await type('Número de colunas', '4');

			expect(host.draft().skippedLines).toBe(2);
			expect(host.draft().columnCount).toBe(4);
		});

		it('should write the check boxes', async () => {
			await (await checkbox('O arquivo tem cabeçalho')).check();
			await (await checkbox('Inverter o sinal dos valores')).check();

			expect(host.draft().hasHeader).toBe(true);
			expect(host.draft().invertSign).toBe(true);
		});

		it('should write the formats', async () => {
			await pick('Formato da data', 'Mês/dia/ano');
			await pick('Formato do valor', '1,234.56');

			expect(host.draft().dateFormat).toBe('monthDayYear');
			expect(host.draft().valueFormat).toBe('dotDecimal');
		});

		it('should keep the rest of the draft untouched', async () => {
			await pick('Separador', 'Vírgula');

			expect(host.draft()).toEqual({ ...initialReadingDraft(), separator: 'comma' });
		});

		it('should write the column of the description', async () => {
			await type('Número de colunas', '4');
			await pick('Coluna da descrição', '4');

			expect(host.draft().descriptionColumn).toBe(4);
			expect(host.draft().valueColumn).toBe(3);
		});
	});

	describe('the "Outro" separator', () => {
		beforeEach(() => render());

		it('should show the field of one character only with "Outro"', async () => {
			expect(
				await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: 'Caractere do separador' })),
			).toHaveLength(0);

			await pick('Separador', 'Outro');
			expect(
				await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: 'Caractere do separador' })),
			).toHaveLength(1);

			await pick('Separador', 'Vírgula');
			expect(
				await loader.getAllHarnesses(MatFormFieldHarness.with({ floatingLabelText: 'Caractere do separador' })),
			).toHaveLength(0);
		});

		it('should write the character typed and keep it for the draft', async () => {
			await pick('Separador', 'Outro');
			await type('Caractere do separador', '#');

			expect(host.draft().separator).toBe('other');
			expect(host.draft().otherSeparator).toBe('#');
			expect(await errors('Caractere do separador')).toEqual([]);
		});

		it('should ask for the separator while it is empty', async () => {
			await pick('Separador', 'Outro');

			expect(await errors('Caractere do separador')).toEqual(['Informe o separador.']);
		});

		it.each(['ab', 'a', '1', ' ', '"'])('should refuse "%s" as the separator', async (character) => {
			await pick('Separador', 'Outro');
			await type('Caractere do separador', character);

			expect(await errors('Caractere do separador')).toEqual([
				'O separador deve ser um só caractere, diferente de letra, algarismo, espaço, aspas e caracteres de controle.',
			]);
		});
	});

	describe('errors in the field', () => {
		beforeEach(() => render());

		it('should show the error of a field as soon as its value is wrong', async () => {
			await type('Linhas a ignorar', '101');
			await type('Número de colunas', '0');

			expect(await errors('Linhas a ignorar')).toEqual(['Informe de 0 a 100 linhas.']);
			expect(await errors('Número de colunas')).toEqual(['Informe de 3 a 100 colunas: data, valor e descrição.']);
			expect(await errors('Coluna da data')).toEqual([]);
		});

		it('should treat an empty number as missing', async () => {
			await type('Linhas a ignorar', '');

			expect(host.draft().skippedLines).toBeNull();
			expect(await errors('Linhas a ignorar')).toEqual(['Informe de 0 a 100 linhas.']);
		});

		it('should clear the error when the value is fixed', async () => {
			await type('Linhas a ignorar', '101');
			await type('Linhas a ignorar', '5');

			expect(await errors('Linhas a ignorar')).toEqual([]);
		});

		it('should flag a column beyond the number of columns', async () => {
			await type('Número de colunas', '4');
			await pick('Coluna do valor', '4');
			await type('Número de colunas', '3');

			expect(await errors('Coluna do valor')).toEqual(['A coluna deve ser de 1 a 3.']);
			expect(await errors('Coluna da data')).toEqual([]);
		});

		it('should ask for the number of columns and for the description of a layout of two columns (FR-067)', async () => {
			host.draft.set({ ...initialReadingDraft(), columnCount: 2, valueColumn: 2, descriptionColumn: null });
			await fixture.whenStable();
			expect(await errors('Número de colunas')).toEqual(['Informe de 3 a 100 colunas: data, valor e descrição.']);
			expect(await errors('Coluna da descrição')).toEqual(['Informe a coluna da descrição.']);

			await type('Número de colunas', '3');
			await pick('Coluna da descrição', '3');

			expect(element.querySelectorAll('mat-error')).toHaveLength(0);
			expect(host.draft()).toMatchObject({ columnCount: 3, dateColumn: 1, valueColumn: 2, descriptionColumn: 3 });
		});

		it('should show the errors of a draft that arrives invalid', async () => {
			host.draft.set({ ...initialReadingDraft(), skippedLines: 150, dateColumn: null });
			await fixture.whenStable();

			expect(await errors('Linhas a ignorar')).toEqual(['Informe de 0 a 100 linhas.']);
			expect(await errors('Coluna da data')).toEqual(['Informe a coluna da data.']);
		});
	});

	describe('swapping the role of a column', () => {
		beforeEach(() => render());

		it('should take the column from the date when the value gets it, and ask for the date column', async () => {
			await pick('Coluna do valor', '1');

			expect(host.draft().valueColumn).toBe(1);
			expect(host.draft().dateColumn).toBeNull();
			expect(await (await select('Coluna do valor')).getValueText()).toBe('1');
			expect(await errors('Coluna da data')).toEqual(['Informe a coluna da data.']);
			expect(await errors('Coluna do valor')).toEqual([]);
		});

		it('should take the column from the value when the date gets it, and ask for the value column', async () => {
			await pick('Coluna da data', '3');

			expect(host.draft().dateColumn).toBe(3);
			expect(host.draft().valueColumn).toBeNull();
			expect(await errors('Coluna do valor')).toEqual(['Informe a coluna do valor.']);
		});

		it('should take the column from the description when the value gets it, and ask for it (scenario 35)', async () => {
			await pick('Coluna do valor', '2');

			expect(host.draft().valueColumn).toBe(2);
			expect(host.draft().descriptionColumn).toBeNull();
			expect(await (await select('Coluna da descrição')).getValueText()).toBe('');
			expect(await errors('Coluna da descrição')).toEqual(['Informe a coluna da descrição.']);
			expect(await errors('Coluna do valor')).toEqual([]);
		});

		it('should take the column from the value when the description gets it', async () => {
			await pick('Coluna da descrição', '3');

			expect(host.draft().descriptionColumn).toBe(3);
			expect(host.draft().valueColumn).toBeNull();
			expect(await (await select('Coluna da descrição')).getValueText()).toBe('3');
		});

		it('should come back to a valid draft when the columns are put back', async () => {
			await pick('Coluna do valor', '2');
			await pick('Coluna do valor', '3');
			await pick('Coluna da descrição', '2');

			expect(host.draft()).toEqual(initialReadingDraft());
			expect(element.querySelectorAll('mat-error')).toHaveLength(0);
		});
	});

	describe('disabled', () => {
		it('should disable every field, and enable them again', async () => {
			await render();
			host.disabled.set(true);
			await fixture.whenStable();

			expect(await (await select('Separador')).isDisabled()).toBe(true);
			expect(await (await input('Linhas a ignorar')).isDisabled()).toBe(true);
			expect(await (await checkbox('O arquivo tem cabeçalho')).isDisabled()).toBe(true);
			expect(await (await select('Coluna da descrição')).isDisabled()).toBe(true);
			expect(await (await checkbox('Inverter o sinal dos valores')).isDisabled()).toBe(true);

			host.disabled.set(false);
			await fixture.whenStable();

			expect(await (await select('Separador')).isDisabled()).toBe(false);
			expect(await (await input('Linhas a ignorar')).isDisabled()).toBe(false);
		});
	});
});
