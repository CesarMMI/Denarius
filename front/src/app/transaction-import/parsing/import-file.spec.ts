import {
	COMMA_CSV,
	fakeFile,
	QUOTED_CSV,
	STATEMENT_CSV,
	statementWithRows,
	utf8Bytes,
	windows1252Bytes,
} from '../testing/csv-fixtures';
import { ImportFile, ImportMapping } from '../types/import';
import { buildRows, readImportFile, suggestMapping } from './import-file';

async function readOk(content: string | Uint8Array): Promise<ImportFile> {
	const result = await readImportFile(fakeFile(content));
	if (!result.ok) throw new Error(`Refused: ${result.message}`);
	return result.file;
}

async function refusal(content: string | Uint8Array): Promise<string> {
	const result = await readImportFile(fakeFile(content));
	return result.ok ? 'not refused' : result.message;
}

const MAPPING: ImportMapping = {
	headerIndex: 0,
	dateColumn: 0,
	descriptionColumn: 1,
	valueColumn: 2,
	valueFormat: 'br',
};

/** Reads the rows of `Data;Descrição;Valor` lines (the header is the first record). */
async function rowsOf(...lines: string[]) {
	const file = await readOk(['Data;Descrição;Valor', ...lines].join('\n'));
	return buildRows(file, MAPPING);
}

describe('readImportFile', () => {
	describe('refusals, in order', () => {
		it('should refuse a file over 5 MB before reading it', async () => {
			const arrayBuffer = vi.fn();
			const result = await readImportFile({ size: 5 * 1024 * 1024 + 1, arrayBuffer });
			expect(result).toEqual({ ok: false, message: 'O arquivo passa de 5 MB.' });
			expect(arrayBuffer).not.toHaveBeenCalled();
		});

		it('should take a file of exactly 5 MB', async () => {
			const result = await readImportFile({ ...fakeFile(STATEMENT_CSV), size: 5 * 1024 * 1024 });
			expect(result.ok).toBe(true);
		});

		it('should say the size before the unreadable content', async () => {
			const result = await readImportFile({
				size: 6 * 1024 * 1024,
				arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)),
			});
			expect(result).toEqual({ ok: false, message: 'O arquivo passa de 5 MB.' });
		});

		it.each([
			['a spreadsheet', Uint8Array.of(0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00)],
			['a null character', Uint8Array.of(0x61, 0x3b, 0x62, 0x00)],
		])('should refuse %s as not readable, before looking at the columns', async (_, bytes) => {
			expect(await refusal(bytes)).toBe('Não foi possível ler o arquivo. Escolha um arquivo CSV.');
		});

		it('should refuse a file with no line of two columns, before looking at the quotes', async () => {
			const message = 'O arquivo precisa ter ao menos duas colunas, a data e o valor.';
			expect(await refusal('')).toBe(message);
			expect(await refusal('só uma coluna\noutra linha\n')).toBe(message);
			expect(await refusal('"abc\ndef')).toBe(message);
		});

		it('should refuse unclosed quotes, saying the line where they open', async () => {
			expect(await refusal('Data;Valor\n05/11/2026;"x\n06/11/2026;-1,00\n')).toBe(
				'O arquivo tem aspas sem fechamento na linha 2.',
			);
		});

		it('should refuse unclosed quotes before saying there are no transactions', async () => {
			expect(await refusal('Data;"Valor\n')).toBe('O arquivo tem aspas sem fechamento na linha 1.');
		});

		it.each([['Data;Valor\n'], ['Data;Valor'], ['x;y\n\n;;;\n  \n']])(
			'should refuse a file with no data lines: %j',
			async (content) => {
				expect(await refusal(content)).toBe('O arquivo não tem transações.');
			},
		);

		it('should refuse more than 2,000 data lines', async () => {
			expect(await refusal(statementWithRows(2001))).toBe(
				'O arquivo tem mais de 2.000 transações. Exporte um período menor.',
			);
		});
	});

	describe('limits', () => {
		it.each([1, 2000])('should take %s data line(s)', async (count) => {
			const file = await readOk(statementWithRows(count));
			expect(buildRows(file, suggestMapping(file, file.suggestedHeader))).toHaveLength(count);
		});

		it('should not count blank lines or lines of only separators', async () => {
			const noise = `${'\n'.repeat(100)}${';;;\n'.repeat(50)}`;
			const file = await readOk(`${statementWithRows(2000)}\n${noise}`);
			expect(file.records).toHaveLength(2001);
		});

		it('should not count the lines before the header', async () => {
			const preamble = 'Informação;x\n'.repeat(15);
			const file = await readOk(`${preamble}${statementWithRows(2000)}`);
			expect(file.records).toHaveLength(2016);
			expect(file.suggestedHeader).toBe(15);
		});

		it('should only offer as header a line that leaves 1 to 2,000 data lines', async () => {
			const file = await readOk(`x;y\n${statementWithRows(2000)}`);
			expect(file.headerCandidates).not.toContain(0);
			expect(file.headerCandidates).toContain(1);
			expect(file.suggestedHeader).toBe(1);
		});

		it('should not offer as header the last line, which leaves no data line', async () => {
			const file = await readOk(STATEMENT_CSV);
			expect(file.headerCandidates).not.toContain(file.records.length - 1);
		});
	});

	describe('encoding', () => {
		it('should give the same accents in UTF-8, UTF-8 with BOM and Windows-1252', async () => {
			const utf8 = await readOk(utf8Bytes(STATEMENT_CSV));
			const withBom = await readOk(utf8Bytes(STATEMENT_CSV, true));
			const legacy = await readOk(windows1252Bytes(STATEMENT_CSV));
			expect(withBom).toEqual(utf8);
			expect(legacy).toEqual(utf8);
			expect(utf8.records[4].fields).toEqual(['05/11/2026', 'PADARIA SÃO JOÃO', '-42,90']);
			expect(utf8.records[1].fields[0]).toBe('Conta');
			expect(utf8.records[0].fields[0]).toBe('Agência');
		});
	});

	it('should read the statement of the spec', async () => {
		const file = await readOk(STATEMENT_CSV);
		expect(file.separator).toBe(';');
		expect(file.suggestedHeader).toBe(2);
		expect(file.records[file.suggestedHeader].line).toBe(3);
		expect(file.headerCandidates).toEqual([0, 1, 2, 3, 4]);
	});

	it('should read the same file again, with the same result', async () => {
		expect(await readOk(STATEMENT_CSV)).toEqual(await readOk(STATEMENT_CSV));
	});
});

