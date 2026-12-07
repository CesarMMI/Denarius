import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { HarnessLoader } from '@angular/cdk/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonToggleGroupHarness } from '@angular/material/button-toggle/testing';
import { MatFormFieldHarness } from '@angular/material/form-field/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { readImportFile, suggestMapping } from '../../parsing/import-file';
import { fakeFile, STATEMENT_CSV } from '../../testing/csv-fixtures';
import { ImportFile, ImportMapping } from '../../types/import';
import { ImportMappingComponent } from './import-mapping';

@Component({
	imports: [ImportMappingComponent],
	template: `<app-import-mapping [file]="file()" [(mapping)]="mapping" [disabled]="disabled()" />`,
})
class Host {
	readonly file = signal<ImportFile>(undefined as unknown as ImportFile);
	readonly mapping = signal<ImportMapping>(undefined as unknown as ImportMapping);
	readonly disabled = signal(false);
}

describe('ImportMappingComponent', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let loader: HarnessLoader;

	async function render(csv: string) {
		const result = await readImportFile(fakeFile(csv));
		if (!result.ok) throw new Error(result.message);
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		host.file.set(result.file);
		host.mapping.set(suggestMapping(result.file, result.file.suggestedHeader));
		loader = TestbedHarnessEnvironment.loader(fixture);
		await fixture.whenStable();
	}

	async function select(label: string) {
		const field = await loader.getHarness(MatFormFieldHarness.with({ floatingLabelText: label }));
		return (await field.getControl(MatSelectHarness))!;
	}

	async function optionTexts(label: string) {
		const field = await select(label);
		await field.open();
		const texts = await Promise.all((await field.getOptions()).map((option) => option.getText()));
		await field.close();
		return texts;
	}

	async function choose(label: string, text: string) {
		const field = await select(label);
		await field.clickOptions({ text });
	}

	describe('header', () => {
		beforeEach(() => render(STATEMENT_CSV));

		it('should offer the candidate lines with their line number and fields', async () => {
			expect(await optionTexts('Linha do cabeçalho')).toEqual([
				'Linha 1: Agência; 1234',
				'Linha 2: Conta; 56789-0',
				'Linha 3: Data; Histórico; Valor',
				'Linha 4: 04/11/2026; SALDO ANTERIOR; 1.500,00',
				'Linha 5: 05/11/2026; PADARIA SÃO JOÃO; -42,90',
			]);
		});

		it('should select the header the file suggests', async () => {
			expect(await (await select('Linha do cabeçalho')).getValueText()).toBe('Linha 3: Data; Histórico; Valor');
		});

		it('should read the columns again from the header chosen', async () => {
			await choose('Linha do cabeçalho', 'Linha 1: Agência; 1234');

			expect(host.mapping()).toEqual({
				headerIndex: 0,
				dateColumn: null,
				descriptionColumn: null,
				valueColumn: null,
				valueFormat: 'br',
			});
		});
	});

	describe('columns', () => {
		beforeEach(() => render(STATEMENT_CSV));

		it('should show the columns the file suggests', async () => {
			expect(await (await select('Coluna da data')).getValueText()).toBe('Data');
			expect(await (await select('Coluna da descrição')).getValueText()).toBe('Histórico');
			expect(await (await select('Coluna do valor')).getValueText()).toBe('Valor');
		});

		it('should offer the columns by their labels, and no description as an option', async () => {
			expect(await optionTexts('Coluna da data')).toEqual(['Data', 'Histórico', 'Valor']);
			expect(await optionTexts('Coluna da descrição')).toEqual(['Nenhuma', 'Data', 'Histórico', 'Valor']);
		});

		it('should label unnamed and repeated columns', async () => {
			await render('Data;;Valor;Valor\n05/11/2026;a;-1,00;-2,00');

			expect(await optionTexts('Coluna do valor')).toEqual(['Data', 'Coluna 2', 'Valor (coluna 3)', 'Valor (coluna 4)']);
		});

		it('should set the column chosen for the date', async () => {
			await render('Data;Histórico;Valor;Outra\n05/11/2026;a;-1,00;x');
			await choose('Coluna da data', 'Outra');

			expect(host.mapping().dateColumn).toBe(3);
			expect(host.mapping().valueColumn).toBe(2);
		});

		it('should leave the description without a column', async () => {
			await choose('Coluna da descrição', 'Nenhuma');

			expect(host.mapping().descriptionColumn).toBeNull();
		});

		it.each([
			['Coluna da data', 'Valor', 'valueColumn'],
			['Coluna do valor', 'Histórico', 'descriptionColumn'],
			['Coluna da descrição', 'Data', 'dateColumn'],
		] as const)('should take a column from its role when "%s" chooses "%s"', async (label, text, taken) => {
			await choose(label, text);

			expect(host.mapping()[taken]).toBeNull();
		});
	});

	describe('value format', () => {
		beforeEach(() => render(STATEMENT_CSV));

		it('should offer both formats and show the suggested one', async () => {
			const group = await loader.getHarness(
				MatButtonToggleGroupHarness.with({ selector: '[aria-label="Formato do valor"]' }),
			);
			const toggles = await group.getToggles();

			expect(await Promise.all(toggles.map((toggle) => toggle.getText()))).toEqual(['1.234,56', '1,234.56']);
			expect(await toggles[0].isChecked()).toBe(true);
		});

		it('should set the format chosen', async () => {
			const group = await loader.getHarness(
				MatButtonToggleGroupHarness.with({ selector: '[aria-label="Formato do valor"]' }),
			);

			await (await group.getToggles({ text: '1,234.56' }))[0].check();

			expect(host.mapping().valueFormat).toBe('us');
		});
	});

	it('should lock every field while disabled', async () => {
		await render(STATEMENT_CSV);
		host.disabled.set(true);
		await fixture.whenStable();

		const selects = await loader.getAllHarnesses(MatSelectHarness);
		const group = await loader.getHarness(MatButtonToggleGroupHarness);
		expect(selects).toHaveLength(4);
		expect(await Promise.all(selects.map((field) => field.isDisabled()))).toEqual([true, true, true, true]);
		expect(await group.isDisabled()).toBe(true);
	});
});
