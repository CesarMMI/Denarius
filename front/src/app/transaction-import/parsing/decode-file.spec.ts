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

	it.each([
		['a null character', [0x61, 0x00, 0x62]],
		['the start of a zip (.xlsx)', [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x06, 0x00]],
		['the start of a PDF', [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25, 0xb5, 0xb5, 0x00]],
		['UTF-16 with a byte order mark', [0xff, 0xfe, 0x44, 0x00, 0x61, 0x00]],
		['the bell character', [0x61, 0x07, 0x62]],
		['the delete character', [0x61, 0x7f, 0x62]],
	])('should not read %s as text', (_, bytes) => {
		expect(decodeFile(Uint8Array.from(bytes))).toBeNull();
	});
});
