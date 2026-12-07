/** The statement from the spec: two lines before the header, a balance line and a few ordinary rows. */
export const STATEMENT_CSV = [
	'Agência;1234',
	'Conta;56789-0',
	'Data;Histórico;Valor',
	'04/11/2026;SALDO ANTERIOR;1.500,00',
	'05/11/2026;PADARIA SÃO JOÃO;-42,90',
	'06/11/2026;SALÁRIO;5.000,00',
].join('\r\n');

/** A statement with a quoted field that holds the separator, a line break and doubled quotes. */
export const QUOTED_CSV = [
	'Data;Descrição;Valor',
	'05/11/2026;"Mercado; filial ""Centro""";-10,00',
	'06/11/2026;"Linha um',
	'linha dois";-20,00',
].join('\n');

/** The same statement with commas and the "1,234.56" format. */
export const COMMA_CSV = ['Date,Description,Amount', '2026-11-05,Coffee,-4.50', '2026-11-06,Salary,"1,000.00"'].join(
	'\n',
);

/** A file whose header comes after the 20th non-blank line is not offered as one. */
export function preambleCsv(lines: number): string {
	const preamble = Array.from({ length: lines }, (_, index) => `Informação ${index + 1};x`);
	return [...preamble, 'Data;Valor', '05/11/2026;-1,00'].join('\n');
}

/** A statement with `count` valid data rows under the header `Data;Descrição;Valor`. */
export function statementWithRows(count: number): string {
	const rows = Array.from({ length: count }, (_, index) => `05/11/2026;Item ${index + 1};-1,00`);
	return ['Data;Descrição;Valor', ...rows].join('\n');
}

/** UTF-8 bytes, with or without the byte order mark. */
export function utf8Bytes(text: string, bom = false): Uint8Array {
	const body = new TextEncoder().encode(text);
	return bom ? Uint8Array.of(0xef, 0xbb, 0xbf, ...body) : body;
}

/** Windows-1252 bytes (Latin-1 plus the euro sign, the only extra the tests need). */
export function windows1252Bytes(text: string): Uint8Array {
	return Uint8Array.from(text, (char) => {
		if (char === '€') return 0x80;
		const code = char.charCodeAt(0);
		if (code > 0xff) throw new Error(`"${char}" is not in Windows-1252 (fixture)`);
		return code;
	});
}

/** What the reading takes as a file: the size and the bytes, as a `File` offers them. */
export interface FakeImportFile {
	size: number;
	arrayBuffer(): Promise<ArrayBuffer>;
}

export function fakeFile(content: string | Uint8Array): FakeImportFile {
	const bytes = typeof content === 'string' ? utf8Bytes(content) : content;
	return {
		size: bytes.byteLength,
		arrayBuffer: () =>
			Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer),
	};
}
