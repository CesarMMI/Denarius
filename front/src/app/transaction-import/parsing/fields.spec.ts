import { cleanDescription, parseDate, parseValue, suggestValueFormat } from './fields';

describe('parseDate', () => {
	it.each([
		['05/11/2026', '2026-11-05'],
		['5/1/2026', '2026-01-05'],
		['29/02/2028', '2028-02-29'],
		['2026-11-05', '2026-11-05'],
		['  2026-11-05  ', '2026-11-05'],
		['1900-01-01', '1900-01-01'],
		['2999-12-31', '2999-12-31'],
		['05/11/2026 10:20', '2026-11-05'],
		['05/11/2026T10:20', '2026-11-05'],
		['2026-11-05 23:59:59', '2026-11-05'],
		['2026-11-05T23:59:59.000Z', '2026-11-05'],
	])('should read %s as %s', (text, day) => {
		expect(parseDate(text)).toBe(day);
	});

	it.each([
		'',
		'   ',
		'abc',
		'31/02/2026',
		'29/02/2027',
		'31/04/2026',
		'00/01/2026',
		'01/00/2026',
		'2026-13-01',
		'2026-02-30',
		'05/11/26',
		'2026-11-5x',
		'1899-12-31',
		'3000-01-01',
		'12/25/2026',
		'05-11-2026',
		'2026/11/05',
		'05/11/2026x',
		'05/11/202610:00',
	])('should not read "%s"', (text) => {
		expect(parseDate(text)).toBeNull();
	});

	it.each(['America/Sao_Paulo', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Asia/Tokyo', 'UTC'])(
		'should give the day of the file in the time zone %s',
		(zone) => {
			vi.stubEnv('TZ', zone);
			try {
				// Guard: the zone is in effect (a local midnight is not UTC midnight outside UTC).
				const offset = new Date(2026, 10, 5).getTimezoneOffset();
				expect(offset === 0).toBe(zone === 'UTC');
				expect(parseDate('05/11/2026')).toBe('2026-11-05');
				expect(parseDate('2026-11-05T23:59:59')).toBe('2026-11-05');
				expect(parseDate('01/01/2027 00:00')).toBe('2027-01-01');
			} finally {
				vi.unstubAllEnvs();
			}
		},
	);
});

describe('parseValue', () => {
	it.each([
		['42,90', 'br', 42.9],
		['42', 'br', 42],
		['0,5', 'br', 0.5],
		['1.234,56', 'br', 1234.56],
		['1.234.567,89', 'br', 1234567.89],
		['1.234', 'br', 1234],
		['-42,90', 'br', -42.9],
		['+42,90', 'br', 42.9],
		['42,90', 'br', 42.9],
		['R$ 42,90', 'br', 42.9],
		['R$42,90', 'br', 42.9],
		['-R$ 42,90', 'br', -42.9],
		['R$ -42,90', 'br', -42.9],
		['- R$ 42,90', 'br', -42.9],
		['+R$ 1.000,00', 'br', 1000],
		['(42,90)', 'br', -42.9],
		['(R$ 42,90)', 'br', -42.9],
		['R$ (42,90)', 'br', -42.9],
		[' R$ 42,90 ', 'br', 42.9],
		['  42,90  ', 'br', 42.9],
		['1,234.56', 'us', 1234.56],
		['42.90', 'us', 42.9],
		['-1,000.00', 'us', -1000],
		['1,234', 'us', 1234],
		['1234567890123,45', 'br', 1234567890123.45],
		['0001234567890,12', 'br', 1234567890.12],
	] as const)('should read "%s" as %s: %s', (text, format, value) => {
		expect(parseValue(text, format)).toEqual({ value });
	});

	it.each([
		['', 'br'],
		['   ', 'br'],
		['abc', 'br'],
		['R$', 'br'],
		['42.90', 'br'],
		['42,90', 'us'],
		['1.23,45', 'br'],
		['1234.567', 'br'],
		['1.2345,67', 'br'],
		['1 234,56', 'br'],
		[',50', 'br'],
		['42,', 'br'],
		['1.234,56,7', 'br'],
		['--42', 'br'],
		['-42,90-', 'br'],
		['42,90-', 'br'],
		['42,90 D', 'br'],
		['42,90 C', 'br'],
		['(-42,90)', 'br'],
		['(42,90', 'br'],
		['-(42,90)', 'br'],
		['R$ R$ 42,90', 'br'],
		['42,90 R$', 'br'],
		['US$ 42,90', 'br'],
	] as const)('should say "%s" is an invalid value in the format %s', (text, format) => {
		expect(parseValue(text, format)).toEqual({ error: 'invalid' });
	});

	it.each(['0', '0,00', '-0,00', '(0,00)', 'R$ 0,00', '0,0'])('should say %s is zero', (text) => {
		expect(parseValue(text, 'br')).toEqual({ error: 'zero' });
	});

	it.each(['0,001', '1,234', '42,901', '-42,900'])('should say %s has more than two decimals', (text) => {
		expect(parseValue(text, 'br')).toEqual({ error: 'decimals' });
	});

	it('should not round a value with more than two decimals', () => {
		expect(parseValue('0.001', 'us')).toEqual({ error: 'decimals' });
	});

	it.each(['12345678901234,00', '12.345.678.901.234,56', '-99999999999999'])(
		'should say %s has more than 13 integer digits',
		(text) => {
			expect(parseValue(text, 'br')).toEqual({ error: 'limit' });
		},
	);

	it('should say zero before decimals, and decimals before the limit', () => {
		expect(parseValue('0,000', 'br')).toEqual({ error: 'zero' });
		expect(parseValue('12345678901234,567', 'br')).toEqual({ error: 'decimals' });
	});
});

describe('suggestValueFormat', () => {
	it.each([
		[['1.234,56', '42,90', '-10,00'], 'br'],
		[['1,234.56', '42.90', '-10.00'], 'us'],
		[['42.90', '', '  ', '1,000.00'], 'us'],
		[['1,234'], 'us'],
		[['1.234'], 'br'],
		[['42', '7'], 'br'],
		[['0,00', '42,90'], 'br'],
		[['0.00', '1,234.56'], 'us'],
		[['1.234,56', '42.90'], 'br'],
		[['abc'], 'br'],
		[[], 'br'],
		[['', ' '], 'br'],
	] as const)('should suggest the format of %j: %s', (values, format) => {
		expect(suggestValueFormat([...values])).toBe(format);
	});
});

describe('cleanDescription', () => {
	it('should keep a plain description', () => {
		expect(cleanDescription('PADARIA SÃO JOÃO')).toBe('PADARIA SÃO JOÃO');
	});

	it('should trade the line breaks, the tabs and the other control characters for a space', () => {
		expect(cleanDescription('Loja\r\nX\tY\u0007Z\u0085W')).toBe('Loja  X Y Z W');
	});

	it('should trim the ends, including what the control characters leave there', () => {
		expect(cleanDescription('  \t Loja \n')).toBe('Loja');
	});

	it('should give an empty text for a blank description', () => {
		expect(cleanDescription(' \n\t ')).toBe('');
	});
});
