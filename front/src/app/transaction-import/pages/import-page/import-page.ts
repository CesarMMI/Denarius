import { LiveAnnouncer } from '@angular/cdk/a11y';
import { formatCurrency, formatNumber } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, LOCALE_ID, linkedSignal, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { tap } from 'rxjs';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ConfirmDialog, ConfirmDialogData } from '../../components/confirm-dialog/confirm-dialog';
import { ImportMappingComponent } from '../../components/import-mapping/import-mapping';
import { ImportPreviewTable } from '../../components/import-preview-table/import-preview-table';
import { buildRows, readImportFile, suggestMapping } from '../../parsing/import-file';
import { TransactionBatchService } from '../../services/transaction-batch.service';
import { ImportFile, ImportMapping, ImportReadResult } from '../../types/import';
import { BatchProblemDetails } from '../../types/transaction-batch';
import { ImportPreview } from './import-preview';

@Component({
	selector: 'app-import-page',
	templateUrl: './import-page.html',
	styleUrl: './import-page.scss',
	host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
	imports: [
		ImportMappingComponent,
		ImportPreviewTable,
		MatButtonModule,
		MatCardModule,
		MatFormFieldModule,
		MatIconModule,
		MatProgressBarModule,
		MatProgressSpinnerModule,
		MatSelectModule,
		PageHeader,
		RouterLink,
	],
})
export class ImportPage {
	private readonly accountListService = inject(AccountListService);
	private readonly categoryListService = inject(CategoryListService);
	private readonly batchService = inject(TransactionBatchService);

	/** Every account and category, through every page: the page asks for one of each, and the rows list the categories. */
	protected readonly accounts = rxResource({ stream: () => this.accountListService.listAll() });
	protected readonly categories = rxResource({ stream: () => this.categoryListService.listAll() });
	protected readonly accountList = computed(() => (this.accounts.hasValue() ? this.accounts.value() : []));
	protected readonly categoryList = computed(() => (this.categories.hasValue() ? this.categories.value() : []));

	protected readonly fileName = signal('');
	protected readonly fileError = signal('');
	/** The file read; `null` until one is, and again after a refusal. */
	protected readonly file = signal<ImportFile | null>(null);
	/** Reading a file starts from the suggestion for it, and every change of the person is a whole new mapping. */
	protected readonly mapping = linkedSignal<ImportFile | null, ImportMapping | null>({
		source: this.file,
		computation: (file) => (file ? suggestMapping(file, file.suggestedHeader) : null),
	});
	/**
	 * The preview of the rows read with the mapping. A new file or mapping reads the rows again and drops what the
	 * person adjusted in them (FR-002, FR-006); the account and the default category stay.
	 */
	protected readonly preview = linkedSignal<{ file: ImportFile; mapping: ImportMapping } | null, ImportPreview | null>({
		source: () => {
			const file = this.file();
			const mapping = this.mapping();
			return file && mapping ? { file, mapping } : null;
		},
		// Untracked: the preview sets its own signals when built, which a computation may not do.
		computation: (source, previous) =>
			untracked(() => {
				if (!source) return null;
				const next = new ImportPreview(buildRows(source.file, source.mapping));
				const before = previous?.value;
				if (before) {
					next.accountId.set(before.accountId());
					next.defaultCategoryId.set(before.defaultCategoryId());
				}
				return next;
			}),
	});

	/**
	 * Asks the API about the valid rows once there is an account, and again when the account or the rows change.
	 * Only the answer for the preview and the account in use applies: a previous request is cancelled.
	 */
	protected readonly check = rxResource({
		params: () => {
			const preview = this.preview();
			const items = preview?.checkItems() ?? [];
			return preview && items.length ? { preview, items } : undefined;
		},
		stream: ({ params: { preview, items } }) =>
			this.batchService.checkDuplicates(items).pipe(tap((response) => preview.applyDuplicates(response))),
	});
	protected readonly checking = computed(() => this.check.isLoading());

	/** True from the confirmation until the API answers: nothing can change meanwhile (FR-019). */
	protected readonly importing = signal(false);
	/** Set once the API registered the batch, so leaving the page no longer asks to discard it (FR-023). */
	protected readonly imported = signal(false);

