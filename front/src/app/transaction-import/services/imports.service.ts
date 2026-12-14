import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { ImportReading } from '../types/import-layout';
import { ImportPreviewResponse } from '../types/import-preview-response';

@Injectable({
	providedIn: 'root',
})
export class ImportsService {
	private readonly httpClient = inject(HttpClient);

	/**
	 * Reads the file in the API with the reading, and with the account when there is one (for the possible duplicates).
	 * The reading goes as a text field with its JSON, and not as a `Blob`: a second file part would be refused.
	 */
	preview(file: Blob, reading: ImportReading, accountId?: string | null) {
		const body = new FormData();
		body.append('file', file);
		body.append('reading', JSON.stringify(reading));
		if (accountId) body.append('accountId', accountId);
		return this.httpClient.post<ImportPreviewResponse>('imports/preview', body);
	}
}
