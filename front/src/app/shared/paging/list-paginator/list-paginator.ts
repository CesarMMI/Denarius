import { Component, input, output } from '@angular/core';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { PtBrPaginatorIntl } from '../../date/injectables/pt-br-paginator-intl';
import { PAGE_SIZES, PageRequest } from '../paged-list';

/** The paginator of a list, in Portuguese, with the page counted from 1 as the API counts it. */
@Component({
	selector: 'app-list-paginator',
	template: `<mat-paginator
		[length]="total()"
		[pageIndex]="request().page - 1"
		[pageSize]="request().pageSize"
		[pageSizeOptions]="sizes"
		showFirstLastButtons
		(page)="page.emit($event)"
	/>`,
	imports: [MatPaginatorModule],
	providers: [{ provide: MatPaginatorIntl, useClass: PtBrPaginatorIntl }],
})
export class ListPaginator {
	readonly request = input.required<PageRequest>();
	readonly total = input.required<number>();
	/** Counts pages from 0, as Material does. */
	readonly page = output<PageEvent>();

	protected readonly sizes = PAGE_SIZES;
}
