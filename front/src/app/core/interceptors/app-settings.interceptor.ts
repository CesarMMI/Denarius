import { HttpInterceptorFn } from '@angular/common/http';
import { AppSettings } from '../injectables/app-settings';
import { inject } from '@angular/core';
import { delay } from 'rxjs';

export const appSettingsInterceptor: HttpInterceptorFn = (req, next) => {
	const settings = inject(AppSettings).settings;
	if (!settings) return next(req);

	const delayTime = settings.apiDelay ?? 0;
	const newReq = req.clone({ url: new URL(req.url, settings.apiUrl ?? '').toString() });

	return next(newReq).pipe(delay(delayTime));
};
