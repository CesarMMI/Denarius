import { Component, input } from '@angular/core';
import { FileStartLine } from '../../reading/file-start';

@Component({
	selector: 'app-file-start',
	templateUrl: './file-start.html',
	styleUrl: './file-start.scss',
})
export class FileStart {
	readonly lines = input.required<FileStartLine[]>();
}
