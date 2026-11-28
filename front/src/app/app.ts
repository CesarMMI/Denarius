import { Component } from '@angular/core';
import { MatSidenavModule } from '@angular/material/sidenav';
import { RouterOutlet } from '@angular/router';
import { Sidenav } from './core/components/sidenav/sidenav';

@Component({
	selector: 'app-root',
	imports: [
		RouterOutlet,
		MatSidenavModule,
		Sidenav
	],
	template: `
		<mat-sidenav-container fullscreen autosize>
			<mat-sidenav mode="side" opened disableClose>
				<app-sidenav />
			</mat-sidenav>
			<mat-sidenav-content>
				<router-outlet />
			</mat-sidenav-content>
		</mat-sidenav-container>
	`,
	styles: `
		mat-sidenav-content {
			padding: 1rem;
			max-height: 100%;
			box-sizing: border-box;
		}
	`,
})
export class App {

}
