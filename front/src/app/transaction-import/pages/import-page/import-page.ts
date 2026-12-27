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
import { PageHeader } from '../../../shared/page-header/page-header';
import { ConfirmDialog, ConfirmDialogData } from '../../components/confirm-dialog/confirm-dialog';
import { FileStart } from '../../components/file-start/file-start';
import { ImportPreviewTable } from '../../components/import-preview-table/import-preview-table';
import { LayoutDialog, LayoutDialogData } from '../../components/layout-dialog/layout-dialog';
import { ReadingForm } from '../../components/reading-form/reading-form';
import { PtBrStepperIntl } from '../../injectables/pt-br-stepper-intl';
import { fileStart, FileStartLine } from '../../reading/file-start';
import { toImportRow } from '../../reading/preview-rows';
import {
	draftToReading,
	initialReadingDraft,
	ReadingDraft,
	readingToDraft,
	sameReading,
} from '../../reading/reading-draft';
import { ImportLayoutsService } from '../../services/import-layouts.service';
import { ImportsService } from '../../services/imports.service';
import { TransactionBatchService } from '../../services/transaction-batch.service';
import { RowFilter } from '../../types/import';
import { ImportLayoutInput, ImportReading } from '../../types/import-layout';
import { ImportPreviewResponse } from '../../types/import-preview-response';
import { BatchProblemDetails } from '../../types/transaction-batch';
import { ImportPreview } from './import-preview';

/** The value of "Nova definição" in the "Layout" field; the layouts have their ids. */
const NEW_DEFINITION = 'new';
/** The API takes a file of up to 5 MB (FR-033). */
const MAX_FILE_BYTES = 5 * 1024 * 1024;
/** From the last change of the definition until the file is read with it (FR-031). */
const PAUSE_MS = 500;
/** The places of the steps "Arquivo", "Leitura" and "Conferência" in the stepper. */
const FILE_STEP = 0;
const READING_STEP = 1;
const REVIEW_STEP = 2;

/**
 * Why the file is read: a new file or layout (`new`) or a changed definition (`definition`) bring a new preview, and
 * the account (`account`) only the possible duplicates of the preview on screen.
 */
type ReadKind = 'new' | 'definition' | 'account';

interface ReadRequest {
	file: File;
	/** The definition as the screen shows it, to compare with the one of the preview. */
	draft: ReadingDraft;
	reading: ImportReading;
	accountId: string | null;
	kind: ReadKind;
}

interface ReadFailure {
	kind: ReadKind;
	message: string;
	retry: boolean;
}

/** How the read of the file is, as "Leitura" says it. */
interface ReadState {
	text: string;
	busy?: boolean;
	retry?: boolean;
}

/** The preview on screen with what it was read with. */
interface ShownPreview {
	preview: ImportPreview;
	draft: ReadingDraft;
	accountId: string | null;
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
	protected readonly layoutList = computed(() => (this.layouts.hasValue() ? this.layouts.value() : []));

	protected readonly newDefinition = NEW_DEFINITION;
	/** `NEW_DEFINITION`, the id of a layout, or `null` while none is chosen; it starts in "Nova definição" without layouts. */
	protected readonly layoutChoice = linkedSignal<number, string | null>({
		source: () => (this.layouts.hasValue() ? this.layouts.value().length : -1),
		computation: (count, previous) => previous?.value ?? (count === 0 ? NEW_DEFINITION : null),
	});
	protected readonly selectedLayout = computed(
		() => this.layoutList().find((layout) => layout.id === this.layoutChoice()) ?? null,
	);
	/** A saved layout shows its definition closed; "Nova definição", and a layout to complete, show it open (FR-027, FR-062). */
	protected readonly definitionOpen = linkedSignal(() => this.layoutChoice() === NEW_DEFINITION);

	protected readonly accountId = signal<string | null>(null);
	protected readonly categoryId = signal<string | null>(null);

