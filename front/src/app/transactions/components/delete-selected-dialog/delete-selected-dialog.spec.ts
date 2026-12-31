import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { provideLocale } from '../../../core/providers/locale.providers';
import { DeleteSelectedDialog, DeleteSelectedDialogData } from './delete-selected-dialog';
import { isDisabled } from '../../../shared/button/testing/is-disabled';

registerLocaleData(localePt);

describe('DeleteSelectedDialog', () => {
	let ref: MatDialogRef<DeleteSelectedDialog, boolean>;
	let deleteRequest: ReturnType<typeof vi.fn<DeleteSelectedDialogData['delete']>>;
	let closed: ReturnType<typeof vi.fn<(result: boolean | undefined) => void>>;

	async function render(data: Partial<DeleteSelectedDialogData> = {}) {
		deleteRequest = vi.fn<DeleteSelectedDialogData['delete']>(data.delete ?? (() => of({ deleted: 3 })));
		closed = vi.fn<(result: boolean | undefined) => void>();
		TestBed.configureTestingModule({ providers: [provideLocale()] });
		ref = TestBed.inject(MatDialog).open(DeleteSelectedDialog, {
			data: { count: 3, clickedCount: 3, ...data, delete: deleteRequest },
		});
		ref.afterClosed().subscribe(closed);
		await settle();
	}

	/** Lets the dialog render, move the focus and finish closing. */
	async function settle() {
		TestBed.tick();
		await new Promise((resolve) => setTimeout(resolve, 200));
		TestBed.tick();
	}

	afterEach(() => {
		TestBed.inject(MatDialog).closeAll();
		vi.restoreAllMocks();
	});

	function dialog() {
		return document.querySelector<HTMLElement>('mat-dialog-container');
	}

	function title() {
		return dialog()?.querySelector('h2')?.textContent?.trim();
	}

	function paragraphs() {
		return Array.from(dialog()!.querySelectorAll('p'), (p) => p.textContent!.trim());
	}

	function button(label: 'Cancelar' | 'Excluir') {
		return Array.from(dialog()!.querySelectorAll('button')).find((b) => b.textContent!.trim() === label)!;
	}

	async function click(label: 'Cancelar' | 'Excluir') {
		button(label).click();
		await settle();
	}

	async function pressEscape() {
		document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
		await settle();
	}

	async function clickOutside() {
		document.querySelector<HTMLElement>('.cdk-overlay-backdrop')!.click();
		await settle();
	}

	it.each([
		[1, 'Excluir 1 transação?'],
		[3, 'Excluir 3 transações?'],
		[2000, 'Excluir 2.000 transações?'],
	])('should ask about %i in the title', async (count, text) => {
		await render({ count, clickedCount: count });

		expect(title()).toBe(text);
		expect(paragraphs()).toEqual(['Esta ação não pode ser desfeita.']);
	});

	it.each([
		[1, 'A lista mudou: era 1 selecionada.'],
		[2000, 'A lista mudou: eram 2.000 selecionadas.'],
	])('should warn that the list changed when the button showed %i', async (clickedCount, warning) => {
		await render({ count: 3, clickedCount });

		expect(paragraphs()).toEqual(['Esta ação não pode ser desfeita.', warning]);
	});

	it('should delete with the button of danger (FR-018)', async () => {
		await render();

		expect(button('Excluir').classList).toContain('danger');
	});

	it('should start with the focus on "Cancelar"', async () => {
		// jsdom lays nothing out, and the CDK only focuses what takes up room.
		vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);

		await render();

		expect(document.activeElement).toBe(button('Cancelar'));
	});

	it.each([
		['"Cancelar"', () => click('Cancelar')],
		['Esc', pressEscape],
		['a click outside', clickOutside],
	])('should close without deleting on %s', async (_, leave) => {
		await render();

		await leave();

		expect(dialog()).toBeNull();
		expect(closed).toHaveBeenCalledOnce();
		expect(closed.mock.calls[0][0]).toBeFalsy();
		expect(deleteRequest).not.toHaveBeenCalled();
	});

	it('should close with success once the deletion is accepted', async () => {
		await render();

		await click('Excluir');

		expect(deleteRequest).toHaveBeenCalledOnce();
		expect(dialog()).toBeNull();
		expect(closed).toHaveBeenCalledExactlyOnceWith(true);
	});

	it('should stay open, without repeating, until the API answers', async () => {
		const response = new Subject<unknown>();
		await render({ delete: () => response });

		await click('Excluir');

		const confirm = () => dialog()!.querySelector<HTMLButtonElement>('mat-dialog-actions button:last-child')!;
		expect(confirm().querySelector('mat-progress-spinner')).not.toBeNull();
		expect(confirm().getAttribute('aria-disabled')).toBe('true');
		expect(isDisabled(button('Cancelar'))).toBe(true);

		confirm().click();
		button('Cancelar').click();
		await pressEscape();
		await clickOutside();

		expect(deleteRequest).toHaveBeenCalledOnce();
		expect(closed).not.toHaveBeenCalled();
		expect(dialog()).not.toBeNull();

		response.next({ deleted: 3 });
		response.complete();
		await settle();

		expect(closed).toHaveBeenCalledExactlyOnceWith(true);
	});

	it('should keep the focus on "Excluir" while waiting and after a failure, for Tab not to reach the page behind', async () => {
		const response = new Subject<unknown>();
		await render({ delete: () => response });
		const confirm = button('Excluir');
		await click('Excluir');

		confirm.blur();
		confirm.focus();
		expect(document.activeElement).toBe(confirm);

		response.error(new Error('refused'));
		await settle();
		expect(document.activeElement).toBe(confirm);
	});

	it('should stay open after a failure, ready to ask for the same again', async () => {
		let response = new Subject<unknown>();
		await render({ delete: () => (response = new Subject<unknown>()) });

		await click('Excluir');
		response.error(new Error('refused'));
		await settle();

		expect(closed).not.toHaveBeenCalled();
		expect(button('Excluir').getAttribute('aria-disabled')).toBeNull();
		expect(isDisabled(button('Cancelar'))).toBe(false);
		expect(dialog()!.querySelector('mat-progress-spinner')).toBeNull();

		await click('Excluir');
		expect(deleteRequest).toHaveBeenCalledTimes(2);
		response.next({ deleted: 3 });
		await settle();

		expect(closed).toHaveBeenCalledExactlyOnceWith(true);
	});

	it.each([
		['Esc', pressEscape],
		['a click outside', clickOutside],
	])('should close again on %s after a failure', async (_, leave) => {
		const response = new Subject<unknown>();
		await render({ delete: () => response });
		await click('Excluir');
		response.error(new Error('refused'));
		await settle();

		await leave();

		expect(dialog()).toBeNull();
		expect(closed.mock.calls[0][0]).toBeFalsy();
	});
});
