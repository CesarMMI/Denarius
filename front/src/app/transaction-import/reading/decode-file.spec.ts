import { utf8Bytes, windows1252Bytes } from '../testing/csv-fixtures';
import { decodeFile } from './decode-file';

const TEXT = 'Histórico;PADARIA SÃO JOÃO;ação;Ç';

describe('decodeFile', () => {
	it('should read UTF-8 with the accents right', () => {
		expect(decodeFile(utf8Bytes(TEXT))).toBe(TEXT);
	});

	it('should read UTF-8 without keeping the byte order mark', () => {
		expect(decodeFile(utf8Bytes(TEXT, true))).toBe(TEXT);
	});

	it('should read Windows-1252 with the accents right', () => {
		expect(decodeFile(windows1252Bytes(TEXT))).toBe(TEXT);
	});

	it('should read the euro sign of Windows-1252', () => {
		expect(decodeFile(windows1252Bytes('Valor €'))).toBe('Valor €');
	});

	it('should read an empty file as empty text', () => {
		expect(decodeFile(new Uint8Array())).toBe('');
	});

	it('should keep the tab and the line breaks', () => {
		expect(decodeFile(utf8Bytes('a\tb\r\nc\nd\re'))).toBe('a\tb\r\nc\nd\re');
	});

	it('should ignore a single 0x1A at the end of the file', () => {
		expect(decodeFile(Uint8Array.from([0x61, 0x62, 0x1a]))).toBe('ab');
		expect(decodeFile(windows1252Bytes('Histórico\u001a'))).toBe('Histórico');
		expect(decodeFile(Uint8Array.of(0x1a))).toBe('');
	});

	it('should read the BOM with valid UTF-8 and a single 0x1A at the end', () => {
		expect(decodeFile(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61, 0x1a]))).toBe('a');
	});

	it('should not read UTF-8 with a BOM and an invalid sequence as Windows-1252', () => {
		// "é" in Windows-1252 after the BOM: valid as text in Windows-1252, but a BOM only accepts UTF-8.
		expect(decodeFile(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61, 0xe9, 0x62]))).toBeNull();
	});

	it.each([
		['a null character', [0x61, 0x00, 0x62]],
		['two 0x1A at the end', [0x61, 0x1a, 0x1a]],
		['a 0x1A before the end', [0x61, 0x1a, 0x62]],
		['a byte Windows-1252 leaves undefined (0x81)', [0x61, 0x81, 0x62]],
		['a byte Windows-1252 leaves undefined (0x9d)', [0x61, 0xe9, 0x9d]],
		['a 0x1A at the end of a file with an undefined byte', [0x61, 0x8d, 0x1a]],
		['the start of a zip (.xlsx)', [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]],
		['the start of a PDF', [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25, 0xb5, 0xb5, 0x00]],
		['UTF-16 with a byte order mark', [0xff, 0xfe, 0x44, 0x00, 0x61, 0x00]],
		['the bell character', [0x61, 0x07, 0x62]],
		['the delete character', [0x61, 0x7f, 0x62]],
	])('should not read %s as text', (_, bytes) => {
		expect(decodeFile(Uint8Array.from(bytes))).toBeNull();
	});
});
