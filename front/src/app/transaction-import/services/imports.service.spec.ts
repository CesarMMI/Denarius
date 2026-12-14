import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { buildImportPreviewLine, buildImportReading } from '../testing/import-fixtures';
import { ImportsService } from './imports.service';

const CORRENTE_ID = '7c1d2e3f-0000-4000-8000-0000000000c1';

describe('ImportsService', () => {
	let service: ImportsService;
	let httpTesting: HttpTestingController;

	const file = new File(['05/11/2026;PADARIA;-42,90'], 'extrato.txt', { type: 'text/plain' });

	beforeEach(() => {
		TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
		service = TestBed.inject(ImportsService);
		httpTesting = TestBed.inject(HttpTestingController);
	});

	afterEach(() => httpTesting.verify());

	it('preview should POST the file and the reading as multipart form data and return the lines', () => {
		const reading = buildImportReading();
		const response = { lines: [buildImportPreviewLine({ line: 1 })] };
		let result: unknown;
		service.preview(file, reading).subscribe((value) => (result = value));

		const req = httpTesting.expectOne('imports/preview');
		expect(req.request.method).toBe('POST');
		expect(req.request.body).toBeInstanceOf(FormData);
		req.flush(response);
		expect(result).toEqual(response);
	});

	it('preview should send one file part and the reading as a text field with the JSON, not as a Blob', () => {
		const reading = buildImportReading({ invertSign: true });
		service.preview(file, reading).subscribe();

		const req = httpTesting.expectOne('imports/preview');
		const body = req.request.body as FormData;
		expect(body.getAll('file')).toHaveLength(1);
		expect(body.get('file')).toBeInstanceOf(File);
		expect((body.get('file') as File).size).toBe(file.size);
		const sent = body.get('reading');
		expect(typeof sent).toBe('string');
		expect(JSON.parse(sent as string)).toEqual(reading);
		expect([...body.keys()].sort()).toEqual(['file', 'reading']);
		req.flush({ lines: [] });
	});

	it('preview should send the account only when there is one', () => {
		service.preview(file, buildImportReading(), CORRENTE_ID).subscribe();
		const withAccount = httpTesting.expectOne('imports/preview');
		expect((withAccount.request.body as FormData).get('accountId')).toBe(CORRENTE_ID);
		withAccount.flush({ lines: [] });

		service.preview(file, buildImportReading(), null).subscribe();
		const withNull = httpTesting.expectOne('imports/preview');
		expect((withNull.request.body as FormData).has('accountId')).toBe(false);
		withNull.flush({ lines: [] });

		service.preview(file, buildImportReading()).subscribe();
		const without = httpTesting.expectOne('imports/preview');
		expect((without.request.body as FormData).has('accountId')).toBe(false);
		without.flush({ lines: [] });
	});
});
