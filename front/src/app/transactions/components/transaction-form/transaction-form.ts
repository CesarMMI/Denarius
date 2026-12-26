import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerIntl, MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { Observable } from 'rxjs';
import { Account } from '../../../shared/accounts/account';
import { Category } from '../../../shared/categories/category';
import { PtBrDatepickerIntl } from '../../../shared/date/injectables/pt-br-datepicker-intl';
import { DateUtils } from '../../../shared/date/utils/date-utils';
import { Transaction, TransactionInput } from '../../types/transaction';

export interface TransactionFormData {
	transaction?: Transaction;
	categories: Category[];
	accounts: Account[];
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
export class TransactionForm {
	protected readonly data = inject<TransactionFormData>(MAT_DIALOG_DATA);
	private readonly dialogRef = inject<MatDialogRef<TransactionForm, TransactionInput>>(MatDialogRef);

	protected readonly descriptionMaxLength = 255;

	/** True from "Salvar" until the API answers: the dialog can't be saved again, cancelled or closed meanwhile. */
	protected readonly saving = signal(false);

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
		categoryId: new FormControl(this.transaction?.categoryId ?? this.data.categories[0]?.id ?? '', {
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

	/** The account of the filter, if it is among the accounts, or else the first one. */
	private initialAccountId() {
		const { accounts, accountId } = this.data;
		return accounts.some((account) => account.id === accountId) ? accountId : (accounts[0]?.id ?? '');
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
		this.saving.set(true);
		this.dialogRef.disableClose = true;
		// The page shows the outcome; a refusal leaves the dialog open with what was typed.
		this.data.save(input).subscribe({
			next: () => this.dialogRef.close(input),
			error: () => {
				this.saving.set(false);
				this.dialogRef.disableClose = false;
			},
		});
	}
}
