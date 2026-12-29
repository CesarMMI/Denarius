import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

const APP_NAME = 'Denarius';

/** The title of the browser tab: the `title` of the route, then the app. */
@Injectable()
export class PageTitle extends TitleStrategy {
	private readonly title = inject(Title);

	override updateTitle(state: RouterStateSnapshot) {
		const page = this.buildTitle(state);
		this.title.setTitle(page ? `${page} · ${APP_NAME}` : APP_NAME);
	}
}
