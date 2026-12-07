import { ValueFormat } from '../types/import';

export type ValueError = 'invalid' | 'zero' | 'decimals' | 'limit';
export type ValueResult = { value: number } | { error: ValueError };

/** The most integer digits a transaction value takes: with cents, more would not fit in a number without rounding. */
const MAX_INTEGER_DIGITS = 13;
const MAX_DECIMALS = 2;

const DAY_FIRST = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[\sT].*)?$/s;
const YEAR_FIRST = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[\sT].*)?$/s;

/**
 * Reads `d/m/yyyy` or `yyyy-mm-dd`, ignoring a time after a space or `T`, and gives `YYYY-MM-DD`, built from the text
 * (never through a local `Date`, so the day is the file's in any time zone). `null` for a day that does not exist or a
 * year outside 1900 to 2999.
 */
export function parseDate(text: string): string | null {
	const value = text.trim();
	let day: number;
	let month: number;
	let year: number;
	const dayFirst = DAY_FIRST.exec(value);
	if (dayFirst) {
		[day, month, year] = [Number(dayFirst[1]), Number(dayFirst[2]), Number(dayFirst[3])];
	} else {
		const yearFirst = YEAR_FIRST.exec(value);
		if (!yearFirst) return null;
		[year, month, day] = [Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3])];
	}
	if (year < 1900 || year > 2999 || month < 1 || month > 12 || day < 1) return null;
	// Day 0 of the next month, in UTC, is the last day of this one.
	if (day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return null;
	const pad = (number: number) => String(number).padStart(2, '0');
	return `${year}-${pad(month)}-${pad(day)}`;
}

function numberPattern(group: string, decimal: string): string {
	return `(\\d{1,3}(?:${group}\\d{3})+|\\d+)(?:${decimal}(\\d+))?`;
}

// Group separators only work in groups of three digits; the sign goes before or after "R$", or the number is in parentheses.
function valuePatterns(group: string, decimal: string) {
	const number = numberPattern(group, decimal);
	return {
		signed: new RegExp(`^([+-])?\\s*(?:R\\$)?\\s*([+-])?\\s*${number}$`, 'i'),
		parentheses: new RegExp(`^(?:R\\$\\s*)?\\(\\s*(?:R\\$\\s*)?${number}\\s*\\)$`, 'i'),
	};
}

const PATTERNS: Record<ValueFormat, ReturnType<typeof valuePatterns>> = {
	br: valuePatterns('\\.', ','),
	us: valuePatterns(',', '\\.'),
};

/** The digits of the text, without rounding or conversion: the sign, the integer digits and the decimal digits. */
function readNumber(
	text: string,
	format: ValueFormat,
): { negative: boolean; integer: string; decimals: string } | null {
	const value = text.trim();
	const signed = PATTERNS[format].signed.exec(value);
	if (signed) {
		const [, before, after, integer, decimals] = signed;
		if (before && after) return null;
		return { negative: (before ?? after) === '-', integer: integer.replace(/\D/g, ''), decimals: decimals ?? '' };
	}
	const parentheses = PATTERNS[format].parentheses.exec(value);
	if (parentheses) {
		const [, integer, decimals] = parentheses;
		return { negative: true, integer: integer.replace(/\D/g, ''), decimals: decimals ?? '' };
	}
	return null;
}

/**
 * Reads a value in the given format. The rules of the transaction form, checked in the text (so nothing is rounded):
 * not zero, up to 2 decimals and up to 13 integer digits. The error is the first that applies, in that order.
 */
export function parseValue(text: string, format: ValueFormat): ValueResult {
	const number = readNumber(text, format);
	if (!number) return { error: 'invalid' };
	const { negative, integer, decimals } = number;
	if (!/[1-9]/.test(integer + decimals)) return { error: 'zero' };
	if (decimals.length > MAX_DECIMALS) return { error: 'decimals' };
	if (integer.length > MAX_INTEGER_DIGITS) return { error: 'limit' };
	const value = Number(`${integer}.${decimals || '0'}`);
	return { value: negative ? -value : value };
}

/**
 * The first format in which every filled value is written right ("1.234,56" when both or neither fit). A zero or a
 * value over the limit is a right form; more than two decimals is not (it is likely the other format).
 */
export function suggestValueFormat(values: string[]): ValueFormat {
	const filled = values.filter((value) => value.trim() !== '');
	const fits = (format: ValueFormat) =>
		filled.every((value) => {
			const result = parseValue(value, format);
			return 'value' in result || result.error === 'zero' || result.error === 'limit';
		});
	return (['br', 'us'] as const).find(fits) ?? 'br';
}

/** The description with the control characters (line breaks and tabs included) as spaces, and the ends trimmed. */
export function cleanDescription(text: string): string {
	return text.replace(/\p{Cc}/gu, ' ').trim();
}
