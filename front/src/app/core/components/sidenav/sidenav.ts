import { Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
	selector: 'app-sidenav',
	templateUrl: './sidenav.html',
	styleUrl: './sidenav.scss',
	imports: [MatIconModule, MatListModule, MatToolbarModule, RouterLink, RouterLinkActive],
})
export class Sidenav {
	protected readonly links = [
		{ route: '/reports', label: 'Relatórios', icon: 'insights' },
		{ route: '/transactions', label: 'Transações', icon: 'receipt_long' },
		{ route: '/import', label: 'Importação', icon: 'upload_file' },
		{ route: '/categories', label: 'Categorias', icon: 'sell' },
		{ route: '/accounts', label: 'Contas', icon: 'account_balance_wallet' },
	];
}
