import { utf8Bytes, windows1252Bytes } from '../testing/csv-fixtures';
import { decodeText } from './decode-file';

const TEXT = 'Histórico;PADARIA SÃO JOÃO;ação;Ç';

describe('decodeText', () => {
	it('should read UTF-8 with the accents right', () => {
		expect(decodeText(utf8Bytes(TEXT))).toBe(TEXT);
	});

	it('should read UTF-8 without keeping the byte order mark', () => {
		expect(decodeText(utf8Bytes(TEXT, true))).toBe(TEXT);
	});

	it('should read Windows-1252 with the accents right', () => {
		expect(decodeText(windows1252Bytes(TEXT))).toBe(TEXT);
	});

	it('should read the euro sign of Windows-1252', () => {
		expect(decodeText(windows1252Bytes('Valor €'))).toBe('Valor €');
	});

	it('should read an empty file as empty text', () => {
		expect(decodeText(new Uint8Array())).toBe('');
	});

	it('should keep the tab and the line breaks', () => {
		expect(decodeText(utf8Bytes('a\tb\r\nc\nd\re'))).toBe('a\tb\r\nc\nd\re');
	});

	it('should ignore a single 0x1A at the end of the file', () => {
		expect(decodeText(Uint8Array.from([0x61, 0x62, 0x1a]))).toBe('ab');
		expect(decodeText(windows1252Bytes('Histórico\u001a'))).toBe('Histórico');
		expect(decodeText(Uint8Array.of(0x1a))).toBe('');
	});

	it('should read the BOM with valid UTF-8 and a single 0x1A at the end', () => {
		expect(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61, 0x1a]))).toBe('a');
	});

	it('should not read UTF-8 with a BOM and an invalid sequence as Windows-1252', () => {
		// "é" in Windows-1252 after the BOM: valid as text in Windows-1252, but a BOM only accepts UTF-8.
		expect(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61, 0xe9, 0x62]))).toBeNull();
	});
});
