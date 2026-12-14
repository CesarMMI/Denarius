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
