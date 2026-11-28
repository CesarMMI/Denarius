import localePt from '@angular/common/locales/pt';
import { registerLocaleData } from '@angular/common';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { showStartupError } from './app/core/utils/startup-error';

registerLocaleData(localePt);

bootstrapApplication(App, appConfig).catch((err) => {
	console.error(err);
	showStartupError(document);
});
