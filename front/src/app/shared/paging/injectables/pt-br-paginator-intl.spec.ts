import { PtBrPaginatorIntl } from './pt-br-paginator-intl';

describe('PtBrPaginatorIntl', () => {
	const intl = new PtBrPaginatorIntl();

	it('should name the controls in Portuguese', () => {
		expect(intl.itemsPerPageLabel).toBe('Itens por página');
		expect(intl.firstPageLabel).toBe('Primeira página');
		expect(intl.previousPageLabel).toBe('Página anterior');
		expect(intl.nextPageLabel).toBe('Próxima página');
		expect(intl.lastPageLabel).toBe('Última página');
	});

	it.each([
		[0, 10, 60, '1 – 10 de 60'],
		[1, 10, 60, '11 – 20 de 60'],
		[2, 25, 60, '51 – 60 de 60'],
		[0, 10, 0, '0 de 0'],
		[9, 10, 60, '91 – 100 de 60'],
	])('should label page index %i of size %i in a list of %i as "%s"', (page, size, length, label) => {
		expect(intl.getRangeLabel(page, size, length)).toBe(label);
	});
});
