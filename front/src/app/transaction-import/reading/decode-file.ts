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
