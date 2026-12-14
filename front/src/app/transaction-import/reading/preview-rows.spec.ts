import { buildImportPreviewLine } from '../testing/import-fixtures';
import { toImportRow } from './preview-rows';

describe('toImportRow', () => {
	it('should read a valid line', () => {
		expect(toImportRow(buildImportPreviewLine({ line: 7 }))).toEqual({
			line: 7,
			date: '2026-11-05',
			description: 'PADARIA SÃO JOÃO',
			value: -42.9,
			reason: null,
			isBalance: false,
		});
	});

	it('should read an invalid line with its reason and nothing else', () => {
		const row = toImportRow(buildImportPreviewLine({ line: 8, error: 'Linha incompleta.' }));
		expect(row).toEqual({
			line: 8,
			date: null,
			description: null,
			value: null,
			reason: 'Linha incompleta.',
			isBalance: false,
		});
		expect(row.duplicateOf).toBeUndefined();
	});

	it('should carry the balance warning', () => {
		expect(toImportRow(buildImportPreviewLine({ looksLikeBalance: true })).isBalance).toBe(true);
	});

	it('should carry the possible duplicate, with and without description', () => {
		const withDescription = toImportRow(
			buildImportPreviewLine({ duplicateOf: { transactionId: 't1', description: 'Padaria' } }),
		);
		expect(withDescription.duplicateOf).toEqual({ description: 'Padaria' });
		const without = toImportRow(buildImportPreviewLine({ duplicateOf: { transactionId: 't2', description: null } }));
		expect(without.duplicateOf).toEqual({ description: null });
	});

	it('should leave out the duplicate when the API points none', () => {
		expect(toImportRow(buildImportPreviewLine()).duplicateOf).toBeUndefined();
	});

	it.each(['America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Tokyo', 'UTC'])(
		'should give the day of the API in the time zone %s',
		(zone) => {
			vi.stubEnv('TZ', zone);
			try {
				// Guard: the zone is in effect (a local midnight is not UTC midnight outside UTC).
				expect(new Date(2026, 10, 5).getTimezoneOffset() === 0).toBe(zone === 'UTC');
				expect(toImportRow(buildImportPreviewLine({ date: '2026-11-05T00:00:00' })).date).toBe('2026-11-05');
				expect(toImportRow(buildImportPreviewLine({ date: '2027-01-01T00:00:00' })).date).toBe('2027-01-01');
			} finally {
				vi.unstubAllEnvs();
			}
		},
	);
});
