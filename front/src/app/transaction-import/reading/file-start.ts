import { decodeText } from './decode-file';

// Control characters other than the tab and the line breaks (the C0 range, the delete and the C1 range).
// Written with `\p{Cc}` (all control characters) minus the three allowed ones.
const UNREADABLE = /(?![\t\n\r])\p{Cc}/u;

/** A piece of a line of the start of the file: text, or the mark of a tab. */
export interface FileStartSegment {
	text: string;
	tab: boolean;
}

/** One line of the start of the file, ready to show. */
export interface FileStartLine {
	/** The number the API gives the line, from 1. */
	line: number;
	/** What is shown: the tabs as "→" and a long line cut with "…". */
	text: string;
	/** The same text in pieces, so the mark of the tab can be shown apart. */
	segments: FileStartSegment[];
}

export const FILE_START_LINES = 20;
export const FILE_START_MAX_LENGTH = 300;

const LINE_BREAK = /\r\n|\n|\r/g;

/** The first lines of the text, split on CRLF, LF and CR; a break at the very end does not start another line. */
function firstLines(text: string): string[] {
	const result: string[] = [];
	let start = 0;
	LINE_BREAK.lastIndex = 0;
	while (result.length < FILE_START_LINES) {
		const match = LINE_BREAK.exec(text);
		if (!match) {
			if (start < text.length) result.push(text.slice(start));
			break;
		}
		result.push(text.slice(start, match.index));
		start = match.index + match[0].length;
	}
	return result;
}

function toSegments(characters: string[], cut: boolean): FileStartSegment[] {
	const segments: FileStartSegment[] = [];
	let current = '';
	for (const character of characters) {
		if (character === '\t') {
			if (current) segments.push({ text: current, tab: false });
			current = '';
			segments.push({ text: '→', tab: true });
		} else {
			current += character;
		}
	}
	if (cut) current += '…';
	if (current) segments.push({ text: current, tab: false });
	return segments;
}

/**
 * The start of the file as it is shown: the first 20 lines with their numbers, the tab marked and each line cut at
 * 300 characters. `null` when the start has characters the API does not take in a text (as in a `.xlsx`) or the
 * bytes cannot be decoded; what comes after the 20th line is left to the API.
 */
export function fileStart(bytes: Uint8Array): FileStartLine[] | null {
	const text = decodeText(bytes);
	if (text === null) return null;
	const raw = firstLines(text);
	if (raw.some((line) => UNREADABLE.test(line))) return null;

	return raw.map((line, index) => {
		const characters = Array.from(line);
		const cut = characters.length > FILE_START_MAX_LENGTH;
		const segments = toSegments(cut ? characters.slice(0, FILE_START_MAX_LENGTH) : characters, cut);
		return { line: index + 1, text: segments.map((segment) => segment.text).join(''), segments };
	});
}
