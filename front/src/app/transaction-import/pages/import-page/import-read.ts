import { computed, Signal, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { toImportRow } from '../../reading/preview-rows';
import { draftToReading, ReadingDraft, sameReading } from '../../reading/reading-draft';
import { RowFilter } from '../../types/import';
import { ImportReading } from '../../types/import-layout';
import { ImportPreviewResponse } from '../../types/import-preview-response';
import { ImportPreview } from './import-preview';

/** From the last change of the definition until the file is read with it (FR-031). */
const PAUSE_MS = 500;

/**
 * Why the file is read: a new file or layout (`new`) or a changed definition (`definition`) bring a new preview, and
 * the account (`account`) only the possible duplicates of the preview on screen.
 */
export type ReadKind = 'new' | 'definition' | 'account';

export interface ReadRequest {
	file: File;
	/** The definition as the screen shows it, to compare with the one of the preview. */
	draft: ReadingDraft;
	reading: ImportReading;
	accountId: string | null;
	kind: ReadKind;
}

export interface ReadFailure {
	kind: ReadKind;
	message: string;
	retry: boolean;
}

/** The preview on screen with what it was read with. */
interface ShownPreview {
	preview: ImportPreview;
	draft: ReadingDraft;
	accountId: string | null;
}

/** What the screen has for the file to be read with. */
export interface ReadScreen {
	draft: Signal<ReadingDraft>;
	accountId: Signal<string | null>;
	categoryId: Signal<string | null>;
}

/**
 * The read of the file: when to ask for it, which answer counts and which preview is on screen. It does no HTTP: the
 * page asks the API for `request`, gives up when `dropped` fires and hands the answer to `apply` or `fail`. When what
 * is on screen changes, the page says so with `changeDefinition`, `changeAccount`, `changeCategory` or `restore`.
 */
export class ImportRead {
	private readonly asked = signal<ReadRequest | undefined>(undefined);
	/** The read to ask for; `undefined` for none. A new one takes the place of the previous, whose answer no longer counts. */
	readonly request = this.asked.asReadonly();
	/** Fires when the read on its way is dropped. */
	readonly dropped = new Subject<void>();
	/** The request whose answer, or failure, arrived. */
	private readonly settled = signal<ReadRequest | undefined>(undefined);
	private readonly failure = signal<ReadFailure | null>(null);
	/** The preview on screen: the last read that brought one, with the definition and the account it was read with. */
	private readonly shown = signal<ShownPreview | null>(null);
	private keptFilter: RowFilter = 'all';
	/** Whether a preview with adjustments already gave way to another. */
	private readonly lost = signal(false);
	/** True from the first change of the definition until the read with it is asked for, or the pause finds nothing to read. */
	private readonly pending = signal(false);
	private timer: ReturnType<typeof setTimeout> | undefined;

	readonly preview = computed(() => this.shown()?.preview ?? null);
	/** The adjustments were dropped, and the person made none since (FR-071). */
	readonly adjustmentsDropped = computed(() => this.lost() && !this.preview()?.adjusted());

	private readonly busy = computed(() => {
		const request = this.asked();
		return !!request && request !== this.settled();
	});
	/** The possible duplicates are being checked: the preview stays, and only the marks are locked (FR-017). */
	readonly checking = computed(() => this.busy() && this.asked()?.kind === 'account');
	/** A new preview is being read, in place of the preview (or under the one kept for a changed definition). */
	readonly reading = computed(() => this.busy() && this.asked()?.kind !== 'account');
	/** The definition changed and the preview in view is not its read yet: nothing in it can change (FR-031). */
	readonly stale = computed(() => this.pending() || (this.busy() && this.asked()?.kind === 'definition'));
	/** The failure of a read that would bring a preview. */
	readonly fileFailure = computed(() => {
		const failure = this.failure();
		return failure && failure.kind !== 'account' ? failure : null;
	});
	/** The failure of the read for the account, with the preview still on screen. */
	readonly checkFailure = computed(() => {
		const failure = this.failure();
		return failure?.kind === 'account' ? failure : null;
	});
	/** How the check of the duplicates is; `null` when the last read was not for it. */
	readonly checkStatus = computed(() => {
		if (this.checking()) return 'checking';
		if (this.asked()?.kind !== 'account') return null;
		return this.checkFailure() ? 'failed' : 'done';
	});
	/** The preview is the read of the definition on screen; the read for the account does not undo it (FR-052). */
	readonly done = computed(() => !!this.shown() && !this.stale() && !this.reading() && !this.fileFailure());
	/** The preview was read with the account on screen too, and there is no read or failure left to wait for. */
	readonly ready = computed(() => {
		const shown = this.shown();
		return !!shown && shown.accountId === this.screen.accountId() && !this.busy() && !this.stale() && !this.failure();
	});

	constructor(
		private readonly file: Signal<File | null>,
		private readonly screen: ReadScreen,
	) {}

	/** Asks for the read. The read for the account uses the definition of the preview in view, the others the one on screen. */
	start(kind: ReadKind) {
		const file = this.file();
		const draft = kind === 'account' ? this.shown()?.draft : this.screen.draft();
		const reading = draft ? draftToReading(draft) : null;
		if (!file || !draft || !reading) return;
		this.failure.set(null);
		this.asked.set({ file, draft, reading, accountId: this.screen.accountId(), kind });
	}

	/** Asks again for the read that failed. */
	retry() {
		const failure = this.failure();
		if (failure) this.start(failure.kind);
	}

	/** Takes the preview, the pause, the read and the failure off. */
	discard() {
		this.stop();
		this.drop();
		this.show(null);
		this.failure.set(null);
	}

	/** Ends the pause with no read. */
	stop() {
		clearTimeout(this.timer);
		this.timer = undefined;
		this.pending.set(false);
	}

	/** The definition changed: it is read only after the pause, and an invalid one takes the preview off (FR-031). */
	changeDefinition() {
		if (!draftToReading(this.screen.draft())) {
			this.discard();
			return;
		}
		this.stop();
		this.pending.set(true);
		this.timer = setTimeout(() => this.settle(false), PAUSE_MS);
	}

	/** The account changed: the possible duplicates are read again with it (FR-032). */
	changeAccount() {
		this.preview()?.setAccount(this.screen.accountId());
		// The account enters the read the pause was waiting for, so one read leads both.
		if (this.timer !== undefined) this.settle(true);
		else this.readForAccount();
	}

	/** The default category changed: the rows without their own take it, with no read. */
	changeCategory() {
		this.preview()?.setDefaultCategory(this.screen.categoryId());
	}

	/** The definition, the account and the category went back to the layout: only what changed is read again (FR-036). */
	restore() {
		const preview = this.preview();
		const [accountId, categoryId] = [this.screen.accountId(), this.screen.categoryId()];
		const accountChanged = !!preview && preview.accountId() !== accountId;
		if (accountChanged) preview.setAccount(accountId);
		if (preview && preview.defaultCategoryId() !== categoryId) preview.setDefaultCategory(categoryId);
		// An emptied account has no duplicates to check: the import waits for an account, which reads.
		this.settle(accountChanged && accountId !== null);
	}

	/** The answer of the API to a request; it only counts while the request is still the last one (FR-031). */
	apply(request: ReadRequest, response: ImportPreviewResponse) {
		if (request !== this.asked()) return;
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
		preview.defaultCategoryId.set(this.screen.categoryId());
		this.show({ preview, draft: request.draft, accountId: request.accountId });
		preview.filter.set(this.keptFilter);
	}

	/** The failure of a request, with the reason when the API refused it: that one is not worth trying again (FR-033). */
	fail(request: ReadRequest, refusal?: string) {
		if (request !== this.asked()) return;
		this.settled.set(request);
		if (request.kind === 'account') {
			// The preview stays, but it is not checked: the import waits for a read that works.
			this.failure.set({
				kind: 'account',
				message: refusal ?? 'Não foi possível verificar as duplicadas.',
				retry: true,
			});
			return;
		}
		this.show(null);
		this.failure.set({ kind: request.kind, message: refusal ?? 'Não foi possível ler o arquivo.', retry: !refusal });
	}

	/** The definition on screen is the one to keep: read with it, unless it is the one of the preview. */
	private settle(accountChanged: boolean) {
		this.stop();
		const shown = this.shown();
		if (shown && sameReading(shown.draft, this.screen.draft())) {
			// The read of another definition, still on its way, no longer counts.
			const inFlight = this.asked();
			if (this.busy() && inFlight && !sameReading(inFlight.draft, shown.draft)) this.drop();
			if (accountChanged) this.readForAccount();
			return;
		}
		this.start('definition');
	}

	/** A read in progress is asked again with the account, and a preview with a valid line is read with it (FR-032). */
	private readForAccount() {
		const inFlight = this.asked();
		if (this.busy() && inFlight) {
			this.asked.set({ ...inFlight, accountId: this.screen.accountId() });
			return;
		}
		if ((this.shown()?.preview.validCount() ?? 0) > 0) this.start('account');
	}

	/** Changes the preview on screen, remembering its filter, which a new preview keeps, and whether it had adjustments. */
	private show(next: ShownPreview | null) {
		const current = this.shown();
		if (current) this.keptFilter = current.preview.filter();
		if (current?.preview.adjusted()) this.lost.set(true);
		this.shown.set(next);
	}

	/** Asks for no read and cancels the one on its way: the resource does not cancel a read when its params go empty. */
	private drop() {
		this.asked.set(undefined);
		this.dropped.next();
	}
}
