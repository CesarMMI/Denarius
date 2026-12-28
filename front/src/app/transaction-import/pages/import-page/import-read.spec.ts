import { signal } from '@angular/core';
import { initialReadingDraft, ReadingDraft } from '../../reading/reading-draft';
import { buildImportPreviewLine, buildImportReading } from '../../testing/import-fixtures';
import { ImportPreviewLine } from '../../types/import-preview-response';
import { ImportRead } from './import-read';

const EXTRATO = new File(['x'], 'extrato.csv');
const PADARIA = buildImportPreviewLine({ line: 1, description: 'PADARIA' });
const PIX = buildImportPreviewLine({ line: 2, description: 'PIX', value: 100 });
const INVALID = buildImportPreviewLine({ line: 3, error: 'Valor inválido.' });

function setup() {
	const file = signal<File | null>(EXTRATO);
	const draft = signal<ReadingDraft>(initialReadingDraft());
	const accountId = signal<string | null>('conta');
	const categoryId = signal<string | null>('outros');
	const read = new ImportRead(file, { draft, accountId, categoryId });
	let drops = 0;
	read.dropped.subscribe(() => drops++);

	return {
		file,
		draft,
		accountId,
		categoryId,
		read,
		drops: () => drops,
		/** The API answers the read on its way. */
		answer: (...lines: ImportPreviewLine[]) => read.apply(read.request()!, { lines }),
		/** The person changes the definition. */
		change: (changes: Partial<ReadingDraft>) => {
			draft.update((current) => ({ ...current, ...changes }));
			read.changeDefinition();
		},
		chooseAccount: (id: string) => {
			accountId.set(id);
			read.changeAccount();
		},
	};
}

/** The file already read: one valid line for the account, another valid one and an invalid one. */
function withPreview(...lines: ImportPreviewLine[]) {
	const context = setup();
	context.read.start('new');
	context.answer(...(lines.length ? lines : [PADARIA, PIX, INVALID]));
	return context;
}

