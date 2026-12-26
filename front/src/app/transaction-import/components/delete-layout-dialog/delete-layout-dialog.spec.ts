import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { DeleteLayoutDialog, DeleteLayoutDialogData } from './delete-layout-dialog';

describe('DeleteLayoutDialog', () => {
	let ref: MatDialogRef<DeleteLayoutDialog, boolean>;
	let deleteRequest: ReturnType<typeof vi.fn<DeleteLayoutDialogData['delete']>>;
	let closed: ReturnType<typeof vi.fn<(result: boolean | undefined) => void>>;

	async function render(data: Partial<DeleteLayoutDialogData> = {}) {
		deleteRequest = vi.fn<DeleteLayoutDialogData['delete']>(data.delete ?? (() => of(null)));
		closed = vi.fn<(result: boolean | undefined) => void>();
		ref = TestBed.inject(MatDialog).open(DeleteLayoutDialog, {
			data: { name: 'Extrato antigo', ...data, delete: deleteRequest },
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

	it('should ask about the layout by its name, and say why it cannot be undone (scenario 38)', async () => {
		await render();

		expect(title()).toBe('Excluir o layout Extrato antigo?');
		expect(paragraphs()).toEqual([
			'Esta ação não pode ser desfeita.',
			'Um layout sem a coluna da descrição não pode ser restaurado.',
		]);
	});

	it('should show the name of the layout as plain text', async () => {
		await render({ name: '<b>teste</b>' });

		expect(title()).toBe('Excluir o layout <b>teste</b>?');
		expect(dialog()!.querySelector('b')).toBeNull();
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
		expect(confirm().disabled).toBe(true);
		expect(button('Cancelar').disabled).toBe(true);

		confirm().click();
		button('Cancelar').click();
		await pressEscape();
		await clickOutside();

		expect(deleteRequest).toHaveBeenCalledOnce();
		expect(closed).not.toHaveBeenCalled();
		expect(dialog()).not.toBeNull();

		response.next(null);
		response.complete();
		await settle();

		expect(closed).toHaveBeenCalledExactlyOnceWith(true);
	});

	it('should stay open after a failure, ready to ask for the same again', async () => {
		let response = new Subject<unknown>();
		await render({ delete: () => (response = new Subject<unknown>()) });

		await click('Excluir');
		response.error(new Error('refused'));
		await settle();

		expect(closed).not.toHaveBeenCalled();
		expect(button('Excluir').disabled).toBe(false);
		expect(button('Cancelar').disabled).toBe(false);
		expect(dialog()!.querySelector('mat-progress-spinner')).toBeNull();

		await click('Excluir');
		expect(deleteRequest).toHaveBeenCalledTimes(2);
		response.next(null);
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