	/** Whether the definition is not saved: "Nova definição", or a layout whose definition was changed (FR-039). */
	protected readonly definitionUnsaved = computed(() => {
		if (this.layoutChoice() === NEW_DEFINITION) return true;
		const layout = this.selectedLayout();
		return !!layout && !sameReading(this.draft(), readingToDraft(layout.reading));
	});
	/** What differs between the screen and the layout chosen, by the values (FR-036, FR-057). */
	private readonly differences = computed(() => {
		const layout = this.selectedLayout();
		const parts: string[] = [];
		if (!layout) return parts;
		if (this.definitionUnsaved()) parts.push('definição');
		if (this.accountId() !== this.known(layout.defaultAccountId, this.accountList())) parts.push('conta');
		if (this.categoryId() !== this.known(layout.defaultCategoryId, this.categoryList())) parts.push('categoria');
		return parts;
	});
	protected readonly unsaved = computed(() => this.differences().length > 0);
	protected readonly unsavedText = computed(
		() => `Alterações não salvas: ${new Intl.ListFormat(this.locale).format(this.differences())}`,
	);

	/** What the layout chosen does not give, so the person knows why the field is empty (FR-030). */
	protected readonly accountHint = computed(() => {
		const layout = this.selectedLayout();
		return !!layout && !this.accountId() && !this.accountList().some(({ id }) => id === layout.defaultAccountId);
	});
	protected readonly categoryHint = computed(() => {
		const layout = this.selectedLayout();
		return !!layout && !this.categoryId() && !this.categoryList().some(({ id }) => id === layout.defaultCategoryId);
	});

	protected readonly fileName = signal('');
	protected readonly fileError = signal('');
	/** The file chosen; `null` until one is, and again after a refusal. */
	protected readonly file = signal<File | null>(null);
	/** The first lines of the file, or `null` when they cannot be shown. */
	protected readonly startLines = signal<FileStartLine[] | null>(null);

	/** The definition as the screen shows it; the API reads with it only after the pause. */
	protected readonly draft = signal<ReadingDraft>(initialReadingDraft());
	protected readonly invalidDefinition = computed(
		() => !!this.file() && !!this.layoutChoice() && draftToReading(this.draft()) === null,
	);
	/** True from the first change of the definition until the read with it arrives, or until the pause finds nothing to read. */
	private readonly pending = signal(false);
	private timer: ReturnType<typeof setTimeout> | undefined;

	/** The read being asked for; `undefined` for none. */
	private readonly request = signal<ReadRequest | undefined>(undefined);
	/** Fires when the read on its way is dropped. */
	private readonly dropped = new Subject<void>();
	/** The request whose answer, or failure, arrived. */
	private readonly settled = signal<ReadRequest | undefined>(undefined);
	private readonly failure = signal<ReadFailure | null>(null);
	/** The preview on screen: the last read that brought one, with the definition and the account it was read with. */
	private readonly shown = signal<ShownPreview | null>(null);
	private keptFilter: RowFilter = 'all';
	protected readonly preview = computed(() => this.shown()?.preview ?? null);

	/**
	 * The one read of the file in the API: the file, the definition, the account and the reason. A new request cancels
	 * the previous one, and an answer only counts while its request is still the last one (FR-031).
	 */
	protected readonly read = rxResource({
		params: () => this.request(),
		stream: ({ params }) =>
			this.importsService.preview(params.file, params.reading, params.accountId).pipe(
				takeUntil(this.dropped),
				tap((response) => this.applyRead(params, response)),
				catchError((error: HttpErrorResponse) => {
					this.failRead(params, error);
					return of(null);
				}),
			),
	});