describe('suggestMapping', () => {
	it('should suggest the columns by their names and the format "1.234,56"', async () => {
		const file = await readOk(STATEMENT_CSV);
		expect(suggestMapping(file, file.suggestedHeader)).toEqual({
			headerIndex: 2,
			dateColumn: 0,
			descriptionColumn: 1,
			valueColumn: 2,
			valueFormat: 'br',
		});
	});

	it('should suggest the format "1,234.56" when only it fits the values', async () => {
		const file = await readOk(COMMA_CSV);
		expect(suggestMapping(file, file.suggestedHeader)).toEqual({
			headerIndex: 0,
			dateColumn: 0,
			descriptionColumn: 1,
			valueColumn: 2,
			valueFormat: 'us',
		});
	});

	it('should leave unset what no name suggests, and suggest "1.234,56" without a value column', async () => {
		const file = await readOk('Coluna A;Coluna B\n05/11/2026;-1.00\n');
		expect(suggestMapping(file, 0)).toEqual({
			headerIndex: 0,
			dateColumn: null,
			descriptionColumn: null,
			valueColumn: null,
			valueFormat: 'br',
		});
	});

	it('should suggest from the header that was picked', async () => {
		const file = await readOk('A;B\nValor;Data\n-1,00;05/11/2026\n');
		expect(suggestMapping(file, 0)).toMatchObject({ headerIndex: 0, dateColumn: null, valueColumn: null });
		expect(suggestMapping(file, 1)).toMatchObject({ headerIndex: 1, dateColumn: 1, valueColumn: 0 });
	});
});