describe('ImportRead', () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	describe('asking for the read', () => {
		it('should ask with the file, the definition and the account of the screen', () => {
			const { read } = setup();
			expect(read.request()).toBeUndefined();
			read.start('new');
			expect(read.request()).toEqual({
				file: EXTRATO,
				draft: initialReadingDraft(),
				reading: buildImportReading(),
				accountId: 'conta',
				kind: 'new',
			});
		});

		it('should ask for nothing without a file or with an invalid definition', () => {
			const { read, file, draft } = setup();
			file.set(null);
			read.start('new');
			expect(read.request()).toBeUndefined();

			file.set(EXTRATO);
			draft.update((current) => ({ ...current, valueColumn: null }));
			read.start('new');
			expect(read.request()).toBeUndefined();
		});

		it('should say it is reading, and not that it checks the duplicates, until the answer', () => {
			const { read, answer } = setup();
			expect(read.reading()).toBe(false);
			read.start('new');
			expect([read.reading(), read.checking(), read.stale(), read.done()]).toEqual([true, false, false, false]);

			answer(PADARIA);
			expect([read.reading(), read.checking(), read.stale(), read.done()]).toEqual([false, false, false, true]);
		});
	});

	describe('the answer', () => {
		it('should bring the preview, with the account and the category of the screen', () => {
			const { read } = withPreview();
			const preview = read.preview()!;
			expect(preview.counts()).toMatchObject({ all: 3, invalid: 1 });
			expect(preview.accountId()).toBe('conta');
			expect(preview.defaultCategoryId()).toBe('outros');
			expect(read.ready()).toBe(true);
		});

		it('should be ignored when it is not the one of the last read', () => {
			const { read, answer } = setup();
			read.start('new');
			const first = read.request()!;
			read.start('new');
			read.apply(first, { lines: [PIX] });
			expect(read.preview()).toBeNull();
			expect(read.reading()).toBe(true);

			answer(PADARIA);
			expect(read.preview()!.rows.map((row) => row.description)).toEqual(['PADARIA']);
			read.fail(first);
			expect(read.fileFailure()).toBeNull();
		});

		it('should keep the filter from one preview to the next, even after a time with none (FR-031)', () => {
			const { read, answer } = withPreview();
			read.preview()!.filter.set('invalid');
			read.discard();
			read.start('new');
			answer(PADARIA);
			expect(read.preview()!.filter()).toBe('invalid');
		});
	});

	describe('changing the definition (FR-031)', () => {
		it('should read only after the pause, with the preview still in view but stale', () => {
			const { read, change, answer } = withPreview();
			const before = read.preview();
			change({ invertSign: true });
			expect(read.preview()).toBe(before);
			expect([read.stale(), read.done(), read.ready()]).toEqual([true, false, false]);

			vi.advanceTimersByTime(499);
			expect(read.request()?.kind).toBe('new');
			vi.advanceTimersByTime(1);
			expect(read.request()).toMatchObject({ kind: 'definition', reading: { invertSign: true } });
			expect(read.preview()).toBe(before);
			expect([read.stale(), read.reading()]).toEqual([true, true]);

			answer(PIX);
			expect(read.preview()).not.toBe(before);
			expect([read.stale(), read.done(), read.ready()]).toEqual([false, true, true]);
		});

		it('should start the pause again at each change', () => {
			const { read, change } = withPreview();
			change({ invertSign: true });
			vi.advanceTimersByTime(400);
			change({ skippedLines: 2 });
			vi.advanceTimersByTime(400);
			expect(read.request()?.kind).toBe('new');
			vi.advanceTimersByTime(100);
			expect(read.request()?.reading).toMatchObject({ invertSign: true, skippedLines: 2 });
		});

		it('should read nothing when the pause ends with the definition of the preview', () => {
			const { read, change } = withPreview();
			const request = read.request();
			change({ invertSign: true });
			change({ invertSign: false });
			vi.advanceTimersByTime(500);
			expect(read.request()).toBe(request);
			expect([read.stale(), read.ready()]).toEqual([false, true]);
		});

		it('should drop the read of another definition when it goes back to the one of the preview', () => {
			const { read, change, drops } = withPreview();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			const other = read.request()!;
			change({ invertSign: false });
			vi.advanceTimersByTime(500);
			expect(read.request()).toBeUndefined();
			expect(drops()).toBe(1);
			expect([read.stale(), read.ready()]).toEqual([false, true]);

			read.apply(other, { lines: [PIX] });
			expect(read.preview()!.counts().all).toBe(3);
		});

		it('should take everything off, with no pause, while the definition is invalid', () => {
			const { read, change, drops } = withPreview();
			change({ valueColumn: null });
			expect(read.preview()).toBeNull();
			expect(read.request()).toBeUndefined();
			expect(drops()).toBe(1);
			vi.advanceTimersByTime(500);
			expect([read.stale(), read.reading()]).toEqual([false, false]);
		});

		it('should not read once the page is gone', () => {
			const { read, change } = withPreview();
			change({ invertSign: true });
			read.stop();
			vi.advanceTimersByTime(500);
			expect(read.request()?.kind).toBe('new');
		});
	});

	describe('changing the account (FR-032)', () => {
		it('should read again, with the definition of the preview, and keep the preview and the adjustments', () => {
			const { read, chooseAccount, answer } = withPreview();
			const preview = read.preview()!;
			preview.setSelected(1, false);
			chooseAccount('outra');
			expect(read.request()).toMatchObject({ kind: 'account', accountId: 'outra', reading: buildImportReading() });
			expect([read.checking(), read.reading(), read.stale()]).toEqual([true, false, false]);
			expect([read.done(), read.ready()]).toEqual([true, false]);
			expect(preview.accountId()).toBe('outra');

			answer(PADARIA, PIX, INVALID);
			expect(read.preview()).toBe(preview);
			expect(preview.entries().map((entry) => entry.selected)).toEqual([true, false, false]);
			expect([read.checking(), read.ready()]).toEqual([false, true]);
		});

		it('should take lines that are not the ones in view as a new preview', () => {
			const { read, chooseAccount, answer } = withPreview();
			const preview = read.preview();
			chooseAccount('outra');
			answer(PIX);
			expect(read.preview()).not.toBe(preview);
			expect(read.preview()!.accountId()).toBe('outra');
			expect(read.ready()).toBe(true);
		});

		it('should not read a preview without a valid line, nor without a preview', () => {
			const invalid = withPreview(INVALID);
			const request = invalid.read.request();
			invalid.chooseAccount('outra');
			expect(invalid.read.request()).toBe(request);

			const none = setup();
			none.chooseAccount('outra');
			expect(none.read.request()).toBeUndefined();
		});

		it('should ask again for the read on its way, with the new account and the same reason', () => {
			const { read, chooseAccount } = setup();
			read.start('new');
			const first = read.request()!;
			chooseAccount('outra');
			expect(read.request()).toEqual({ ...first, accountId: 'outra' });
			expect(read.request()).not.toBe(first);
		});

		it('should end the pause, so one read leads the definition and the account', () => {
			const { read, chooseAccount, change } = withPreview();
			change({ invertSign: true });
			chooseAccount('outra');
			const request = read.request();
			expect(request).toMatchObject({ kind: 'definition', accountId: 'outra', reading: { invertSign: true } });
			vi.advanceTimersByTime(500);
			expect(read.request()).toBe(request);
		});
	});

	describe('changing the account around the definition', () => {
		it('should read only for the account when the definition is back to the one of the preview', () => {
			const { read, change, chooseAccount } = withPreview();
			change({ invertSign: true });
			change({ invertSign: false });
			chooseAccount('outra');
			expect(read.request()).toMatchObject({ kind: 'account', accountId: 'outra' });
			expect(read.stale()).toBe(false);
		});

		it('should not drop the check of the account when the definition changes and goes back', () => {
			const { read, change, chooseAccount, answer, drops } = withPreview();
			chooseAccount('outra');
			const check = read.request();
			change({ invertSign: true });
			change({ invertSign: false });
			vi.advanceTimersByTime(500);
			expect(read.request()).toBe(check);
			expect(drops()).toBe(0);

			answer(PADARIA, PIX, INVALID);
			expect(read.ready()).toBe(true);
		});
	});

	describe('changing the default category', () => {
		it('should give it to the rows, with no read', () => {
			const { read, categoryId } = withPreview();
			const request = read.request();
			categoryId.set('mercado');
			read.changeCategory();
			expect(read.preview()!.entries()[0].categoryId).toBe('mercado');
			expect(read.request()).toBe(request);
		});
	});

	describe('a failure (FR-033)', () => {
		it('should take the preview off and offer to try again', () => {
			const { read, change, answer } = withPreview();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			read.fail(read.request()!);
			expect(read.preview()).toBeNull();
			expect(read.fileFailure()).toMatchObject({ message: 'Não foi possível ler o arquivo.', retry: true });
			expect(read.checkFailure()).toBeNull();
			expect([read.reading(), read.done()]).toEqual([false, false]);

			read.retry();
			expect(read.fileFailure()).toBeNull();
			expect(read.request()?.kind).toBe('definition');
			answer(PIX);
			expect(read.done()).toBe(true);
		});

		it('should show the reason of a refusal, which trying again would not change', () => {
			const { read } = setup();
			read.start('new');
			read.fail(read.request()!, 'O arquivo está vazio.');
			expect(read.fileFailure()).toMatchObject({ message: 'O arquivo está vazio.', retry: false });
		});

		it('should keep the preview when it was the read for the account, with nothing ready to import', () => {
			const { read, chooseAccount, answer } = withPreview();
			chooseAccount('outra');
			read.fail(read.request()!);
			expect(read.preview()).not.toBeNull();
			expect(read.checkFailure()).toMatchObject({ message: 'Não foi possível verificar as duplicadas.', retry: true });
			expect(read.fileFailure()).toBeNull();
			expect([read.done(), read.ready(), read.checking()]).toEqual([true, false, false]);

			read.retry();
			expect(read.request()?.kind).toBe('account');
			answer(PADARIA, PIX, INVALID);
			expect(read.ready()).toBe(true);
		});

		it('should offer to try again a refused read for the account too, with the reason', () => {
			const { read, chooseAccount } = withPreview();
			chooseAccount('outra');
			read.fail(read.request()!, 'Conta não encontrada.');
			expect(read.checkFailure()).toMatchObject({ message: 'Conta não encontrada.', retry: true });
		});

		it('should ask for nothing on trying again without a failure', () => {
			const { read } = setup();
			read.retry();
			expect(read.request()).toBeUndefined();
		});
	});

	describe('the check of the duplicates, for screen readers (FR-024)', () => {
		it('should go from none to checking, and to done or failed', () => {
			const { read, chooseAccount, answer } = withPreview();
			expect(read.checkStatus()).toBeNull();
			chooseAccount('outra');
			expect(read.checkStatus()).toBe('checking');
			answer(PADARIA, PIX, INVALID);
			expect(read.checkStatus()).toBe('done');

			chooseAccount('conta');
			read.fail(read.request()!);
			expect(read.checkStatus()).toBe('failed');
		});
	});

	describe('discarding', () => {
		it('should take the preview, the pause, the read and the failure off', () => {
			const { read, change, drops } = withPreview();
			change({ invertSign: true });
			read.discard();
			vi.advanceTimersByTime(500);
			expect(read.preview()).toBeNull();
			expect(read.request()).toBeUndefined();
			expect(drops()).toBe(1);
			expect([read.stale(), read.reading(), read.done(), read.ready()]).toEqual([false, false, false, false]);

			read.start('new');
			read.fail(read.request()!);
			read.discard();
			expect(read.fileFailure()).toBeNull();
		});
	});

	describe('adjustments that were dropped (FR-071)', () => {
		function withAdjustment(...lines: ImportPreviewLine[]) {
			const context = withPreview(...lines);
			context.read.preview()!.setSelected(0, false);
			expect(context.read.adjustmentsDropped()).toBe(false);
			return context;
		}

		it('should say so once a read with another definition brings a new preview, and not before', () => {
			const { read, change, answer } = withAdjustment();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			expect(read.adjustmentsDropped()).toBe(false);

			answer(PADARIA, PIX);
			expect(read.adjustmentsDropped()).toBe(true);
		});

		it('should keep saying so through the next reads, until the person adjusts a row again', () => {
			const { read, change, answer } = withAdjustment();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			answer(PADARIA, PIX);
			change({ invertSign: false });
			vi.advanceTimersByTime(500);
			answer(PADARIA, PIX);
			expect(read.adjustmentsDropped()).toBe(true);

			read.preview()!.setSelected(0, false);
			expect(read.adjustmentsDropped()).toBe(false);
		});

		it.each<[string, (context: ReturnType<typeof withPreview>) => void]>([
			['an invalid definition takes the preview off', ({ change }) => change({ valueColumn: null })],
			['a file or a layout is chosen', ({ read }) => read.discard()],
			[
				'the read fails',
				({ read, change }) => {
					change({ invertSign: true });
					vi.advanceTimersByTime(500);
					read.fail(read.request()!);
				},
			],
			[
				'the file changed and the read for the account brings other lines',
				({ chooseAccount, answer }) => {
					chooseAccount('poupanca');
					answer(PIX);
				},
			],
		])('should say so when %s', (_, drop) => {
			const context = withAdjustment();
			drop(context);
			expect(context.read.adjustmentsDropped()).toBe(true);
		});

		it('should say nothing when the definition goes back to the one of the preview, which keeps them', () => {
			const { read, change } = withAdjustment();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			change({ invertSign: false });
			vi.advanceTimersByTime(500);
			expect(read.adjustmentsDropped()).toBe(false);
			expect(read.preview()!.adjusted()).toBe(true);
		});

		it('should say nothing when only the account changes', () => {
			const { read, chooseAccount, answer } = withAdjustment();
			chooseAccount('poupanca');
			answer(PADARIA, PIX, INVALID);
			expect(read.adjustmentsDropped()).toBe(false);
		});

		it('should say nothing when there was no adjustment to drop', () => {
			const { read, change, answer } = withPreview();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			answer(PADARIA, PIX);
			expect(read.adjustmentsDropped()).toBe(false);
		});
	});

	describe('going back to the layout (FR-036)', () => {
		it('should read nothing, and end the pause, when the preview is of that definition', () => {
			const { read, change, draft } = withPreview();
			const [request, preview] = [read.request(), read.preview()];
			change({ invertSign: true });
			draft.set(initialReadingDraft());
			read.restore();
			vi.advanceTimersByTime(500);
			expect(read.request()).toBe(request);
			expect(read.preview()).toBe(preview);
			expect(read.ready()).toBe(true);
		});

		it('should drop the read of another definition, which may be on its way', () => {
			const { read, change, draft, drops } = withPreview();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			draft.set(initialReadingDraft());
			read.restore();
			expect(read.request()).toBeUndefined();
			expect(drops()).toBe(1);
		});

		it('should read with the definition when there is no preview of it', () => {
			const { read, change, draft } = withPreview();
			change({ valueColumn: null });
			draft.set({ ...initialReadingDraft(), skippedLines: 1 });
			read.restore();
			expect(read.request()).toMatchObject({ kind: 'definition', reading: { skippedLines: 1 } });
		});

		it('should read once, with the definition and the account, when the preview is of another definition', () => {
			const { read, change, answer, draft, accountId } = withPreview();
			change({ invertSign: true });
			vi.advanceTimersByTime(500);
			answer(PIX);
			draft.set(initialReadingDraft());
			accountId.set('do-layout');
			read.restore();
			expect(read.request()).toMatchObject({
				kind: 'definition',
				accountId: 'do-layout',
				reading: { invertSign: false },
			});
			expect([read.stale(), read.ready()]).toEqual([true, false]);
		});

		it('should read for the account when it goes back to another one', () => {
			const { read, accountId } = withPreview();
			accountId.set('do-layout');
			read.restore();
			expect(read.preview()!.accountId()).toBe('do-layout');
			expect(read.request()).toMatchObject({ kind: 'account', accountId: 'do-layout' });
		});

		it('should not read for an account that went empty, and wait for one', () => {
			const { read, accountId, chooseAccount } = withPreview();
			const request = read.request();
			accountId.set(null);
			read.restore();
			expect(read.preview()!.accountId()).toBeNull();
			expect(read.request()).toBe(request);
			expect(read.ready()).toBe(false);

			chooseAccount('conta');
			expect(read.request()?.kind).toBe('account');
		});

		it('should give the category back to the rows, and leave the reasons of the API when nothing changed', () => {
			const { read, categoryId } = withPreview();
			read.preview()!.applyBatchErrors({ 'items[0]': ['Categoria não encontrada.'] });
			read.restore();
			expect(read.preview()!.entries()[0].warnings).toEqual(['Categoria não encontrada.']);

			categoryId.set('do-layout');
			read.restore();
			expect(read.preview()!.entries()[0].categoryId).toBe('do-layout');
			expect(read.preview()!.entries()[0].warnings).toEqual([]);
		});
	});
});
