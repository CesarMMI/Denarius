import { CsvRecord } from '../types/import';

/** The separators tried, in order of preference. */
const SEPARATORS = [';', '\t', ','];
/** The header is one of the first non-blank lines. */
const HEADER_LINES = 20;

export interface CsvParse {
	/** The non-blank records. */
	records: CsvRecord[];
	/** The line where quotes that never close open, or `null`. */
	unclosedQuoteLine: number | null;
}

export interface CsvAnalysis extends CsvParse {
	separator: string;
	/** Indexes in `records` of the lines with 2 or more columns among the first 20. */
	headerCandidates: number[];
	/** Index in `records` of the suggested header; `-1` when there is no candidate. */
	suggestedHeader: number;
}

export interface ColumnSuggestion {
	date: number | null;
	description: number | null;
	value: number | null;
}

/**
 * Splits the text into records and fields: quoted fields may hold the separator, line breaks and doubled quotes; a
 * quote in the middle of an unquoted field is text. Blank records (no text in any field) are left out.
 */
export function parseCsv(text: string, separator: string, firstLine = 1): CsvParse {
	const records: CsvRecord[] = [];
	let fields: string[] = [];
	let field = '';
	let line = firstLine;
	let recordLine = firstLine;
	let inQuotes = false;
	let quoteLine = 0;
	let atFieldStart = true;

	const endRecord = () => {
		fields.push(field);
		if (fields.some((value) => value.trim() !== '')) records.push({ line: recordLine, fields });
		fields = [];
		field = '';
		atFieldStart = true;
	};

	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		const lineBreak = char === '\n' || char === '\r';
		if (inQuotes) {
			if (char === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else {
					inQuotes = false;
				}
			} else {
				field += char;
				if (char === '\n' || (char === '\r' && text[i + 1] !== '\n')) line++;
			}
		} else if (char === separator) {
			fields.push(field);
			field = '';
			atFieldStart = true;
		} else if (lineBreak) {
			if (char === '\r' && text[i + 1] === '\n') i++;
			endRecord();
			line++;
			recordLine = line;
		} else if (char === '"' && atFieldStart) {
			inQuotes = true;
			quoteLine = line;
			atFieldStart = false;
		} else {
			field += char;
			atFieldStart = false;
		}
	}
	endRecord();
	return { records, unclosedQuoteLine: inQuotes ? quoteLine : null };
}

/** The lower case name without accents, for the comparisons. */
function normalize(name: string): string {
	return name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

const DATE_NAMES = ['data', 'date'];
const DESCRIPTION_NAMES = ['descricao', 'historico', 'lancamento', 'description'];
const VALUE_NAMES = ['valor', 'amount', 'value'];

/** The first column whose name, without case and accents, starts with the words of each role. */
export function suggestColumns(names: string[]): ColumnSuggestion {
	const normalized = names.map(normalize);
	const find = (words: string[]) => {
		const index = normalized.findIndex((name) => words.some((word) => name.startsWith(word)));
		return index < 0 ? null : index;
	};
	return { date: find(DATE_NAMES), description: find(DESCRIPTION_NAMES), value: find(VALUE_NAMES) };
}

/** The names to show: "Coluna N" for a column without a name, and "(coluna N)" on the names that repeat. */
export function columnLabels(names: string[]): string[] {
	const trimmed = names.map((name) => name.trim());
	const counts = new Map<string, number>();
	for (const name of trimmed) counts.set(normalize(name), (counts.get(normalize(name)) ?? 0) + 1);
	return trimmed.map((name, index) => {
		if (name === '') return `Coluna ${index + 1}`;
		return counts.get(normalize(name))! > 1 ? `${name} (coluna ${index + 1})` : name;
	});
}

/** The separator the Excel `sep=` line gives, and the text after that line. */
function readSepLine(text: string): { separator: string; body: string } | null {
	const match = /^sep=([^"\r\n])(?:\r\n|\n|\r)/.exec(text);
	return match ? { separator: match[1], body: text.slice(match[0].length) } : null;
}

/** The first line with something other than separators and spaces. */
function firstNonBlankLine(text: string): string {
	return text.split(/\r\n|\n|\r/).find((line) => line.replace(/[;,\s]/g, '') !== '') ?? '';
}

function pickHeader(records: CsvRecord[]): { candidates: number[]; suggested: number; hasColumns: boolean } {
	const head = records.slice(0, HEADER_LINES);
	const candidates = head.flatMap((record, index) => (record.fields.length >= 2 ? [index] : []));
	const withColumns = head.findIndex((record) => {
		const { date, value } = suggestColumns(record.fields);
		return date !== null && value !== null;
	});
	const hasColumns = withColumns >= 0;
	return { candidates, suggested: hasColumns ? withColumns : (candidates[0] ?? -1), hasColumns };
}

/**
 * Reads the text with one separator for the whole file (FR-003): the `sep=` line; else the first of `;`, tab and `,`
 * that finds a header with a date and a value column; else the first of them in the first non-blank line.
 */
export function analyzeCsv(text: string): CsvAnalysis {
	const sepLine = readSepLine(text);
	const body = sepLine?.body ?? text;
	const firstLine = sepLine ? 2 : 1;

	const attempt = (separator: string) => {
		const parse = parseCsv(body, separator, firstLine);
		const header = pickHeader(parse.records);
		const analysis: CsvAnalysis = {
			...parse,
			separator,
			headerCandidates: header.candidates,
			suggestedHeader: header.suggested,
		};
		return { analysis, hasColumns: header.hasColumns };
	};

	if (sepLine) return attempt(sepLine.separator).analysis;
	for (const separator of SEPARATORS) {
		const { analysis, hasColumns } = attempt(separator);
		if (hasColumns) return analysis;
	}
	const line = firstNonBlankLine(body);
	return attempt(SEPARATORS.find((separator) => line.includes(separator)) ?? SEPARATORS[0]).analysis;
}
