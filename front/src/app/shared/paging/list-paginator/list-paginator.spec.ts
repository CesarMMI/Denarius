import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { PageEvent } from '@angular/material/paginator';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideLocale } from '../../../core/providers/locale.providers';
import { PageRequest } from '../paged-list';
import { ListPaginator } from './list-paginator';

@Component({
	imports: [ListPaginator],
	template: `<app-list-paginator [request]="request()" [total]="total()" (page)="events.push($event)" />`,
})
class Host {
	readonly request = signal<PageRequest>({ page: 2, pageSize: 10 });
	readonly total = signal(60);
	readonly events: PageEvent[] = [];
}

describe('ListPaginator', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let element: HTMLElement;
	let paginator: MatPaginatorHarness;

	beforeEach(async () => {
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		element = fixture.nativeElement;
		paginator = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatPaginatorHarness);
	});

	function button(label: string) {
		return element.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
	}

	it('should show the range of the page asked for, in Portuguese', async () => {
		expect(await paginator.getRangeLabel()).toBe('11 – 20 de 60');
	});

	it('should offer 10, 25, 50 and 100 items per page, labelled in Portuguese', async () => {
		expect(element.textContent).toContain('Itens por página');
		expect(await paginator.getPageSize()).toBe(10);
		const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);
		await select.open();
		expect(await Promise.all((await select.getOptions()).map((option) => option.getText()))).toEqual([
			'10',
			'25',
			'50',
			'100',
		]);
	});

	it.each(['Primeira página', 'Página anterior', 'Próxima página', 'Última página'])(
		'should name the "%s" button',
		(label) => {
			expect(button(label)).not.toBeNull();
		},
	);

	it('should tell the next page from 0', async () => {
		await paginator.goToNextPage();

		expect(host.events.map(({ pageIndex, pageSize }) => ({ pageIndex, pageSize }))).toEqual([
			{ pageIndex: 2, pageSize: 10 },
		]);
	});

	it('should tell a new size', async () => {
		await paginator.setPageSize(25);

		expect(host.events.map(({ pageIndex, pageSize }) => ({ pageIndex, pageSize }))).toEqual([
			{ pageIndex: 0, pageSize: 25 },
		]);
	});

	it('should follow a new request and total', async () => {
		host.request.set({ page: 6, pageSize: 10 });
		host.total.set(55);
		await fixture.whenStable();

		expect(await paginator.getRangeLabel()).toBe('51 – 55 de 55');
		// The button stays focusable (disabledInteractive), so it is disabled by aria.
		expect(button('Próxima página')?.getAttribute('aria-disabled')).toBe('true');
	});
});
