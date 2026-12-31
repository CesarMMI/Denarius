import { LiveAnnouncer } from '@angular/cdk/a11y';
import { formatCurrency, formatNumber } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, DestroyRef, effect, inject, LOCALE_ID, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatStepperIntl, MatStepperModule } from '@angular/material/stepper';
import { Router, RouterLink } from '@angular/router';
import { catchError, Observable, of, Subject, takeUntil, tap } from 'rxjs';
import { AccountListService } from '../../../shared/accounts/account-list.service';
import { CategoryListService } from '../../../shared/categories/category-list.service';
import { LateChanges } from '../../../shared/late-changes/late-changes';
import { PageHeader } from '../../../shared/page-header/page-header';
import { ConfirmDialog, ConfirmDialogData } from '../../../shared/confirm-dialog/confirm-dialog';
import { FORM_DIALOG } from '../../../shared/unsaved-changes/unsaved-changes';
import { FileStart } from '../../components/file-start/file-start';
import { ImportPreviewTable } from '../../components/import-preview-table/import-preview-table';
import { LayoutDialog, LayoutDialogData } from '../../components/layout-dialog/layout-dialog';
import { ReadingForm } from '../../components/reading-form/reading-form';
import { PtBrStepperIntl } from '../../injectables/pt-br-stepper-intl';
import { fileStart, FileStartLine } from '../../reading/file-start';
import { ReadingDraft } from '../../reading/reading-draft';
import { ImportLayoutsService } from '../../services/import-layouts.service';
import { ImportsService } from '../../services/imports.service';
import { TransactionBatchService } from '../../services/transaction-batch.service';
import { ImportLayoutInput } from '../../types/import-layout';
import { BatchProblemDetails } from '../../types/transaction-batch';
import { ImportPreview } from './import-preview';
import { ImportRead } from './import-read';
import { LayoutInUse, NEW_DEFINITION } from './layout-in-use';

/** The API takes a file of up to 5 MB (FR-033). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** The places of the steps "Arquivo", "Leitura" and "Conferência" in the stepper. */
const FILE_STEP = 0;
const READING_STEP = 1;
const REVIEW_STEP = 2;

/** How the read of the file is, as "Leitura" says it. */
interface ReadState {
	text: string;
	busy?: boolean;
	retry?: boolean;
}

@Component({
	selector: 'app-import-page',
	templateUrl: './import-page.html',
	styleUrl: './import-page.scss',
	host: { '(window:beforeunload)': 'warnBeforeUnload($event)' },
	imports: [
		FileStart,
		FormsModule,
		ImportPreviewTable,
		MatButtonModule,
		MatCardModule,
		MatExpansionModule,
		MatFormFieldModule,
		MatIconModule,
		MatProgressBarModule,
		MatProgressSpinnerModule,
		MatSelectModule,
		MatStepperModule,
		PageHeader,
		ReadingForm,
		RouterLink,
	],
	providers: [{ provide: MatStepperIntl, useClass: PtBrStepperIntl }],
})
export class ImportPage {
	protected readonly stepperIntl = inject(MatStepperIntl);
	private readonly accountListService = inject(AccountListService);
	private readonly categoryListService = inject(CategoryListService);
	private readonly layoutsService = inject(ImportLayoutsService);
	private readonly importsService = inject(ImportsService);
	private readonly batchService = inject(TransactionBatchService);

	/** Every account, category and layout, through every page: the fields offer them and the rows list the categories. */
	protected readonly accounts = rxResource({ stream: () => this.accountListService.listAll() });
	protected readonly categories = rxResource({ stream: () => this.categoryListService.listAll() });
	protected readonly layouts = rxResource({ stream: () => this.layoutsService.listAll() });
	protected readonly accountList = computed(() => (this.accounts.hasValue() ? this.accounts.value() : []));
	protected readonly categoryList = computed(() => (this.categories.hasValue() ? this.categories.value() : []));
	protected readonly layoutList = computed(() => (this.layouts.hasValue() ? this.layouts.value() : null));

	/** The layout chosen, with the definition, the account and the category the screen has in its place. */
	protected readonly layoutInUse = new LayoutInUse({
		layouts: this.layoutList,
		accounts: this.accountList,
		categories: this.categoryList,
	});
	protected readonly newDefinition = NEW_DEFINITION;
	/** A saved layout shows its definition closed; "Nova definição" shows it open (FR-027). */
	protected readonly definitionOpen = linkedSignal(() => this.layoutInUse.choice() === NEW_DEFINITION);
	protected readonly unsavedText = computed(
		() => `Alterações não salvas: ${new Intl.ListFormat(this.locale).format(this.layoutInUse.differences())}`,
	);