	private readonly busy = computed(() => {
		const request = this.request();
		return !!request && request !== this.settled();
	});
	/** The possible duplicates are being checked: the preview stays, and only the marks are locked (FR-017). */
	protected readonly checking = computed(() => this.busy() && this.request()?.kind === 'account');
	/** A new preview is being read, in place of the preview (or under the one kept for a changed definition). */
	protected readonly reading = computed(() => this.busy() && this.request()?.kind !== 'account');
	/** The definition changed and the preview in view is not its read yet: nothing in it can change (FR-031). */
	protected readonly stale = computed(() => this.pending() || (this.busy() && this.request()?.kind === 'definition'));
	protected readonly fileFailure = computed(() => {
		const failure = this.failure();
		return failure && failure.kind !== 'account' ? failure : null;
	});
	protected readonly checkFailure = computed(() => {
		const failure = this.failure();
		return failure?.kind === 'account' ? failure : null;
	});

	/** The step that is open. It lives here, so it outlasts the stepper when the lists fail and load again. */
	protected readonly step = signal(FILE_STEP);
	protected readonly reviewing = computed(() => this.step() === REVIEW_STEP);
	/** Whether "Leitura" was opened with the file and the layout in use: "Conferência" waits for it (FR-053). */
	private readonly readingSeen = signal(false);
	protected readonly fileStepDone = computed(
		() => !!this.file() && !!this.layoutChoice() && !!this.accountId() && !!this.categoryId(),
	);
	/** The preview is the read of the definition on screen; the read for the account does not undo it (FR-052). */
	protected readonly readingDone = computed(
		() => !!this.shown() && !this.stale() && !this.reading() && !this.fileFailure(),
	);
	/**
	 * The one line of "Leitura" that says how the read is (FR-055). During the pause the previous one stays, and with
	 * none to keep it already says it is reading.
	 */
	protected readonly readState = computed<ReadState | null>(() => {
		if (this.invalidDefinition()) return { text: 'Corrija a definição de leitura para continuar.' };
		const failure = this.fileFailure();
		if (failure) return { text: failure.message, retry: failure.retry };
		const preview = this.preview();
		if (this.reading() || (this.pending() && !preview)) return { text: 'Lendo o arquivo…', busy: true };
		if (!preview) return null;
		const { all, invalid } = preview.counts();
		const lines = all === 1 ? '1 linha lida' : `${this.quantity(all)} linhas lidas`;
		if (invalid === 0) return { text: `${lines}.` };
		return { text: `${lines}, ${invalid === 1 ? '1 inválida' : `${this.quantity(invalid)} inválidas`}.` };
	});
	/** What screen readers hear about the read: its state, only while "Leitura" is open (FR-060). */
	private readonly readAnnouncement = computed(() =>
		this.step() === READING_STEP ? (this.readState()?.text ?? null) : null,
	);
	/** The person marked rows or gave them categories, which a new read drops out of sight (FR-058). */
	protected readonly adjusted = computed(() => !!this.preview()?.adjusted());
	protected readonly readingStepDone = computed(() => this.readingSeen() && this.readingDone());
	protected readonly accountName = computed(
		() => this.accountList().find(({ id }) => id === this.accountId())?.name ?? '',
	);

	/** True from the confirmation until the API answers: nothing can change meanwhile (FR-019). */
	readonly importing = signal(false);
	/** How the sending of the batch ended: `true` when it was registered. */
	readonly importEnded = new Subject<boolean>();
	/** Set once the API registered the batch, so leaving the page no longer asks to discard it (FR-023). */
	protected readonly imported = signal(false);

	private readonly summary = computed(() => this.preview()?.summary() ?? { count: 0, income: 0, expense: 0 });
	protected readonly importLabel = computed(() => {
		const { count } = this.summary();
		return count === 1 ? 'Importar 1 transação' : `Importar ${this.quantity(count)} transações`;
	});
	protected readonly canImport = computed(() => {
		const shown = this.shown();
		return (
			!!shown &&
			!!this.accountId() &&
			!!this.categoryId() &&
			// Read with the account in use, and no read or failure left to wait for.
			shown.accountId === this.accountId() &&
			!this.busy() &&
			!this.stale() &&
			!this.failure() &&
			this.summary().count > 0 &&
			!this.importing()
		);
	});

