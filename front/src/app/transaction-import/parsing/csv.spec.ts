import { COMMA_CSV, preambleCsv, QUOTED_CSV, STATEMENT_CSV, statementWithRows } from '../testing/csv-fixtures';
import { analyzeCsv, columnLabels, parseCsv, suggestColumns } from './csv';

describe('parseCsv', () => {
	it('should split the records and the fields', () => {
		const { records, unclosedQuoteLine } = parseCsv('a;b;c\nd;e;f\n', ';');
		expect(records).toEqual([
			{ line: 1, fields: ['a', 'b', 'c'] },
			{ line: 2, fields: ['d', 'e', 'f'] },
		]);
		expect(unclosedQuoteLine).toBeNull();
	});

	it('should read a last record without a line break', () => {
		expect(parseCsv('a;b\nc;d', ';').records).toHaveLength(2);
	});

	it.each([['\r\n'], ['\n'], ['\r']])('should split the lines by %j', (lineBreak) => {
		expect(parseCsv(`a;b${lineBreak}c;d`, ';').records.map((record) => record.line)).toEqual([1, 2]);
	});

	it('should keep the separator, the line breaks and the doubled quotes of a quoted field', () => {
		const { records } = parseCsv('"a;b";"x\ny";"say ""hi"""\n', ';');
		expect(records[0].fields).toEqual(['a;b', 'x\ny', 'say "hi"']);
	});

	it('should read a quote in the middle of a field as text', () => {
		expect(parseCsv('5" pipe;a"b"c\n', ';').records[0].fields).toEqual(['5" pipe', 'a"b"c']);
	});

	it('should read an empty quoted field as empty', () => {
		expect(parseCsv('a;"";b', ';').records[0].fields).toEqual(['a', '', 'b']);
	});

	it('should take the text after a closing quote as part of the field', () => {
		expect(parseCsv('"abc"def;x', ';').records[0].fields).toEqual(['abcdef', 'x']);
	});

	it('should give each record the line where it starts, even after a quoted line break', () => {
		const { records } = parseCsv('a;b\n"x\ny\nz";c\nd;e', ';');
		expect(records.map((record) => record.line)).toEqual([1, 2, 5]);
	});

	it('should ignore blank lines and lines of only separators, keeping the line numbers', () => {
		const { records } = parseCsv('a;b\n\n;;;\n  ;  \nc;d\n', ';');
		expect(records.map((record) => record.line)).toEqual([1, 5]);
	});

	it('should start counting at the given line', () => {
		expect(parseCsv('a;b', ';', 3).records[0].line).toBe(3);
	});

	it('should say where the quotes that never close open', () => {
		const { records, unclosedQuoteLine } = parseCsv('a;b\nc;"d\ne;f\n', ';');
		expect(unclosedQuoteLine).toBe(2);
		expect(records.map((record) => record.line)).toEqual([1, 2]);
	});

	it('should not take a closed quote as unclosed', () => {
		expect(parseCsv('a;"b"\n', ';').unclosedQuoteLine).toBeNull();
	});
});

describe('columnLabels', () => {
	it('should use the names, trimmed', () => {
		expect(columnLabels([' Data ', 'Valor'])).toEqual(['Data', 'Valor']);
	});

	it('should call a column without a name "Coluna N"', () => {
		expect(columnLabels(['Data', '', '  '])).toEqual(['Data', 'Coluna 2', 'Coluna 3']);
	});

	it('should tell repeated names apart with "(coluna N)"', () => {
		expect(columnLabels(['Valor', 'Data', 'Valor'])).toEqual(['Valor (coluna 1)', 'Data', 'Valor (coluna 3)']);
	});

	it('should read names that differ only by case or accents as the same name', () => {
		expect(columnLabels(['Valor', 'VALOR'])).toEqual(['Valor (coluna 1)', 'VALOR (coluna 2)']);
	});
});

describe('suggestColumns', () => {
	it.each([
		['Data', 'date'],
		['DATA DO LANÇAMENTO', 'date'],
		['Date', 'date'],
		['Descrição', 'description'],
		['DESCRICAO', 'description'],
		['Histórico', 'description'],
		['Lançamento', 'description'],
		['Description', 'description'],
		['Valor (R$)', 'value'],
		['Amount', 'value'],
		['Value', 'value'],
	])('should suggest "%s" as the %s', (name, role) => {
		const suggestion = suggestColumns(['Outro', name]);
		expect(suggestion[role as 'date' | 'description' | 'value']).toBe(1);
	});

	it('should suggest the first column of each role', () => {
		expect(suggestColumns(['Data', 'Valor', 'Data valor', 'Valor final', 'Histórico', 'Descrição'])).toEqual({
			date: 0,
			value: 1,
			description: 4,
		});
	});

	it('should suggest only names that start with the word', () => {
		expect(suggestColumns(['Saldo valor', 'Atualização', 'Outro'])).toEqual({
			date: null,
			description: null,
			value: null,
		});
	});
});

