import { quotedName } from './quoted-name';

describe('quotedName', () => {
	it.each([
		['a short name whole', 'Feira', '"Feira"'],
		['a name of 40 letters whole', 'a'.repeat(40), `"${'a'.repeat(40)}"`],
		['a longer one cut, with 40 letters in all', 'a'.repeat(41), `"${'a'.repeat(39)}…"`],
		['no space before the cut', `${'a'.repeat(38)} bcd`, `"${'a'.repeat(38)}…"`],
		['an emoji at the cut whole', `${'a'.repeat(38)}🏠bcd`, `"${'a'.repeat(38)}🏠…"`],
	])('should show %s', (_, name, shown) => {
		expect(quotedName(name)).toBe(shown);
	});
});
