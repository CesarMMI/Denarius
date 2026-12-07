import { Component, computed, input, model } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { columnLabels } from '../../parsing/csv';
import { suggestMapping } from '../../parsing/import-file';
import { ImportFile, ImportMapping, ValueFormat } from '../../types/import';

type ColumnRole = 'dateColumn' | 'descriptionColumn' | 'valueColumn';

/** The option "Nenhuma" of the description; a select does not keep `null` as a value. */
const NO_COLUMN = -1;

/** The header line, the column of each role and the format of the value, as the person chooses them. */
@Component({
	selector: 'app-import-mapping',
	templateUrl: './import-mapping.html',
	styleUrl: './import-mapping.scss',
	imports: [MatButtonToggleModule, MatFormFieldModule, MatSelectModule],
})
export class ImportMappingComponent {
	readonly file = input.required<ImportFile>();
	/** Every change is a whole new mapping; choosing another header suggests the columns for it again (FR-006). */
	readonly mapping = model.required<ImportMapping>();
	/** Locks every field while the import is being sent (FR-019). */
	readonly disabled = input(false);

	protected readonly noColumn = NO_COLUMN;

	protected readonly headers = computed(() => {
		const { records, headerCandidates } = this.file();
		return headerCandidates.map((index) => ({
			index,
			label: `Linha ${records[index].line}: ${records[index].fields.join('; ')}`,
		}));
	});

	protected readonly columns = computed(() =>
		columnLabels(this.file().records[this.mapping().headerIndex].fields).map((label, index) => ({ index, label })),
	);

	protected setHeader(headerIndex: number) {
		this.mapping.set(suggestMapping(this.file(), headerIndex));
	}

	/** One column has one role: choosing it for this role takes it from the others. */
	protected setColumn(role: ColumnRole, column: number) {
		const chosen = column === NO_COLUMN ? null : column;
		const roles: ColumnRole[] = ['dateColumn', 'descriptionColumn', 'valueColumn'];
		const next = { ...this.mapping(), [role]: chosen };
		if (chosen !== null) {
			for (const other of roles) if (other !== role && next[other] === chosen) next[other] = null;
		}
		this.mapping.set(next);
	}

	protected setFormat(valueFormat: ValueFormat) {
		this.mapping.update((mapping) => ({ ...mapping, valueFormat }));
	}
}