describe('analyzeCsv', () => {
	describe('separator', () => {
		it('should use the one of the "sep=" line, which is not a record, and keep the line numbers', () => {
			const analysis = analyzeCsv('sep=|\nData|Valor\n05/11/2026|-1,00\n');
			expect(analysis.separator).toBe('|');
			expect(analysis.records).toEqual([
				{ line: 2, fields: ['Data', 'Valor'] },
				{ line: 3, fields: ['05/11/2026', '-1,00'] },
			]);
		});

		it('should prefer the "sep=" line to what the file looks like', () => {
			expect(analyzeCsv('sep=,\nData;Valor,x\n1;2,3').separator).toBe(',');
		});

		it.each([
			['semicolon', 'Data;Valor\n05/11/2026;-1,00', ';'],
			['tab', 'Data\tValor\n05/11/2026\t-1,00', '\t'],
			['comma', 'Date,Amount\n2026-11-05,-1.00', ','],
		])('should find the %s that yields a header with date and value', (_, text, separator) => {
			expect(analyzeCsv(text).separator).toBe(separator);
		});

		it('should take the first separator, in the order ";", tab, ",", that finds a header with date and value', () => {
			expect(analyzeCsv('Data;Valor,Data,Valor\n1;2,3').separator).toBe(';');
			expect(analyzeCsv('Data;Outro,Valor\n1;2,3').separator).toBe(',');
		});

		it('should fall back to the first of ";", tab, "," in the first non-blank line when no header has date and value', () => {
			expect(analyzeCsv('\nA,B;C\n1,2;3').separator).toBe(';');
			expect(analyzeCsv('A,B\tC\n1,2\t3').separator).toBe('\t');
			expect(analyzeCsv('A,B\n1,2').separator).toBe(',');
		});

		it('should not change the separator when the person picks another header', () => {
			const analysis = analyzeCsv('A;B\nData;Valor\n1;2');
			expect(analysis.separator).toBe(';');
			expect(analysis.records[analysis.suggestedHeader].fields).toEqual(['Data', 'Valor']);
		});
	});

	describe('header', () => {
		it('should find the header after the lines before it', () => {
			const analysis = analyzeCsv(STATEMENT_CSV);
			expect(analysis.records[analysis.suggestedHeader]).toEqual({ line: 3, fields: ['Data', 'Histórico', 'Valor'] });
		});

		it('should offer as candidates the lines with 2 or more columns among the first 20 non-blank lines', () => {
			const analysis = analyzeCsv('x\n\nA;B\nC;D\nData;Valor\n');
			expect(analysis.headerCandidates.map((index) => analysis.records[index].line)).toEqual([3, 4, 5]);
		});

		it('should pick the first line with a date and a value over earlier lines with 2 columns', () => {
			const analysis = analyzeCsv('A;B\nData;Valor\n1;2');
			expect(analysis.suggestedHeader).toBe(1);
		});

		it('should pick the first line with 2 columns when none has a date and a value', () => {
			const analysis = analyzeCsv('Agência\nX;Y\nZ;W');
			expect(analysis.records[analysis.suggestedHeader].line).toBe(2);
		});

		it('should only look at the first 20 non-blank lines', () => {
			const analysis = analyzeCsv(preambleCsv(20));
			expect(analysis.headerCandidates).toHaveLength(20);
			expect(analysis.records[analysis.suggestedHeader].fields).toEqual(['Informação 1', 'x']);
		});

		it('should find a header that is the 20th non-blank line, counting past the blank ones', () => {
			const analysis = analyzeCsv(`${'\n'.repeat(5)}${preambleCsv(19)}`);
			expect(analysis.records[analysis.suggestedHeader].fields).toEqual(['Data', 'Valor']);
		});

		it('should have no candidate when no line among the first 20 has 2 columns', () => {
			const analysis = analyzeCsv('só uma coluna\noutra\n');
			expect(analysis.headerCandidates).toEqual([]);
		});
	});

	it('should read the quoted fields', () => {
		const { records } = analyzeCsv(QUOTED_CSV);
		expect(records[1].fields[1]).toBe('Mercado; filial "Centro"');
		expect(records[2]).toEqual({ line: 3, fields: ['06/11/2026', 'Linha um\nlinha dois', '-20,00'] });
	});

	it('should read a comma file', () => {
		const analysis = analyzeCsv(COMMA_CSV);
		expect(analysis.separator).toBe(',');
		expect(analysis.records[2].fields).toEqual(['2026-11-06', 'Salary', '1,000.00']);
	});

	it('should report the quotes that never close', () => {
		expect(analyzeCsv(`${statementWithRows(2)}\n05/11/2026;"x;-1,00`).unclosedQuoteLine).toBe(4);
	});
});