	protected readonly fileName = signal('');
	protected readonly fileError = signal('');
	/** The file chosen; `null` until one is, and again after a refusal. */
	protected readonly file = signal<File | null>(null);
	/** The first lines of the file, or `null` when they cannot be shown. */
	protected readonly startLines = signal<FileStartLine[] | null>(null);

	protected readonly invalidDefinition = computed(
		() => !!this.file() && !!this.layoutInUse.choice() && !this.layoutInUse.reading(),
	);
	/** The read of the file: when to ask for it, how it is going and the preview it brought. */
	protected readonly read = new ImportRead(this.file, this.layoutInUse);
	/** Asks the API for the read, one at a time: a new request cancels the previous one (FR-031). */
	protected readonly answer = rxResource({
		params: () => this.read.request(),
		stream: ({ params }) =>
			this.importsService.preview(params.file, params.reading, params.accountId).pipe(
				takeUntil(this.read.dropped),
				tap((response) => this.read.apply(params, response)),
				catchError((error: HttpErrorResponse) => {
					const refusal = error.status === 400 ? (error.error as BatchProblemDetails | null)?.detail : undefined;
					this.read.fail(params, refusal);
					return of(null);
				}),
			),
	});

	/** The step that is open. It lives here, so it outlasts the stepper when the lists fail and load again. */
	protected readonly step = signal(FILE_STEP);
	protected readonly reviewing = computed(() => this.step() === REVIEW_STEP);
	/** Whether "Leitura" was opened with the file and the layout in use: "Conferência" waits for it (FR-053). */
	private readonly readingSeen = signal(false);
	protected readonly fileStepDone = computed(
		() =>
			!!this.file() && !!this.layoutInUse.choice() && !!this.layoutInUse.accountId() && !!this.layoutInUse.categoryId(),
	);
	/**
	 * The one line of "Leitura" that says how the read is (FR-055). During the pause the previous one stays, and with
	 * none to keep it already says it is reading.
	 */
	protected readonly readState = computed<ReadState | null>(() => {
		if (this.invalidDefinition()) return { text: 'Corrija a definição de leitura para continuar.' };
		const failure = this.read.fileFailure();
		if (failure) return { text: failure.message, retry: failure.retry };
		const preview = this.read.preview();
		if (this.read.reading() || (this.read.stale() && !preview)) return { text: 'Lendo o arquivo…', busy: true };
		if (!preview) return null;
		const { all, invalid } = preview.counts();
		const lines = all === 1 ? '1 linha lida' : `${this.quantity(all)} linhas lidas`;
		if (invalid === 0) return { text: `${lines}.` };
		return { text: `${lines}, ${invalid === 1 ? '1 inválida' : `${this.quantity(invalid)} inválidas`}.` };
	});
	protected readonly adjustmentsDropped =
		'O arquivo, o layout ou a definição mudou, e os ajustes da Conferência foram descartados.';
	/**
	 * What screen readers hear about the read: its state, only while "Leitura" is open (FR-060), and in any step the
	 * adjustments it dropped (FR-024). They go together because an announcement silences the one before it.
	 */
	private readonly readAnnouncement = computed(() => {
		const state = this.step() === READING_STEP ? this.readState() : null;
		const dropped = this.read.adjustmentsDropped() && !state?.busy;
		return [state?.text, dropped ? this.adjustmentsDropped : null].filter(Boolean).join(' ');
	});
	/** What "Arquivo" and "Leitura" say of the adjustments of "Conferência": a new read drops them, or already did (FR-058). */
	protected readonly adjustmentsNotice = computed(() => {
		if (this.read.adjustmentsDropped()) return this.adjustmentsDropped;
		if (!this.read.preview()?.adjusted()) return '';
		return 'Mudar o arquivo, o layout ou a definição descarta os ajustes da Conferência.';
	});
	protected readonly readingStepDone = computed(() => this.readingSeen() && this.read.done());
	protected readonly accountName = computed(
		() => this.accountList().find(({ id }) => id === this.layoutInUse.accountId())?.name ?? '',
	);

	/** True from the confirmation until the API answers: nothing can change meanwhile (FR-019). */
	readonly importing = signal(false);
	/** How the sending of the batch ended: `true` when it was registered. */
	readonly importEnded = new Subject<boolean>();
	/** Set once the API registered the batch, so leaving the page no longer asks to discard it (FR-023). */
	protected readonly imported = signal(false);