	private readonly dialog = inject(MatDialog);
	private readonly snackBar = inject(MatSnackBar);
	private readonly router = inject(Router);
	private readonly destroyRef = inject(DestroyRef);
	private readonly announcer = inject(LiveAnnouncer);
	private readonly locale = inject(LOCALE_ID);
	/** Whether a file is chosen and no import is registered: leaving then asks to discard it (FR-023, FR-044). */
	readonly hasPendingImport = computed(() => !!this.file() && !this.imported());
	/** The actions that save a layout need a file and a valid definition in use (FR-035, FR-036). */
	protected readonly canSaveLayout = computed(
		() => !!this.file() && !!this.layoutChoice() && draftToReading(this.draft()) !== null && !this.importing(),
	);
	private choices = 0;

	private readonly checkStatus = computed(() => {
		if (this.checking()) return 'checking';
		if (this.request()?.kind !== 'account') return null;
		return this.checkFailure() ? 'failed' : 'done';
	});

	constructor() {
		effect(() => {
			const text = this.readAnnouncement();
			if (text) this.announcer.announce(text);
		});
		// The progress of the check is a message for screen readers too (FR-024).
		effect(() => {
			const status = this.checkStatus();
			if (status === 'checking') this.announcer.announce('Verificando possíveis duplicadas…');
			else if (status === 'done') this.announcer.announce('Verificação concluída.');
			else if (status === 'failed') this.announcer.announce('Não foi possível verificar as duplicadas.');
		});
		this.destroyRef.onDestroy(() => this.clearPause());
	}

	protected openStep(step: number) {
		this.step.set(step);
		if (step === READING_STEP) this.readingSeen.set(true);
	}

