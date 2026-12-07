// Control characters other than the tab and the line breaks (the C0 range, the delete and the C1 range).
// Written with `\p{Cc}` (all control characters) minus the three allowed ones.
const UNREADABLE = /(?![\t\n\r])\p{Cc}/u;

/** Decodes the bytes as UTF-8 (without the BOM) if valid, else as Windows-1252; `null` when the text is not readable. */
export function decodeFile(bytes: Uint8Array): string | null {
	let text: string;
	try {
		text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		text = new TextDecoder('windows-1252').decode(bytes);
	}
	return UNREADABLE.test(text) ? null : text;
}