	private readonly summary = computed(() => this.preview()?.summary() ?? { count: 0, income: 0, expense: 0 });
	protected readonly importLabel = computed(() => {
		const { count } = this.summary();
		return count === 1 ? 'Importar 1 transação' : `Importar ${this.quantity(count)} transações`;
	});
	protected readonly canImport = computed(() => {
		const preview = this.preview();
		return (
			!!preview &&
			!!preview.accountId() &&
			!!preview.defaultCategoryId() &&
			this.check.status() === 'resolved' &&
			this.summary().count > 0 &&
			!this.importing()
		);
	});

	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);
	private readonly router = inject(Router);
	private readonly announcer = inject(LiveAnnouncer);
	private readonly locale = inject(LOCALE_ID);
	/** Whether a preview is on screen with no registered import: leaving then asks to discard it (FR-023). */
	readonly hasPendingImport = computed(() => !!this.preview() && !this.imported());
	private reads = 0;

	constructor() {
		// The progress of the check is a message for screen readers too (FR-024).
		effect(() => {
			const status = this.check.status();
			if (status === 'loading' || status === 'reloading') this.announcer.announce('Verificando possíveis duplicadas…');
			else if (status === 'resolved') this.announcer.announce('Verificação concluída.');
			else if (status === 'error') this.announcer.announce('Não foi possível verificar as duplicadas.');
		});
	}

	/** Closing or reloading the tab with a preview on screen asks the browser to warn first (FR-023). */
	protected warnBeforeUnload(event: BeforeUnloadEvent) {
		if (this.hasPendingImport()) event.preventDefault();
	}

	/** A quantity as the app writes numbers: "2.000". */
	private quantity(value: number) {
		return formatNumber(value, this.locale, '1.0-0');
	}

	protected cancel() {
		this.router.navigateByUrl('/transactions');
	}

	/** Asks to confirm, with the account and the totals, and only then sends the batch. */
	protected confirmImport() {
		const preview = this.preview();
		const account = this.accountList().find(({ id }) => id === preview?.accountId());
		if (!preview || !account || !this.canImport()) return;
		const { income, expense } = this.summary();
		const money = (value: number) => formatCurrency(value, this.locale, 'R$', 'BRL');
		const data: ConfirmDialogData = {
			title: `${this.importLabel()} na conta ${account.name}?`,
			message: `Entradas: ${money(income)}. Saídas: ${money(expense)}.`,
			confirmLabel: 'Importar',
		};
		this.dialog
			.open(ConfirmDialog, { data })
			.afterClosed()
			.subscribe((confirmed) => confirmed === true && this.send(preview, account.id));
	}

	private send(preview: ImportPreview, accountId: string) {
		preview.clearBatchErrors();
		this.importing.set(true);
		this.announcer.announce('Importando as transações…');
		this.batchService.create(preview.batchItems()).subscribe({
			next: ({ created }) => {
				this.imported.set(true);
				this.snackBar.open(
					created === 1 ? '1 transação importada.' : `${this.quantity(created)} transações importadas.`,
					undefined,
					{
						duration: 3000,
					},
				);
				this.router.navigate(['/transactions'], { queryParams: { accountId } });
			},
			error: (error: HttpErrorResponse) => {
				this.importing.set(false);
				const body = error.error as BatchProblemDetails | null;
				this.snackBar.open(body?.detail ?? 'Não foi possível importar as transações.', 'Fechar', { duration: 5000 });
				if (error.status === 400 && Object.keys(body?.errors ?? {}).some((key) => key.startsWith('items['))) {
					preview.applyBatchErrors(body?.errors);
				} else {
					// What was checked may no longer hold: check again before another import is allowed (FR-022).
					this.check.reload();
				}
			},
		});
	}

	protected reloadLists() {
		this.accounts.reload();
		this.categories.reload();
	}

	/** Reads the chosen file; the input is emptied so choosing the same file again reads it again (FR-002). */
	protected async readFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const chosen = input.files?.[0];
		input.value = '';
		if (!chosen) return;
		const read = ++this.reads;
		this.fileName.set(chosen.name);
		let result: ImportReadResult;
		try {
			result = await readImportFile(chosen);
		} catch {
			// The file went away after it was chosen: it is as good as refused, with no name to show.
			result = { ok: false, message: 'Não foi possível ler o arquivo. Escolha um arquivo CSV.' };
			if (read === this.reads) this.fileName.set('');
		}
		// Another file was chosen while this one was read: only the last counts.
		if (read !== this.reads) return;
		this.fileError.set(result.ok ? '' : result.message);
		this.file.set(result.ok ? result.file : null);
	}
}
