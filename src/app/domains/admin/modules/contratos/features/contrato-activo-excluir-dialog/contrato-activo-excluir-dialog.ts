import {
    Component,
    inject,
} from '@angular/core';
import {
    FormBuilder,
    ReactiveFormsModule,
    Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
    MAT_DIALOG_DATA,
    MatDialogModule,
    MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import {
    ContratoActivo,
    ContratoActivoExcluir,
} from '../../types/contrato-activo.types';

@Component({
    selector: 'app-contrato-activo-excluir-dialog',

    templateUrl: './contrato-activo-excluir-dialog.html',

    imports: [
        ReactiveFormsModule,
        MatDialogModule,
        MatButtonModule,
        MatFormFieldModule,
        MatInputModule,
        MatIconModule,
    ],
})
export default class ContratoActivoExcluirDialog {

    protected readonly data =
        inject<ContratoActivo>(MAT_DIALOG_DATA);

    private readonly dialogRef =
        inject(
            MatDialogRef<
                ContratoActivoExcluirDialog,
                ContratoActivoExcluir
            >
        );

    private readonly fb =
        inject(FormBuilder);

    protected readonly maxMotivo = 500;

    protected readonly form =
        this.fb.nonNullable.group({

            motivo: [
                '',
                [
                    Validators.required,
                    Validators.maxLength(this.maxMotivo),
                    Validators.pattern(/\S/),
                ],
            ],

        });

    protected cancelar(): void {

        this.dialogRef.close();
    }

    protected confirmar(): void {

        if (this.form.invalid) {

            this.form.markAllAsTouched();

            return;
        }

        const motivo =
            this.form.controls.motivo.value.trim();

        if (!motivo || motivo.length > this.maxMotivo) {

            return;
        }

        this.dialogRef.close({
            motivo,
        });
    }
}