describe('buildRows', () => {
	it('should read the valid rows with the file line, the day, the description and the signed value', async () => {
		const file = await readOk(STATEMENT_CSV);
		const rows = buildRows(file, suggestMapping(file, file.suggestedHeader));
		expect(rows).toEqual([
			{
				line: 4,
				raw: { date: '04/11/2026', description: 'SALDO ANTERIOR', value: '1.500,00' },
				date: '2026-11-04',
				description: 'SALDO ANTERIOR',
				value: 1500,
				reason: null,
				isBalance: true,
			},
			{
				line: 5,
				raw: { date: '05/11/2026', description: 'PADARIA SÃO JOÃO', value: '-42,90' },
				date: '2026-11-05',
				description: 'PADARIA SÃO JOÃO',
				value: -42.9,
				reason: null,
				isBalance: false,
			},
			{
				line: 6,
				raw: { date: '06/11/2026', description: 'SALÁRIO', value: '5.000,00' },
				date: '2026-11-06',
				description: 'SALÁRIO',
				value: 5000,
				reason: null,
				isBalance: false,
			},
		]);
	});

	it('should give the line where a record with a quoted line break starts', async () => {
		const file = await readOk(QUOTED_CSV);
		const rows = buildRows(file, suggestMapping(file, file.suggestedHeader));
		expect(rows.map((row) => row.line)).toEqual([2, 3]);
		expect(rows[0].description).toBe('Mercado; filial "Centro"');
		expect(rows[1].description).toBe('Linha um linha dois');
	});

	it('should read two equal lines as two rows', async () => {
		const rows = await rowsOf('05/11/2026;Café;-4,50', '05/11/2026;Café;-4,50');
		expect(rows).toHaveLength(2);
		expect(rows.map((row) => row.reason)).toEqual([null, null]);
	});

	it('should read the rows again with another mapping, leaving the file as it was', async () => {
		const file = await readOk(COMMA_CSV);
		const before = structuredClone(file);
		const us = buildRows(file, { ...suggestMapping(file, 0), valueFormat: 'us' });
		const br = buildRows(file, { ...suggestMapping(file, 0), valueFormat: 'br' });
		expect(us.map((row) => row.value)).toEqual([-4.5, 1000]);
		expect(br.map((row) => row.reason)).toEqual(['Valor inválido', 'Valor inválido']);
		expect(file).toEqual(before);
	});

	it('should read the description as empty when the column is unset', async () => {
		const file = await readOk(STATEMENT_CSV);
		const rows = buildRows(file, { ...suggestMapping(file, 2), descriptionColumn: null });
		expect(rows[1]).toMatchObject({ description: null, raw: { description: '' }, reason: null, isBalance: false });
	});

	it('should give no rows while the date or the value column is unset', async () => {
		const file = await readOk(STATEMENT_CSV);
		expect(buildRows(file, { ...suggestMapping(file, 2), dateColumn: null })).toEqual([]);
		expect(buildRows(file, { ...suggestMapping(file, 2), valueColumn: null })).toEqual([]);
	});

	it('should read only the lines after the header', async () => {
		const file = await readOk(STATEMENT_CSV);
		expect(buildRows(file, suggestMapping(file, 2))).toHaveLength(3);
		expect(buildRows(file, { ...suggestMapping(file, 2), headerIndex: 3 })).toHaveLength(2);
	});

	describe('descriptions', () => {
		it('should clean the control characters and the ends of the description', async () => {
			const [row] = await rowsOf('05/11/2026;"  Loja\nX\t ";-1,00');
			expect(row.description).toBe('Loja X');
		});

		it('should leave the description empty when blank', async () => {
			const [row] = await rowsOf('05/11/2026;  ;-1,00');
			expect(row).toMatchObject({ description: null, reason: null });
		});

		it('should take 255 characters and refuse 256', async () => {
			const rows = await rowsOf(`05/11/2026;${'a'.repeat(255)};-1,00`, `05/11/2026;${'a'.repeat(256)};-1,00`);
			expect(rows.map((row) => row.reason)).toEqual([null, 'Descrição com mais de 255 caracteres']);
		});
	});

	describe('balance lines', () => {
		it.each(['SALDO ANTERIOR', 'Saldo do dia', 'saldo', 'S A L D O', 's a l d o final', 'SALDO'])(
			'should warn about "%s"',
			async (description) => {
				const [row] = await rowsOf(`05/11/2026;${description};10,00`);
				expect(row).toMatchObject({ reason: null, isBalance: true });
			},
		);

		it.each(['PAGAMENTO SALDO', 'SAL DO', 'SALARIO', ''])('should not warn about "%s"', async (description) => {
			const [row] = await rowsOf(`05/11/2026;${description};10,00`);
			expect(row.isBalance).toBe(false);
		});

		it('should not warn about an invalid row', async () => {
			const [row] = await rowsOf('data ruim;SALDO ANTERIOR;10,00');
			expect(row).toMatchObject({ reason: 'Data inválida', isBalance: false });
		});
	});

	describe('invalid rows', () => {
		it.each([
			['a line with fewer fields than the header', 'x;y', 'Linha incompleta'],
			['a line with a lot fewer fields, whatever is in them', '05/11/2026', 'Linha incompleta'],
			['a line with extra filled fields', '05/11/2026;d;-1,00;extra', 'Linha com colunas a mais'],
			['extra filled fields before the other problems', 'ruim;d;ruim;extra', 'Linha com colunas a mais'],
			['an invalid date', '31/02/2026;d;-1,00', 'Data inválida'],
			['an empty date', ';d;-1,00', 'Data inválida'],
			['a date with two digits for the year', '05/11/26;d;-1,00', 'Data inválida'],
			['a month/day/year date with a day above 12', '11/25/2026;d;-1,00', 'Data inválida'],
			['an invalid date and an invalid value', 'ruim;d;ruim', 'Data inválida'],
			['an invalid value', '05/11/2026;d;abc', 'Valor inválido'],
			['an empty value', '05/11/2026;d;', 'Valor inválido'],
			['a value with a sign at the end', '05/11/2026;d;42,90-', 'Valor inválido'],
			['a zero value', '05/11/2026;d;0,00', 'Valor zero'],
			['a value with three decimals', '05/11/2026;d;1,234', 'Valor com mais de duas casas decimais'],
			['a value with 14 integer digits', '05/11/2026;d;12345678901234,00', 'Valor acima do limite'],
			['an invalid value and a long description', `05/11/2026;${'a'.repeat(256)};abc`, 'Valor inválido'],
			['a long description', `05/11/2026;${'a'.repeat(256)};-1,00`, 'Descrição com mais de 255 caracteres'],
		])('should give the reason for %s', async (_, line, reason) => {
			const [row] = await rowsOf(line);
			expect(row.reason).toBe(reason);
		});

		it('should ignore extra empty fields', async () => {
			const rows = await rowsOf('05/11/2026;d;-1,00;;', '05/11/2026;d;-1,00; ;"";');
			expect(rows.map((row) => row.reason)).toEqual([null, null]);
		});

		it('should compare with the header width, whatever the header names', async () => {
			const file = await readOk('Data;Valor;Obs\n05/11/2026;-1,00\n05/11/2026;-1,00;x\n');
			const rows = buildRows(file, { ...suggestMapping(file, 0), descriptionColumn: null });
			expect(rows.map((row) => row.reason)).toEqual(['Linha incompleta', null]);
		});

		it('should keep what could be read of an invalid row', async () => {
			const [row] = await rowsOf('05/11/2026;Loja;0,00');
			expect(row).toMatchObject({
				date: '2026-11-05',
				description: 'Loja',
				value: null,
				raw: { date: '05/11/2026', description: 'Loja', value: '0,00' },
			});
		});
	});

	it('should read 2,000 rows quickly', async () => {
		const file = await readOk(statementWithRows(2000));
		const started = performance.now();
		const rows = buildRows(file, suggestMapping(file, 0));
		expect(performance.now() - started).toBeLessThan(500);
		expect(rows).toHaveLength(2000);
	});
});
