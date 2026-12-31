import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideLocale } from '../../../core/providers/locale.providers';
import { DeleteSelectedButton } from './delete-selected-button';

@Component({
	template: `<app-delete-selected-button
		[count]="count()"
		[busy]="busy()"
		[reloading]="reloading()"
		(deleteSelected)="deleted()"
	/>`,
	imports: [DeleteSelectedButton],
})
class Host {
	readonly count = signal(3);
	readonly busy = signal(false);
	readonly reloading = signal(false);
	readonly deleted = vi.fn();
}

registerLocaleData(localePt);

describe('DeleteSelectedButton', () => {
	let fixture: ComponentFixture<Host>;
	let host: Host;
	let element: HTMLElement;

	async function render(state: { count?: number; busy?: boolean; reloading?: boolean } = {}) {
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		fixture = TestBed.createComponent(Host);
		host = fixture.componentInstance;
		element = fixture.nativeElement;
		host.count.set(state.count ?? 3);
		host.busy.set(state.busy ?? false);
		host.reloading.set(state.reloading ?? false);
		await fixture.whenStable();
	}

	function button() {
		return element.querySelector('button');
	}

	function text() {
		return button()!.textContent!.trim();
	}

	function status() {
		return element.querySelector('[role="status"]')!.textContent!.trim();
	}

	function disabled() {
		return button()!.getAttribute('aria-disabled') === 'true';
	}

	/** What describes the button to screen readers. */
	function description() {
		const id = button()!.getAttribute('aria-describedby');
		return id ? element.querySelector(`#${id}`)?.textContent?.trim() : undefined;
	}

	it.each([
		[1, 'Excluir 1', 'Excluir 1 selecionada'],
		[3, 'Excluir 3', 'Excluir 3 selecionadas'],
		[1500, 'Excluir 1.500', 'Excluir 1.500 selecionadas'],
	])('should name how many of the %i selected it deletes', async (count, label, name) => {
		await render({ count });

		expect(text()).toBe(label);
		expect(button()!.getAttribute('aria-label')).toBe(name);
	});

	it('should not be there without a selection', async () => {
		await render({ count: 0 });

		expect(button()).toBeNull();
		expect(element.textContent!.trim()).toBe('');
	});

	it('should be a button of danger, as what it opens deletes with no way back', async () => {
		await render();

		expect(button()!.classList).toContain('danger');
	});

	it('should emit the deletion on a click', async () => {
		await render();

		button()!.click();

		expect(disabled()).toBe(false);
		expect(host.deleted).toHaveBeenCalledOnce();
	});

	it('should still delete 2.000, without a reason to show', async () => {
		await render({ count: 2000 });

		button()!.click();

		expect(disabled()).toBe(false);
		expect(element.textContent).not.toContain('Selecione até');
		expect(button()!.hasAttribute('aria-describedby')).toBe(false);
		expect(host.deleted).toHaveBeenCalledOnce();
	});

	it('should be disabled above 2.000, with the reason beside it', async () => {
		await render({ count: 2001 });

		button()!.click();

		expect(disabled()).toBe(true);
		expect(description()).toBe('Selecione até 2.000 para excluir.');
		expect(host.deleted).not.toHaveBeenCalled();
	});

	it('should show and announce that it is working, without taking another click', async () => {
		await render();
		expect(status()).toBe('');

		host.busy.set(true);
		await fixture.whenStable();
		button()!.click();

		expect(button()!.querySelector('mat-progress-spinner')).not.toBeNull();
		expect(status()).toBe('Carregando as transações selecionadas…');
		expect(disabled()).toBe(true);
		expect(host.deleted).not.toHaveBeenCalled();
	});

	it('should be disabled while the list is loaded again', async () => {
		await render({ reloading: true });

		button()!.click();

		expect(disabled()).toBe(true);
		expect(button()!.querySelector('mat-progress-spinner')).toBeNull();
		expect(host.deleted).not.toHaveBeenCalled();
	});

	it('should stay focusable while disabled', async () => {
		await render({ busy: true });

		expect(button()!.disabled).toBe(false);
		button()!.focus();
		expect(document.activeElement).toBe(button());
	});
});
