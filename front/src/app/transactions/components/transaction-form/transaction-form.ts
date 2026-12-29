import { Component, inject, Signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerIntl, MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Observable } from 'rxjs';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { PtBrDatepickerIntl } from '../../../shared/date/injectables/pt-br-datepicker-intl';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { dropMissingChoice } from '../../../shared/dialog-choices/dialog-choices';
import { dialogSaving } from '../../../shared/dialog-saving/dialog-saving';
import { FormDialog, unsavedChanges } from '../../../shared/unsaved-changes/unsaved-changes';
import { Transaction, TransactionInput } from '../../types/transaction';

export interface TransactionFormData {
	transaction?: Transaction;
	categories: Signal<Category[]>;
	accounts: Signal<Account[]>;
	/** The account of the filter in use, where a new transaction starts; empty for none. */
	accountId: string;
	/** Sends the transaction to the API; the dialog closes only once it succeeds. */
	save: (input: TransactionInput) => Observable<unknown>;
}

/** A dialog that saves the transaction through `save` and closes with it, or closes with nothing when cancelled. */
@Component({
	selector: 'app-transaction-form',
	templateUrl: './transaction-form.html',
	styleUrl: './transaction-form.scss',
	imports: [
		ReactiveFormsModule,
		MatButtonModule,
		MatButtonToggleModule,
		MatDatepickerModule,
		MatDialogModule,
		MatFormFieldModule,
		MatInputModule,
		MatProgressSpinnerModule,
		MatSelectModule,
	],
	providers: [{ provide: MatDatepickerIntl, useClass: PtBrDatepickerIntl }],
})
export class TransactionForm implements FormDialog {
	protected readonly data = inject<TransactionFormData>(MAT_DIALOG_DATA);

	protected readonly descriptionMaxLength = 255;

	private readonly transaction = this.data.transaction;
	protected readonly form = new FormGroup({
		type: new FormControl(this.transaction && this.transaction.value > 0 ? 'in' : 'out', { nonNullable: true }),
		value: new FormControl(this.transaction ? Math.abs(this.transaction.value).toFixed(2).replace('.', ',') : '', {
			nonNullable: true,
			// Up to 13 integer digits: with cents, larger values don't fit in a number (double) without rounding.
			// The API refuses a zero value, so neither `0` nor `0,00` passes.
			validators: [Validators.required, Validators.pattern(/^\d{1,13}([.,]\d{1,2})?$/), Validators.pattern(/[1-9]/)],
		}),
		date: new FormControl(this.transaction ? DateUtils.fromApiDate(this.transaction.date) : new Date(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		categoryId: new FormControl(this.transaction?.categoryId ?? this.data.categories()[0]?.id ?? '', {
			nonNullable: true,
			validators: [Validators.required],
		}),
		accountId: new FormControl(this.transaction?.accountId ?? this.initialAccountId(), {
			nonNullable: true,
			validators: [Validators.required],
		}),
		description: new FormControl(this.transaction?.description ?? '', {
			nonNullable: true,
			// `required` takes spaces for a description; the API doesn't.
			validators: [Validators.required, Validators.pattern(/\S/)],
		}),
	});

	private readonly dialogSaving = dialogSaving<TransactionInput>(this.form);
	protected readonly saving = this.dialogSaving.saving;
	readonly unsaved = unsavedChanges(() => this.typed());

	constructor() {
		dropMissingChoice(this.form.controls.categoryId, this.data.categories);
		dropMissingChoice(this.form.controls.accountId, this.data.accounts);
	}

	/** The account of the filter, if it is among the accounts, or else the first one. */
	private initialAccountId() {
		const { accountId } = this.data;
		const accounts = this.data.accounts();
		return accounts.some((account) => account.id === accountId) ? accountId : (accounts[0]?.id ?? '');
	}

	/** The date by its day: today starts with the time, and the calendar gives the days without it. */
	private typed() {
		const { date, ...fields } = this.form.getRawValue();
		return { ...fields, date: date?.toDateString() };
	}

	protected submit() {
		if (this.form.invalid || this.saving()) return;
		const { type, value, date, categoryId, accountId, description } = this.form.getRawValue();
		const amount = parseFloat(value.replace(',', '.'));
		const input: TransactionInput = {
			description: description.trim(),
			categoryId,
			accountId,
			value: type === 'out' ? -amount : amount,
			date: DateUtils.toApiDate(date),
		};
		this.dialogSaving.save(this.data.save(input), input);
	}
}
