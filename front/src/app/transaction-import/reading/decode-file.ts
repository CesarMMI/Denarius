// Control characters other than the tab and the line breaks (the C0 range, the delete and the C1 range).
// Written with `\p{Cc}` (all control characters) minus the three allowed ones.
export const UNREADABLE = /(?![\t\n\r])\p{Cc}/u;

const UTF8_BOM = [0xef, 0xbb, 0xbf];

/**
 * Decodes the bytes as the API does, without checking that the text is legible: UTF-8 (without the BOM) if valid, else
 * Windows-1252, and only UTF-8 when there is a BOM. A single 0x1A (end of file) at the end is dropped. `null` when a BOM
 * comes with an invalid UTF-8 sequence.
 */
export function decodeText(bytes: Uint8Array): string | null {
	const hasBom = UTF8_BOM.every((byte, index) => bytes[index] === byte);
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(hasBom ? bytes.subarray(UTF8_BOM.length) : bytes);
	} catch {
		if (hasBom) return null;
		text = new TextDecoder('windows-1252').decode(bytes);
	}
	return text.endsWith('\u001a') ? text.slice(0, -1) : text;
}

/** The text of the file, or `null` when it is not readable (a control character, or a BOM with invalid UTF-8). */
export function decodeFile(bytes: Uint8Array): string | null {
	const text = decodeText(bytes);
	return text === null || UNREADABLE.test(text) ? null : text;
}
