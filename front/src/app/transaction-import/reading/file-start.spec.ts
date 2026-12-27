import { utf8Bytes, windows1252Bytes } from '../testing/csv-fixtures';
import { fileStart, FileStartLine } from './file-start';

const TEXT = 'Histórico;PADARIA SÃO JOÃO;ação;Ç';

function lines(text: string): FileStartLine[] {
	return fileStart(utf8Bytes(text)) as FileStartLine[];
}

function numbered(count: number, separator = '\n'): string {
	return Array.from({ length: count }, (_, i) => `linha ${i + 1}`).join(separator);
}

describe('fileStart', () => {
	describe('the lines', () => {
		it('should number the lines from 1', () => {
			expect(lines('a\nb\nc').map((l) => [l.line, l.text])).toEqual([
				[1, 'a'],
				[2, 'b'],
				[3, 'c'],
			]);
		});

		it.each([
			['CRLF', '\r\n'],
			['LF', '\n'],
			['CR', '\r'],
		])('should break the lines on %s', (_, separator) => {
			expect(lines(numbered(3, separator)).map((l) => l.text)).toEqual(['linha 1', 'linha 2', 'linha 3']);
		});

		it('should take CRLF as one break, and not as two', () => {
			expect(lines('a\r\nb')).toHaveLength(2);
		});

		it('should break a file that mixes the three', () => {
			expect(lines('a\r\nb\nc\rd').map((l) => [l.line, l.text])).toEqual([
				[1, 'a'],
				[2, 'b'],
				[3, 'c'],
				[4, 'd'],
			]);
		});

		it('should keep the blank lines, with their number', () => {
			expect(lines('a\n\n\nb').map((l) => [l.line, l.text])).toEqual([
				[1, 'a'],
				[2, ''],
				[3, ''],
				[4, 'b'],
			]);
		});

		it('should not count the break at the end as one more line', () => {
			expect(lines('a\nb\n')).toHaveLength(2);
			expect(lines('a\r\n')).toHaveLength(1);
			expect(lines('a\r')).toHaveLength(1);
			expect(lines('a\n\n')).toHaveLength(2);
		});

		it('should have no lines for an empty file', () => {
			expect(lines('')).toEqual([]);
		});

		it('should show every line of a file with fewer than 20', () => {
			expect(lines(numbered(7))).toHaveLength(7);
		});

		it('should stop at the 20th line', () => {
			const result = lines(numbered(25));
			expect(result).toHaveLength(20);
			expect(result.at(-1)).toMatchObject({ line: 20, text: 'linha 20' });
		});

		it.each(['\r\n', '\n', '\r'])(
			'should stop at the 20th line with a file of 20 lines and a break (%j)',
			(separator) => {
				expect(lines(numbered(20, separator) + separator)).toHaveLength(20);
			},
		);

		it('should leave out the byte order mark', () => {
			expect(fileStart(utf8Bytes('Data;Valor', true))).toEqual([
				{ line: 1, text: 'Data;Valor', segments: [{ text: 'Data;Valor', tab: false }] },
			]);
		});
	});

	describe('the characters', () => {
		it('should show the accents of a UTF-8 file as they are in the file (SC-007)', () => {
			expect(fileStart(utf8Bytes(TEXT))?.[0].text).toBe(TEXT);
			expect(fileStart(utf8Bytes(TEXT, true))?.[0].text).toBe(TEXT);
		});

		it('should show the accents of a Windows-1252 file as they are in the file (SC-007)', () => {
			expect(fileStart(windows1252Bytes(TEXT))?.[0].text).toBe(TEXT);
			expect(fileStart(windows1252Bytes('Valor €'))?.[0].text).toBe('Valor €');
		});

		it('should mark the tab with an arrow, in a piece of its own', () => {
			const [line] = lines('a\tb\t\tc');
			expect(line.text).toBe('a→b→→c');
			expect(line.segments).toEqual([
				{ text: 'a', tab: false },
				{ text: '→', tab: true },
				{ text: 'b', tab: false },
				{ text: '→', tab: true },
				{ text: '→', tab: true },
				{ text: 'c', tab: false },
			]);
		});

		it('should mark a tab at the start and at the end of the line', () => {
			expect(lines('\ta\t')[0].segments).toEqual([
				{ text: '→', tab: true },
				{ text: 'a', tab: false },
				{ text: '→', tab: true },
			]);
		});

		it('should give no pieces for a blank line', () => {
			expect(lines('a\n\nb')[1].segments).toEqual([]);
		});

		it('should not treat the text as markup', () => {
			expect(lines('<b>x</b>;&amp;')[0].text).toBe('<b>x</b>;&amp;');
		});
	});

	describe('the long lines', () => {
		it('should keep a line of 300 characters whole', () => {
			const text = 'x'.repeat(300);
			expect(lines(text)[0].text).toBe(text);
		});

		it('should cut a longer line at 300 characters, with an ellipsis', () => {
			const [line] = lines('x'.repeat(301));
			expect(line.text).toBe(`${'x'.repeat(300)}…`);
		});

		it('should cut at the 300th character with the accents of the file', () => {
			const [line] = lines('ç'.repeat(400));
			expect(line.text).toBe(`${'ç'.repeat(300)}…`);
		});

		it('should count a character outside the BMP as one, and not cut it in half', () => {
			const [line] = lines('😀'.repeat(301));
			expect(line.text).toBe(`${'😀'.repeat(300)}…`);
		});

		it('should count the tab as a character', () => {
			const [line] = lines(`${'\t'.repeat(300)}abc`);
			expect(line.text).toBe(`${'→'.repeat(300)}…`);
			expect(line.segments.at(-1)).toEqual({ text: '…', tab: false });
		});

		it('should cut every line, and number the others as before', () => {
			const result = lines(`${'y'.repeat(500)}\nb`);
			expect(result.map((l) => l.line)).toEqual([1, 2]);
			expect(result[0].text.endsWith('…')).toBe(true);
			expect(result[1].text).toBe('b');
		});

		it('should have the ellipsis in the last piece of text', () => {
			const [line] = lines(`ab\tc${'x'.repeat(400)}`);
			expect(line.segments.map((s) => s.text).join('')).toBe(line.text);
			expect(line.segments.at(-1)?.text.endsWith('…')).toBe(true);
		});
	});

	describe('a start that is not text', () => {
		it.each([
			['a null character', [0x61, 0x00, 0x62]],
			['the start of a zip (.xlsx)', [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]],
			['UTF-16 with a byte order mark', [0xff, 0xfe, 0x44, 0x00, 0x61, 0x00]],
			['the delete character', [0x61, 0x7f, 0x62]],
			['the start of a PDF', [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25, 0xb5, 0xb5, 0x00]],
			['the bell character', [0x61, 0x07, 0x62]],
			['a byte Windows-1252 leaves undefined (0x81)', [0x61, 0xe9, 0x81]],
			['a byte Windows-1252 leaves undefined (0x9d)', [0x61, 0xe9, 0x9d]],
			['a 0x1A at the end of a file with an undefined byte', [0x61, 0x8d, 0x1a]],
			['a 0x1A in the middle', [0x61, 0x1a, 0x62]],
			['two 0x1A at the end', [0x61, 0x1a, 0x1a]],
			['a BOM and an invalid UTF-8 sequence', [0xef, 0xbb, 0xbf, 0x61, 0xe9, 0x62]],
		])('should give null for %s', (_, bytes) => {
			expect(fileStart(Uint8Array.from(bytes))).toBeNull();
		});

		it('should give null for a control character in the 20th line', () => {
			expect(fileStart(utf8Bytes(`${numbered(19)}\nlinha\u0000 20`))).toBeNull();
		});

		it('should give null for a control character in a part of a long line that is cut', () => {
			expect(fileStart(utf8Bytes(`${'x'.repeat(400)}\u0000`))).toBeNull();
		});

		it('should show the start when what the API refuses is after the 20th line', () => {
			const result = fileStart(utf8Bytes(`${numbered(20)}\nlinha\u0000 21`));
			expect(result).toHaveLength(20);
		});

		it('should ignore a single 0x1A at the end of the file', () => {
			expect(fileStart(Uint8Array.from([0x61, 0x0a, 0x62, 0x1a]))?.map((l) => l.text)).toEqual(['a', 'b']);
		});

		it('should keep the tab, the line breaks and the accents of a text', () => {
			expect(fileStart(windows1252Bytes('ação\tx\r\nç'))?.map((l) => l.text)).toEqual(['ação→x', 'ç']);
		});
	});
});
