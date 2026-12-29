import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { defer, Subject } from 'rxjs';
import { RowSaving, rowSaving } from './row-saving';

const FAILED = 'Não foi possível salvar a conta.';
const RESTORE_FAILED = 'Não foi possível restaurar a conta.';

describe('rowSaving', () => {
	let snackBar: { open: ReturnType<typeof vi.fn> };
	let reload: ReturnType<typeof vi.fn<() => void>>;
	let missing: ReturnType<typeof vi.fn<() => void>>;
	let saving: RowSaving;
	let response: Subject<unknown>;

	beforeEach(() => {
		snackBar = { open: vi.fn() };
		reload = vi.fn<() => void>();
		missing = vi.fn<() => void>();
		response = new Subject();
		TestBed.configureTestingModule({ providers: [{ provide: MatSnackBar, useValue: snackBar }] });
		saving = TestBed.runInInjectionContext(() => rowSaving({ reload, failed: FAILED, missing }));
	});

	function refusal(detail?: string) {
		return new HttpErrorResponse({ status: 400, error: detail ? { detail } : null });
	}

	describe('save', () => {
		it('should only send the request when it is subscribed, and say nothing until the API answers', () => {
			const save = saving.save(response, 'Conta salva.');
			expect(response.observed).toBe(false);

			save.subscribe();
			expect(response.observed).toBe(true);
			expect(snackBar.open).not.toHaveBeenCalled();
			expect(reload).not.toHaveBeenCalled();
		});

		it('should say that it was done, read the list again and hand the answer over', () => {
			const next = vi.fn();
			saving.save(response, 'Conta salva.').subscribe(next);

			response.next({ id: '1' });

			expect(snackBar.open.mock.calls).toEqual([['Conta salva.', undefined, { duration: 3000 }]]);
			expect(reload).toHaveBeenCalledOnce();
			expect(next).toHaveBeenCalledWith({ id: '1' });
		});

		it('should ask for the message only once the API accepts, before the list is read again', () => {
			const done = vi.fn(() => {
				expect(reload).not.toHaveBeenCalled();
				return { text: 'Conta salva, mas escondida.', duration: 5000 };
			});
			saving.save(response, done).subscribe();
			expect(done).not.toHaveBeenCalled();

			response.next({});

			expect(snackBar.open.mock.calls).toEqual([['Conta salva, mas escondida.', undefined, { duration: 5000 }]]);
			expect(reload).toHaveBeenCalledOnce();
		});

		it.each([
			['the reason the API gives', 'O nome não pode ser vazio.', 'O nome não pode ser vazio.'],
			['the message of the page without one', undefined, FAILED],
		])('should show %s on a refusal, without reading the list, and hand the error over', (_, detail, message) => {
			const error = vi.fn();
			saving.save(response, 'Conta salva.').subscribe({ error });

			response.error(refusal(detail));

			expect(snackBar.open.mock.calls).toEqual([[message, 'Fechar', { duration: 5000 }]]);
			expect(reload).not.toHaveBeenCalled();
			expect(error).toHaveBeenCalledOnce();
		});

		it('should not read the page again after it was left', () => {
			saving.save(response, 'Conta salva.').subscribe({ error: () => undefined });
			TestBed.resetTestingModule();

			response.error(new HttpErrorResponse({ status: 404 }));

			expect(snackBar.open).toHaveBeenCalledOnce();
			expect(missing).not.toHaveBeenCalled();
		});

		it.each([
			[404, 1],
			[400, 0],
			[500, 0],
			[0, 0],
		])('should read the page again only when something no longer exists (%i)', (status, times) => {
			saving.save(response, 'Conta salva.').subscribe({ error: () => undefined });

			response.error(new HttpErrorResponse({ status }));

			expect(missing).toHaveBeenCalledTimes(times);
			expect(reload).not.toHaveBeenCalled();
		});
	});

	describe('restore', () => {
		it('should send the request at once, and count the ones under way, which may overlap', () => {
			const other = new Subject();
			expect(saving.restoring()).toBe(0);

			saving.restore(response, 'Conta restaurada.', RESTORE_FAILED);
			saving.restore(other, 'Conta restaurada.', RESTORE_FAILED);
			expect(saving.restoring()).toBe(2);

			response.next({});
			response.complete();
			expect(saving.restoring()).toBe(1);
			expect(snackBar.open.mock.calls).toEqual([['Conta restaurada.', undefined, { duration: 3000 }]]);
			expect(reload).toHaveBeenCalledOnce();

			other.error(refusal());
			expect(saving.restoring()).toBe(0);
		});

		it.each([
			['the reason the API gives after it', 'Categoria não encontrada.', `${RESTORE_FAILED} Categoria não encontrada.`],
			['only its own message without a reason', undefined, RESTORE_FAILED],
		])('should show %s on a refusal, without offering to try again', (_, detail, message) => {
			saving.restore(response, 'Conta restaurada.', RESTORE_FAILED);

			response.error(refusal(detail));

			expect(snackBar.open.mock.calls).toEqual([[message, 'Fechar', { duration: 5000 }]]);
			expect(reload).not.toHaveBeenCalled();
		});

		it.each([
			['there is no answer', new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') })],
			['the API fails', new HttpErrorResponse({ status: 500, error: { detail: 'Ocorreu um erro inesperado.' } })],
		])('should offer to try again, as many times as it takes, when %s', (_, failure) => {
			const actions: Subject<void>[] = [];
			snackBar.open.mockImplementation(() => {
				const action = new Subject<void>();
				actions.push(action);
				return { onAction: () => action };
			});
			const answers: Subject<unknown>[] = [];
			const request = defer(() => {
				const answer = new Subject();
				answers.push(answer);
				return answer;
			});

			saving.restore(request, 'Conta restaurada.', RESTORE_FAILED);
			answers[0].error(failure);
			expect(snackBar.open.mock.calls).toEqual([[RESTORE_FAILED, 'Tentar de novo', { duration: 10000 }]]);
			expect(saving.restoring()).toBe(0);
			expect(answers).toHaveLength(1);

			actions[0].next();
			expect(answers).toHaveLength(2);
			expect(saving.restoring()).toBe(1);
			answers[1].error(failure);
			expect(snackBar.open).toHaveBeenCalledTimes(2);
			expect(snackBar.open).toHaveBeenLastCalledWith(RESTORE_FAILED, 'Tentar de novo', { duration: 10000 });
			expect(reload).not.toHaveBeenCalled();

			actions[1].next();
			answers[2].next({});
			answers[2].complete();
			expect(snackBar.open).toHaveBeenLastCalledWith('Conta restaurada.', undefined, { duration: 3000 });
			expect(reload).toHaveBeenCalledOnce();
			expect(saving.restoring()).toBe(0);
		});
	});

	it('should show the error of another request of the page', () => {
		saving.showError(refusal('Conta não encontrada.'), 'Não foi possível excluir.');
		expect(snackBar.open).toHaveBeenLastCalledWith('Conta não encontrada.', 'Fechar', { duration: 5000 });

		saving.showError(refusal(), 'Não foi possível excluir.');
		expect(snackBar.open).toHaveBeenLastCalledWith('Não foi possível excluir.', 'Fechar', { duration: 5000 });
	});
});
