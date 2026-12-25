import { HttpBackend, HttpClient } from '@angular/common/http';
import { computed, inject, Injectable } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

const URL = 'data/default-colors.json';

@Injectable({
	providedIn: 'root',
})
export class ColorsService {
	// The palette is a file of the app: without the interceptors, its relative URL does not go to the API.
	private readonly httpClient = new HttpClient(inject(HttpBackend));
	private readonly _resource = rxResource({ stream: () => this.httpClient.get<string[]>(URL) });

	readonly resource = this._resource.asReadonly();
	readonly colors = computed(() => (this.resource.hasValue() ? this.resource.value() : []));
}
