import { Injectable } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

/** The paginator labels in Portuguese, with the range as "1 – 10 de 60". */
@Injectable()
export class PtBrPaginatorIntl extends MatPaginatorIntl {
	override itemsPerPageLabel = 'Itens por página';
	override firstPageLabel = 'Primeira página';
	override previousPageLabel = 'Página anterior';
	override nextPageLabel = 'Próxima página';
	override lastPageLabel = 'Última página';

	override getRangeLabel = (page: number, pageSize: number, length: number): string => {
		if (length === 0 || pageSize === 0) return `0 de ${length}`;
		const start = page * pageSize;
		// Past the last page, the range keeps the page's own bounds, as Material does.
		const end = start < length ? Math.min(start + pageSize, length) : start + pageSize;
		return `${start + 1} – ${end} de ${length}`;
	};
}
