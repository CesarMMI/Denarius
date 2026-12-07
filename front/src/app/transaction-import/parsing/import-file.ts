import { ImportFile, ImportMapping, ImportReadResult, ImportRow } from '../types/import';
import { analyzeCsv, suggestColumns } from './csv';
import { decodeFile } from './decode-file';
import { cleanDescription, parseDate, parseValue, suggestValueFormat, ValueError } from './fields';

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 2000;
const MAX_DESCRIPTION = 255;

/** What the reading needs of a file: a `File` fits. */
export interface ImportSource {
	size: number;
	arrayBuffer(): Promise<ArrayBuffer>;
}

const VALUE_REASONS: Record<ValueError, string> = {
	invalid: 'Valor inválido',
	zero: 'Valor zero',
	decimals: 'Valor com mais de duas casas decimais',
	limit: 'Valor acima do limite',
};

const BALANCE = /^(saldo|s a l d o)/i;

function refuse(message: string): ImportReadResult {
	return { ok: false, message };
}

/** The data lines a header leaves: the records after it. */
function dataLines(file: Pick<ImportFile, 'records'>, headerIndex: number): number {
	return file.records.length - 1 - headerIndex;
}

/**
 * Reads the file and refuses it, in this order, when it is over 5 MB, is not readable text, has no line with two
 * columns, has quotes that never close, has no data lines or has more than 2,000.
 */
export async function readImportFile(source: ImportSource): Promise<ImportReadResult> {
	if (source.size > MAX_FILE_BYTES) return refuse('O arquivo passa de 5 MB.');
	const text = decodeFile(new Uint8Array(await source.arrayBuffer()));
	if (text === null) return refuse('Não foi possível ler o arquivo. Escolha um arquivo CSV.');

	const { unclosedQuoteLine, ...analysis } = analyzeCsv(text);
	if (analysis.suggestedHeader < 0) return refuse('O arquivo precisa ter ao menos duas colunas, a data e o valor.');
	if (unclosedQuoteLine !== null) return refuse(`O arquivo tem aspas sem fechamento na linha ${unclosedQuoteLine}.`);

	const rows = dataLines(analysis, analysis.suggestedHeader);
	if (rows < 1) return refuse('O arquivo não tem transações.');
	if (rows > MAX_ROWS) return refuse('O arquivo tem mais de 2.000 transações. Exporte um período menor.');

	// A header that would leave no data line, or more than the limit, is not offered.
	const headerCandidates = analysis.headerCandidates.filter((index) => {
		const lines = dataLines(analysis, index);
		return lines >= 1 && lines <= MAX_ROWS;
	});
	return { ok: true, file: { ...analysis, headerCandidates } };
}

/** The mapping the page starts with for a header: the columns by their names and the format that fits the values. */
export function suggestMapping(file: ImportFile, headerIndex: number): ImportMapping {
	const columns = suggestColumns(file.records[headerIndex].fields);
	const valueColumn = columns.value;
	const values =
		valueColumn === null ? [] : file.records.slice(headerIndex + 1).map((record) => record.fields[valueColumn] ?? '');
	return {
		headerIndex,
		dateColumn: columns.date,
		descriptionColumn: columns.description,
		valueColumn,
		valueFormat: suggestValueFormat(values),
	};
}

/**
 * Reads the data lines (the records after the header) with the mapping. Pure: it can be called again with another
 * mapping. Without a date or a value column there are no rows. The reason is the first that applies: too few fields,
 * extra filled fields, then date, value and description.
 */
export function buildRows(file: ImportFile, mapping: ImportMapping): ImportRow[] {
	const { dateColumn, descriptionColumn, valueColumn, valueFormat } = mapping;
	if (dateColumn === null || valueColumn === null) return [];
	const width = file.records[mapping.headerIndex].fields.length;

	return file.records.slice(mapping.headerIndex + 1).map(({ line, fields }) => {
		const raw = {
			date: fields[dateColumn] ?? '',
			description: descriptionColumn === null ? '' : (fields[descriptionColumn] ?? ''),
			value: fields[valueColumn] ?? '',
		};
		const date = parseDate(raw.date);
		const description = cleanDescription(raw.description) || null;
		const parsed = parseValue(raw.value, valueFormat);
		const value = 'value' in parsed ? parsed.value : null;

		let reason: string | null = null;
		if (fields.length < width) reason = 'Linha incompleta';
		else if (fields.slice(width).some((field) => field.trim() !== '')) reason = 'Linha com colunas a mais';
		else if (date === null) reason = 'Data inválida';
		else if ('error' in parsed) reason = VALUE_REASONS[parsed.error];
		else if (description !== null && description.length > MAX_DESCRIPTION)
			reason = 'Descrição com mais de 255 caracteres';

		const isBalance = reason === null && description !== null && BALANCE.test(description);
		return { line, raw, date, description, value, reason, isBalance };
	});
}