	/** Closing or reloading the tab with a preview on screen asks the browser to warn first (FR-023). */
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
		const preview = this.preview();
		const account = this.accountList().find(({ id }) => id === this.accountId());
		if (!preview || !account || !this.canImport()) return;
		const { income, expense } = this.summary();
		const money = (value: number) => formatCurrency(value, this.locale, 'R$', 'BRL');
		const data: ConfirmDialogData = {
			title: `${this.importLabel()} na conta ${account.name}?`,
			message: `Entradas: ${money(income)}. Saídas: ${money(expense)}.${this.leftOut(preview.counts().invalid)}`,
			warning: this.definitionUnsaved() ? 'A definição de leitura não está salva como layout.' : undefined,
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
					this.startRead('account');
				}
			},
		});
	}

	protected reloadLists() {
		this.accounts.reload();
		this.categories.reload();
		this.layouts.reload();
	}

	/** Takes the file chosen; the input is emptied so choosing the same file again reads it again (FR-002). */
	protected async chooseFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const chosen = input.files?.[0];
		input.value = '';
		if (!chosen) return;
		const choice = ++this.choices;
		this.readingSeen.set(false);
		this.clearPause();
		this.discardRead();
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
		if (this.layoutChoice()) this.startRead('new');
	}

	private refuseFile(message: string) {
		this.file.set(null);
		this.startLines.set(null);
		this.fileError.set(message);
	}

	/** Takes the definition, the account and the category of the layout, or the initial definition, and reads (FR-030). */
	protected chooseLayout(choice: string) {
		this.readingSeen.set(false);
		this.clearPause();
		this.dropLayoutDefaults();
		this.layoutChoice.set(choice);
		if (choice === NEW_DEFINITION) {
			this.draft.set(initialReadingDraft());
		} else {
			const layout = this.layoutList().find(({ id }) => id === choice);
			if (!layout) return;
			this.draft.set(readingToDraft(layout.reading));
			// A default that is not in the lists counts as empty, and an empty one keeps what was chosen.
			if (this.accountList().some(({ id }) => id === layout.defaultAccountId)) this.accountId.set(layout.defaultAccountId);
			if (this.categoryList().some(({ id }) => id === layout.defaultCategoryId))
				this.categoryId.set(layout.defaultCategoryId);
			if (draftToReading(this.draft()) === null) this.definitionOpen.set(true);
		}
		this.discardRead();
		if (this.file()) this.startRead('new');
	}

	/** The defaults of the layout being left go with it, so its account is not taken for the next bank's (FR-069). */
	private dropLayoutDefaults() {
		const layout = this.selectedLayout();
		if (!layout) return;
		if (this.accountId() === layout.defaultAccountId) this.accountId.set(null);
		if (this.categoryId() === layout.defaultCategoryId) this.categoryId.set(null);
	}

	/** The person changed the definition: it is read only after the pause, and an invalid one takes the preview off (FR-031). */
	protected changeDraft(draft: ReadingDraft) {
		this.draft.set(draft);
		this.clearPause();
		if (!this.file() || !this.layoutChoice()) return;
		if (!draftToReading(draft)) {
			this.discardRead();
			return;
		}
		this.pending.set(true);
		this.timer = setTimeout(() => this.settleDefinition(false), PAUSE_MS);
	}

	/** The pause ended, or the account was chosen during it: read with the definition unless it is the one in view. */
	private settleDefinition(accountChanged: boolean) {
		this.clearPause();
		const shown = this.shown();
		if (shown && sameReading(shown.draft, this.draft())) {
			// The read of another definition, still on its way, no longer counts.
			const inFlight = this.request();
			if (this.busy() && inFlight && !sameReading(inFlight.draft, shown.draft)) this.dropRead();
			if (accountChanged) this.readForAccount();
			return;
		}
		this.startRead('definition');
	}

	private clearPause() {
		clearTimeout(this.timer);
		this.timer = undefined;
		this.pending.set(false);
	}

	protected chooseAccount(accountId: string) {
		this.accountId.set(accountId);
		this.preview()?.setAccount(accountId);
		// The account enters the read the pause was waiting for, so one read leads both.
		if (this.timer !== undefined) this.settleDefinition(true);
		else this.readForAccount();
	}

	protected chooseCategory(categoryId: string) {
		this.categoryId.set(categoryId);
		this.preview()?.setDefaultCategory(categoryId);
	}

	/** A default account or category that is not in the lists (deleted since) counts as empty. */
	private known(id: string | null, list: { id: string }[]) {
		return id !== null && list.some((item) => item.id === id) ? id : null;
	}

	protected saveAsLayout() {
		this.openLayoutDialog('new', '');
	}

	protected saveChanges() {
		const layout = this.selectedLayout();
		if (layout) this.openLayoutDialog('save', layout.name, layout.id);
	}

	/** The dialog gets the account and the category of the screen and the definition in use; saving reads nothing (FR-037). */
	private openLayoutDialog(mode: 'new' | 'save', name: string, layoutId?: string) {
		const reading = draftToReading(this.draft());
		if (!reading || !this.canSaveLayout()) return;
		const data: LayoutDialogData = {
			mode,
			name,
			accountId: this.accountId(),
			categoryId: this.categoryId(),
			reading,
			accounts: this.accountList(),
			categories: this.categoryList(),
			save: (input) => this.saveLayout(input, layoutId),
		};
		this.dialog.open(LayoutDialog, { data });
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
					this.layoutChoice.set(layoutId ?? saved.id);
					this.layouts.reload();
				},
				error: (error: HttpErrorResponse) =>
					this.snackBar.open(error.error?.detail ?? 'Não foi possível salvar o layout.', 'Fechar', { duration: 5000 }),
			}),
		);
	}

	/**
	 * Takes the definition, the account and the category back to the layout, and reads again if the definition changed
	 * (FR-036). A layout without the column of the description has nothing to read: it goes back to asking for it (FR-063).
	 */
	protected discardChanges() {
		const layout = this.selectedLayout();
		if (!layout || this.importing()) return;
		this.clearPause();
		this.draft.set(readingToDraft(layout.reading));
		const accountId = this.known(layout.defaultAccountId, this.accountList());
		const categoryId = this.known(layout.defaultCategoryId, this.categoryList());
		// An emptied account has no duplicates to check: the import waits for an account, which reads.
		const accountChanged = accountId !== null && accountId !== this.accountId();
		if (accountId !== this.accountId()) {
			this.accountId.set(accountId);
			this.preview()?.setAccount(accountId);
		}
		if (categoryId !== this.categoryId()) {
			this.categoryId.set(categoryId);
			this.preview()?.setDefaultCategory(categoryId);
		}
		if (draftToReading(this.draft()) === null) {
			this.definitionOpen.set(true);
			this.discardRead();
		} else if (this.file()) {
			this.settleDefinition(accountChanged);
		}
		// A field the layout leaves empty is filled in "Arquivo" (FR-054).
		if (accountId === null || categoryId === null) this.step.set(FILE_STEP);
	}

	/** The account changed: a read in progress is asked again with it, and a preview with a valid line is read with it (FR-032). */
	private readForAccount() {
		const inFlight = this.request();
		if (this.busy() && inFlight) {
			this.request.set({ ...inFlight, accountId: this.accountId() });
			return;
		}
		if ((this.shown()?.preview.validCount() ?? 0) > 0) this.startRead('account');
	}

	protected retry() {
		const failure = this.failure();
		if (failure) this.startRead(failure.kind);
	}

	/** Asks for the read. The read for the account uses the definition of the preview in view, the others the one on screen. */
	private startRead(kind: ReadKind) {
		const file = this.file();
		const draft = kind === 'account' ? this.shown()?.draft : this.draft();
		const reading = draft ? draftToReading(draft) : null;
		if (!file || !draft || !reading) return;
		this.failure.set(null);
		this.request.set({ file, draft, reading, accountId: this.accountId(), kind });
	}

	/** Takes the preview, the read and the failure off. */
	private discardRead() {
		this.dropRead();
		this.show(null);
		this.failure.set(null);
	}

	/** Changes the preview on screen, remembering its filter: a new preview keeps it (FR-031). */
	private show(next: ShownPreview | null) {
		const current = this.shown();
		if (current) this.keptFilter = current.preview.filter();
		this.shown.set(next);
	}

	/** Asks for no read and cancels the one on its way: the resource does not cancel a read when its params go empty. */
	private dropRead() {
		this.request.set(undefined);
		this.dropped.next();
	}

	private applyRead(request: ReadRequest, response: ImportPreviewResponse) {
		if (request !== this.request()) return;
		this.settled.set(request);
		this.failure.set(null);
		const current = this.shown();
		if (request.kind === 'account' && current?.preview.applyAccountRead(response.lines)) {
			this.shown.set({ ...current, accountId: request.accountId });
			return;
		}
		// A new read, or lines that are not the ones in view (the file changed): a new preview, with no adjustments.
		const preview = new ImportPreview(response.lines.map(toImportRow));
		preview.accountId.set(request.accountId);
		preview.defaultCategoryId.set(this.categoryId());
		this.show({ preview, draft: request.draft, accountId: request.accountId });
		preview.filter.set(this.keptFilter);
	}

	private failRead(request: ReadRequest, error: HttpErrorResponse) {
		if (request !== this.request()) return;
		this.settled.set(request);
		const detail = error.status === 400 ? (error.error as BatchProblemDetails | null)?.detail : undefined;
		if (request.kind === 'account') {
			// The preview stays, but it is not checked: the import waits for a read that works.
			this.failure.set({ kind: 'account', message: detail ?? 'Não foi possível verificar as duplicadas.', retry: true });
			return;
		}
		this.show(null);
		this.failure.set({ kind: request.kind, message: detail ?? 'Não foi possível ler o arquivo.', retry: !detail });
	}
}
