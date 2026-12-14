import { ImportRow } from '../types/import';
import { ImportPreviewLine } from '../types/import-preview-response';

/**
 * One line read by the API as a row of the preview. The day is cut from the text of the date (`YYYY-MM-DD…`),
 * never through `Date`, so it is the same in any time zone.
 */
export function toImportRow(line: ImportPreviewLine): ImportRow {
	const row: ImportRow = {
		line: line.line,
		date: line.date === null ? null : line.date.slice(0, 10),
		description: line.description,
		value: line.value,
		reason: line.error,
		isBalance: line.looksLikeBalance,
	};
	if (line.duplicateOf) row.duplicateOf = { description: line.duplicateOf.description };
	return row;
}
