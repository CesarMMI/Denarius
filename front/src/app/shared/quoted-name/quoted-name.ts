/** Longer than this, a name would take over the message it is in. */
const MAX_LENGTH = 40;

/** The name of an item as a message shows it: in quotes, and cut when it is long. */
export function quotedName(name: string) {
	// By code point, so that an emoji is not cut in half.
	const letters = [...name];
	if (letters.length <= MAX_LENGTH) return `"${name}"`;
	return `"${letters
		.slice(0, MAX_LENGTH - 1)
		.join('')
		.trimEnd()}…"`;
}
