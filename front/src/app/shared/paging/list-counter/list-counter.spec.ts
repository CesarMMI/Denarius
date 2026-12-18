import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideLocale } from '../../../core/providers/locale.providers';
import { ListCounter } from './list-counter';

registerLocaleData(localePt);

@Component({
	imports: [ListCounter],
	template: `<app-list-counter [total]="total()" [selected]="selected()" singular="transação" plural="transações" />`,
})
class Host {
	readonly total = signal(120);
	readonly selected = signal(0);
}

describe('ListCounter', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
	});

	async function text() {
		await fixture.whenStable();
		return (fixture.nativeElement as HTMLElement).textContent?.trim();
	}

	it('should count the items in the plural', async () => {
		expect(await text()).toBe('120 transações');
	});

	it('should count one item in the singular', async () => {
		host.total.set(1);

		expect(await text()).toBe('1 transação');
	});

	it('should write the thousands in Portuguese', async () => {
		host.total.set(1200);

		expect(await text()).toBe('1.200 transações');
	});

	it('should count the selected rows (FR-021)', async () => {
		host.selected.set(3);

		expect(await text()).toBe('120 transações · 3 selecionadas');
	});

	it('should count one selected row in the singular', async () => {
		host.selected.set(1);

		expect(await text()).toBe('120 transações · 1 selecionada');
	});

	it('should count the selected rows of a list of one item', async () => {
		host.total.set(1);
		host.selected.set(1);

		expect(await text()).toBe('1 transação · 1 selecionada');
	});

	it('should say nothing without a total, as on the first load, empty or failed', async () => {
		host.total.set(0);
		host.selected.set(0);

		expect(await text()).toBe('');
	});

	it('should announce the change politely, for assistive technologies', async () => {
		await fixture.whenStable();

		expect((fixture.nativeElement as HTMLElement).querySelector('[role="status"]')).not.toBeNull();
	});
});