	private readonly summary = computed(() => this.read.preview()?.summary() ?? { count: 0, income: 0, expense: 0 });
	protected readonly importLabel = computed(() => {
		const { count } = this.summary();
		return count === 1 ? 'Importar 1 transação' : `Importar ${this.quantity(count)} transações`;
	});
	protected readonly canImport = computed(
		() =>
			!!this.layoutInUse.accountId() &&
			!!this.layoutInUse.categoryId() &&
			this.read.ready() &&
			this.summary().count > 0 &&
			!this.importing(),
	);

	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);
	private readonly router = inject(Router);
	private readonly destroyRef = inject(DestroyRef);
	private readonly announcer = inject(LiveAnnouncer);
	private readonly lateChanges = inject(LateChanges);
	private readonly locale = inject(LOCALE_ID);
	/** Whether a file is chosen and no import is registered: leaving then asks to discard it (FR-023). */
	readonly hasPendingImport = computed(() => !!this.file() && !this.imported());
	/** The actions that save a layout need a file and a valid definition in use (FR-035, FR-036). */
	protected readonly canSaveLayout = computed(
		() => !!this.file() && !!this.layoutInUse.choice() && !!this.layoutInUse.reading() && !this.importing(),
	);
	private choices = 0;

	constructor() {
		// The progress of the check is a message for screen readers too (FR-024). It comes first: when the read for the
		// account also drops the adjustments, the last announcement is the one heard.
		effect(() => {
			const status = this.read.checkStatus();
			if (status === 'checking') this.announcer.announce('Verificando possíveis duplicadas…');
			else if (status === 'done') this.announcer.announce('Verificação concluída.');
			else if (status === 'failed') this.announcer.announce('Não foi possível verificar as duplicadas.');
		});
		effect(() => {
			const text = this.readAnnouncement();
			if (text) this.announcer.announce(text);
		});
		this.destroyRef.onDestroy(() => this.read.stop());
	}

	protected openStep(step: number) {
		this.step.set(step);
		if (step === READING_STEP) this.readingSeen.set(true);
	}

	/** Closing or reloading the tab with a file chosen asks the browser to warn first (FR-023). */
	protected warnBeforeUnload(event: BeforeUnloadEvent) {
		if (this.hasPendingImport()) event.preventDefault();
	}

	/** A quantity as the app writes numbers: "2.000". */
	private quantity(value: number) {
		return formatNumber(value, this.locale, '1.0-0');
	}

	/** The invalid rows that the import leaves out, to follow the totals in the confirmation (FR-070). */
	private leftOut(invalid: number) {
		if (invalid === 0) return '';
		return invalid === 1
			? ' 1 linha inválida fica de fora.'
			: ` ${this.quantity(invalid)} linhas inválidas ficam de fora.`;
	}

	/** Asks to confirm, with the account, the totals and what stays out, and only then sends the batch. */
	protected confirmImport() {
		const preview = this.read.preview();
		const account = this.accountList().find(({ id }) => id === this.layoutInUse.accountId());
		if (!preview || !account || !this.canImport()) return;
		const { income, expense } = this.summary();
		const money = (value: number) => formatCurrency(value, this.locale, 'R$', 'BRL');
		const data: ConfirmDialogData = {
			title: `${this.importLabel()} na conta ${account.name}?`,
			message: `Entradas: ${money(income)}. Saídas: ${money(expense)}.${this.leftOut(preview.counts().invalid)}`,
			warning: this.layoutInUse.definitionUnsaved() ? 'A definição de leitura não está salva como layout.' : undefined,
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
				this.importEnded.next(true);
				if (this.destroyRef.destroyed) this.lateChanges.notify();
				// Who left, or is leaving, already chose where to go (FR-068).
				if (this.destroyRef.destroyed || this.router.currentNavigation()) return;
				this.router.navigate(['/transactions'], { queryParams: { accountId } });
			},
			error: (error: HttpErrorResponse) => {
				this.importing.set(false);
				this.importEnded.next(false);
				const failed = 'Não foi possível importar as transações.';
				if (this.destroyRef.destroyed) {
					// The reason of the API is about rows that are no longer on screen (FR-068).
					this.snackBar.open(failed, 'Fechar', { duration: 5000 });
					return;
				}
				const body = error.error as BatchProblemDetails | null;
				this.snackBar.open(body?.detail ?? failed, 'Fechar', { duration: 5000 });
				if (error.status === 400 && Object.keys(body?.errors ?? {}).some((key) => key.startsWith('items['))) {
					preview.applyBatchErrors(body?.errors);
				} else {
					// What was read may no longer hold: read again with the account before another import is allowed (FR-022).
					this.read.start('account');
				}
			},
		});
	}

	protected reloadLists() {
		this.accounts.reload();
		this.categories.reload();
		this.layouts.reload();
	}

	/** Takes the file chosen; the input is emptied so choosing the same file again reads it again (FR-031). */
	protected async chooseFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const chosen = input.files?.[0];
		input.value = '';
		if (!chosen) return;
		const choice = ++this.choices;
		this.readingSeen.set(false);
		this.read.discard();
		this.fileName.set(chosen.name);
		if (chosen.size > MAX_FILE_BYTES) {
			this.refuseFile('O arquivo passa de 5 MB.');
			return;
		}
		let bytes: Uint8Array;
		try {
			bytes = new Uint8Array(await chosen.arrayBuffer());
		} catch {
			// The file went away after it was chosen: it is as good as refused, with no name to show.
			if (choice !== this.choices) return;
			this.fileName.set('');
			this.refuseFile('Não foi possível ler o arquivo.');
			return;
		}
		// Another file was chosen while this one was read: only the last counts.
		if (choice !== this.choices) return;
		this.fileError.set('');
		this.file.set(chosen);
		this.startLines.set(fileStart(bytes));
		if (this.layoutInUse.choice()) this.read.start('new');
	}

	private refuseFile(message: string) {
		this.file.set(null);
		this.startLines.set(null);
		this.fileError.set(message);
	}

	/** Takes the layout, or the initial definition, and reads with it (FR-030). */
	protected chooseLayout(choice: string) {
		this.readingSeen.set(false);
		this.layoutInUse.choose(choice);
		this.read.discard();
		this.read.start('new');
	}

	protected changeDraft(draft: ReadingDraft) {
		this.layoutInUse.draft.set(draft);
		if (this.file() && this.layoutInUse.choice()) this.read.changeDefinition();
	}

	protected chooseAccount(accountId: string) {
		this.layoutInUse.accountId.set(accountId);
		this.read.changeAccount();
	}

	protected chooseCategory(categoryId: string) {
		this.layoutInUse.categoryId.set(categoryId);
		this.read.changeCategory();
	}

	protected saveAsLayout() {
		this.openLayoutDialog('new', '');
	}

	protected saveChanges() {
		const layout = this.layoutInUse.selected();
		if (layout) this.openLayoutDialog('save', layout.name, layout.id);
	}

	/** The dialog gets the account and the category of the screen and the definition in use; saving reads nothing (FR-037). */
	private openLayoutDialog(mode: 'new' | 'save', name: string, layoutId?: string) {
		const reading = this.layoutInUse.reading();
		if (!reading || !this.canSaveLayout()) return;
		const data: LayoutDialogData = {
			mode,
			name,
			accountId: this.layoutInUse.accountId(),
			categoryId: this.layoutInUse.categoryId(),
			reading,
			accounts: this.accountList,
			categories: this.categoryList,
			save: (input) => this.saveLayout(input, layoutId),
		};
		this.dialog.open(LayoutDialog, { ...FORM_DIALOG, data });
	}

	/**
	 * Creates or edits the layout and shows the outcome: on success the message, the layout chosen and the layouts asked
	 * for again; on refusal the error, which the dialog gets too, so it stays open (FR-037, FR-038).
	 */
	private saveLayout(input: ImportLayoutInput, layoutId?: string): Observable<unknown> {
		const request = layoutId ? this.layoutsService.update(layoutId, input) : this.layoutsService.create(input);
		return request.pipe(
			tap({
				next: (saved) => {
					this.snackBar.open(layoutId ? 'Layout salvo.' : 'Layout criado.', undefined, { duration: 3000 });
					this.layoutInUse.choice.set(layoutId ?? saved.id);
					this.layouts.reload();
				},
				error: (error: HttpErrorResponse) =>
					this.snackBar.open(error.error?.detail ?? 'Não foi possível salvar o layout.', 'Fechar', { duration: 5000 }),
			}),
		);
	}

	/** Goes back to the layout, and reads again if the definition changed (FR-036). */
	protected discardChanges() {
		if (!this.layoutInUse.selected() || this.importing()) return;
		this.layoutInUse.restore();
		this.read.restore();
		// A field the layout leaves empty is filled in "Arquivo" (FR-054).
		if (!this.layoutInUse.accountId() || !this.layoutInUse.categoryId()) this.step.set(FILE_STEP);
	}
}
