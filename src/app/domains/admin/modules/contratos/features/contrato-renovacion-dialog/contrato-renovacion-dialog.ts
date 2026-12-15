import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    signal,
    untracked,
} from '@angular/core';
import {
    AbstractControl,
    FormBuilder,
    ReactiveFormsModule,
    ValidationErrors,
    Validators,
} from '@angular/forms';
import {
    MAT_DIALOG_DATA,
    MatDialogModule,
    MatDialogRef,
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
    takeUntilDestroyed,
} from '@angular/core/rxjs-interop';
import {
    EmpresaContextoService,
} from '@/app/core/empresa-contexto.service';
import {
    ContratoRenovacionesService,
} from '../../services/contrato-renovaciones.service';
import {
    ContratoRenovacionGuardar,
    ContratoRenovacionInformacion,
} from '../../types/contrato-renovacion.types';
import {
    ContratoRenovacionDialogData,
    ContratoRenovacionDialogResult,
} from '../../types/contrato-renovacion-dialog.types';
import {
    obtenerFechaFormulario,
    formatearFechaContrato,
    formatearMontoContrato,
} from '../../utils/contrato.utils';
import { AuthService } from '@/app/domains/auth/services/auth.services';
import { AUTH_ROLES } from '@/app/domains/auth/constants/auth.roles';

@Component({
    selector: 'app-contrato-renovacion-dialog',
    templateUrl: './contrato-renovacion-dialog.html',
    imports: [
        ReactiveFormsModule,
        MatDialogModule,
        MatButtonModule,
        MatIconModule,
        MatFormFieldModule,
        MatInputModule,
        MatCheckboxModule,
        MatProgressSpinnerModule,
    ],
})
export default class ContratoRenovacionDialog {

    protected readonly data =
        inject<ContratoRenovacionDialogData>(
            MAT_DIALOG_DATA
        );

    private readonly dialogRef =
        inject(
            MatDialogRef<
                ContratoRenovacionDialog,
                ContratoRenovacionDialogResult
            >
        );

    private readonly fb =
        inject(FormBuilder);

    private readonly destroyRef =
        inject(DestroyRef);

    private readonly renovacionesService =
        inject(ContratoRenovacionesService);

    private readonly empresaContexto =
        inject(EmpresaContextoService);

    private readonly auth =
        inject(AuthService);

    // =====================================================
    // CONSTANTES
    // =====================================================

    protected readonly maxMotivo = 500;

    protected readonly maxMonto =
        Number.MAX_SAFE_INTEGER / 100;

    // =====================================================
    // ESTADO
    // =====================================================

    protected readonly informacion =
        signal<ContratoRenovacionInformacion | null>(
            null
        );

    protected readonly loading =
        signal(false);

    protected readonly saving =
        signal(false);

    protected readonly conflicto =
        signal(false);

    protected readonly resultadoIncierto =
        signal(false);

    protected readonly requiereRecarga =
        computed(() =>

            this.conflicto() ||

            this.resultadoIncierto()

        );

    protected readonly errorMessage =
        signal<string | null>(null);

    protected readonly validationMessage =
        signal<string | null>(null);

    protected readonly contextoValido =
        computed(() =>
            this.empresaContexto.seleccionada()?.id ===
            this.data.empresaId
        );

    protected readonly tienePermisos =
        computed(() =>
            this.auth.hasAnyRole([
                AUTH_ROLES.ADMINISTRADOR,
                AUTH_ROLES.ADMIN_EMPRESA,
            ])
        );

    protected readonly puedeRenovar =
        computed(() => {
            const informacion =
                this.informacion();
            return (
                this.contextoValido() &&
                this.tienePermisos() &&
                informacion?.puedeRenovar === true &&
                !this.loading() &&
                !this.saving() &&
                !this.requiereRecarga()
            );
        });

    protected readonly formatoFecha =
        formatearFechaContrato;

    protected readonly formatoMonto =
        formatearMontoContrato;

    // =====================================================
    // FORMULARIO
    // =====================================================

    protected readonly form =
        this.fb.group({

            fechaInicioNueva:
                this.fb.nonNullable.control(
                    '',
                    [
                        Validators.required,
                    ]
                ),

            fechaFinNueva:
                this.fb.nonNullable.control(
                    '',
                    [
                        Validators.required,
                    ]
                ),

            conservarMontoActual:
                this.fb.nonNullable.control(true),

            montoNuevo:
                this.fb.control<number | null>(
                    null,
                    [
                        Validators.min(0),
                        Validators.max(this.maxMonto),
                        this.validarDecimales,
                    ]
                ),

            motivo:
                this.fb.nonNullable.control(
                    '',
                    [
                        Validators.required,
                        Validators.maxLength(
                            this.maxMotivo
                        ),
                        Validators.pattern(/\S/),
                    ]
                ),

            observaciones:
                this.fb.nonNullable.control(''),

        });

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    constructor() {

        this.form.controls.conservarMontoActual

            .valueChanges

            .pipe(
                takeUntilDestroyed(this.destroyRef)
            )

            .subscribe(conservar => {

                if (conservar) {

                    this.form.controls.montoNuevo
                        .setValue(null);

                    this.form.controls.montoNuevo
                        .disable({
                            emitEvent: false,
                        });

                } else {

                    this.form.controls.montoNuevo
                        .enable({
                            emitEvent: false,
                        });

                    this.form.controls.montoNuevo
                        .setValue(
                            this.informacion()
                                ?.montoActual ?? null
                        );
                }
            });

        this.form.valueChanges
            .pipe(
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe(() => {

                this.validationMessage.set(null);
            });
        effect(() => {
            const contextoValido =
                this.contextoValido();
            const tienePermisos =
                this.tienePermisos();
            const guardando =
                this.saving();
            if (
                contextoValido &&
                tienePermisos
            ) {
                return;
            }
            untracked(() => {
                if (guardando) {
                    this.resultadoIncierto.set(true);
                    this.errorMessage.set(
                        'El contexto o los permisos del usuario cambiaron durante la operación.'
                    );
                    return;
                }

                this.dialogRef.close({
                    tipo: 'requiere-recarga',
                    motivo: 'resultado-incierto',
                });
            });
        });
        this.cargarInformacion();
    }

    // =====================================================
    // INFORMACIÓN PARA RENOVAR
    // =====================================================

    protected cargarInformacion(): void {

        if (

            this.loading() ||
            this.saving() ||
            this.requiereRecarga() ||
            !this.contextoValido() ||
            !this.tienePermisos()

        ) {
            return;
        }

        // Conservar el resto del método.
        this.loading.set(true);
        this.errorMessage.set(null);
        this.validationMessage.set(null);
        this.informacion.set(null);
        this.renovacionesService
            .getInformacion(
                this.data.contratoId
            )
            .pipe(
                takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
                next: informacion => {

                    if (
                        !this.contextoValido() ||
                        !this.tienePermisos()
                    ) {

                        this.loading.set(false);

                        this.dialogRef.close({
                            tipo: 'cancelada',
                        });

                        return;
                    }
                    if (
                        informacion.contratoId !==
                        this.data.contratoId
                    ) {
                        this.errorMessage.set(
                            'La información recibida no corresponde al contrato seleccionado.'
                        );
                        this.loading.set(false);
                        return;
                    }
                    this.informacion.set(
                        informacion
                    );
                    this.conflicto.set(false);
                    this.inicializarFormulario(
                        informacion
                    );
                    this.loading.set(false);
                },

                error: (error: unknown) => {

                    this.loading.set(false);

                    if (
                        !this.contextoValido() ||
                        !this.tienePermisos()
                    ) {

                        this.dialogRef.close({
                            tipo: 'cancelada',
                        });

                        return;
                    }
                    this.errorMessage.set(
                        this.mensajeError(
                            error,
                            'No fue posible consultar la información necesaria para renovar el contrato.'
                        )
                    );
                },

            });
    }

    private inicializarFormulario(
        informacion: ContratoRenovacionInformacion
    ): void {

        this.form.reset({

            fechaInicioNueva:
                obtenerFechaFormulario(
                    informacion.fechaInicioSugerida
                ),

            fechaFinNueva:
                obtenerFechaFormulario(
                    informacion.fechaFinSugerida
                ),

            conservarMontoActual: true,

            montoNuevo: null,

            motivo: '',

            observaciones: '',

        }, {
            emitEvent: false,
        });

        this.restaurarControles();

        this.form.markAsPristine();

        this.form.markAsUntouched();
    }

    private restaurarControles(): void {

        this.form.enable({
            emitEvent: false,
        });

        const informacion =
            this.informacion();

        if (
            !informacion ||
            !informacion.puedeRenovar
        ) {

            this.form.disable({
                emitEvent: false,
            });

            return;
        }

        if (!informacion.estaVencido) {

            this.form.controls.fechaInicioNueva
                .disable({
                    emitEvent: false,
                });
        }

        if (
            this.form.controls.conservarMontoActual
                .value
        ) {

            this.form.controls.montoNuevo
                .disable({
                    emitEvent: false,
                });
        }
    }

    // =====================================================
    // ACCIONES
    // =====================================================

    protected cancelar(): void {
        if (this.saving()) {
            return;
        }
        if (this.requiereRecarga()) {
            this.dialogRef.close({
                tipo: 'requiere-recarga',
                motivo:
                    this.resultadoIncierto()
                        ? 'resultado-incierto'
                        : 'conflicto',
            });
            return;
        }

        this.dialogRef.close({
            tipo: 'cancelada',
        });
    }

    protected cerrarYActualizar(): void {
        if (
            this.saving() ||
            !this.requiereRecarga()
        ) {
            return;
        }

        this.dialogRef.close({
            tipo: 'requiere-recarga',
            motivo:
                this.resultadoIncierto()
                    ? 'resultado-incierto'
                    : 'conflicto',
        });
    }

    protected guardar(): void {

        if (!this.puedeRenovar()) {
            return;
        }

        const informacion =
            this.informacion();

        if (!informacion) {
            return;
        }

        this.errorMessage.set(null);
        this.validationMessage.set(null);
        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return;
        }

        const valores =
            this.form.getRawValue();
        const errorVigencia =
            this.validarVigencia(
                informacion,
                valores.fechaInicioNueva,
                valores.fechaFinNueva
            );

        if (errorVigencia) {
            this.validationMessage.set(
                errorVigencia
            );

            return;
        }

        if (!informacion.fechaFinActual) {

            this.validationMessage.set(
                'El contrato no tiene una fecha de vencimiento válida.'
            );

            return;
        }

        const motivo =
            valores.motivo.trim();

        if (
            !motivo ||
            motivo.length > this.maxMotivo
        ) {

            this.form.controls.motivo
                .markAsTouched();

            this.validationMessage.set(
                'Debes proporcionar un motivo de renovación válido.'
            );

            return;
        }

        const dto: ContratoRenovacionGuardar = {

            fechaInicioNueva:
                valores.fechaInicioNueva,

            fechaFinNueva:
                valores.fechaFinNueva,

            conservarMontoActual:
                valores.conservarMontoActual,

            montoNuevo:
                valores.conservarMontoActual
                    ? null
                    : valores.montoNuevo,

            motivo,

            observaciones:
                valores.observaciones.trim() ||
                null,

            // Información original del contrato.
            // No modificar los valores de concurrencia.

            fechaInicioEsperada:
                informacion.fechaInicioActual,

            fechaFinEsperada:
                informacion.fechaFinActual,

            montoEsperado:
                informacion.montoActual,

            ultimaRenovacionEsperada:
                informacion.ultimaRenovacion,

            fechaActualizacionEsperada:
                informacion.fechaActualizacion,
        };

        this.saving.set(true);

        this.dialogRef.disableClose = true;

        this.form.disable({
            emitEvent: false,
        });

        this.renovacionesService

            .renovar(
                this.data.contratoId,
                dto
            )

            .pipe(
                takeUntilDestroyed(this.destroyRef)
            )

            .subscribe({

                next: resultado => {

                    const contextoValido =
                        this.contextoValido();

                    const tienePermisos =
                        this.tienePermisos();

                    this.saving.set(false);

                    if (
                        !contextoValido ||
                        !tienePermisos
                    ) {

                        this.dialogRef.close({

                            tipo: 'requiere-recarga',

                            motivo: 'resultado-incierto',

                        });

                        return;
                    }

                    if (

                        !resultado?.contrato ||

                        !resultado?.renovacion ||

                        resultado.contrato.id !==
                        this.data.contratoId ||

                        resultado.contrato.empresaId !==
                        this.data.empresaId ||

                        resultado.renovacion.contratoId !==
                        this.data.contratoId ||

                        resultado.renovacion.empresaId !==
                        this.data.empresaId

                    ) {

                        this.resultadoIncierto.set(
                            true
                        );

                        this.errorMessage.set(

                            'No fue posible verificar la respuesta de la renovación. Actualiza el contrato y revisa su historial antes de intentar otra operación.'

                        );

                        return;
                    }

                    this.dialogRef.close({

                        tipo: 'registrada',

                        resultado,

                    });
                },

                error: (error: unknown) => {

                    this.saving.set(false);

                    if (
                        !this.contextoValido() ||
                        !this.tienePermisos()
                    ) {

                        this.dialogRef.close({

                            tipo: 'requiere-recarga',

                            motivo: 'resultado-incierto',

                        });

                        return;
                    }

                    if (
                        error instanceof HttpErrorResponse &&
                        error.status === 409
                    ) {

                        this.conflicto.set(
                            true
                        );

                        this.errorMessage.set(

                            'El contrato fue modificado mientras preparabas la renovación. Actualiza su información y revisa el historial antes de continuar.'

                        );

                        return;
                    }

                    if (

                        !(error instanceof HttpErrorResponse) ||

                        error.status === 0 ||

                        error.status === 408 ||

                        error.status >= 500 ||

                        (
                            error.status >= 200 &&
                            error.status < 300
                        )

                    ) {

                        this.resultadoIncierto.set(
                            true
                        );

                        this.errorMessage.set(

                            'No fue posible confirmar si la renovación se registró correctamente. Debes actualizar el contrato y consultar su historial antes de realizar otra renovación.'

                        );

                        return;
                    }

                    if (
                        error.status === 401 ||
                        error.status === 403 ||
                        error.status === 404
                    ) {
                        this.conflicto.set(true);
                        this.errorMessage.set(
                            this.mensajeError(
                                error,
                                'La renovación ya no se encuentra disponible.'
                            )
                        );
                        return;
                    }
                    this.restaurarControles();
                    this.errorMessage.set(
                        this.mensajeError(
                            error,
                            'No fue posible registrar la renovación.'
                        )

                    );
                },

            });
    }

    // =====================================================
    // VALIDACIONES
    // =====================================================

    private validarDecimales(
        control: AbstractControl
    ): ValidationErrors | null {

        const valor: unknown =
            control.value;

        if (
            valor === null ||
            valor === undefined ||
            valor === ''
        ) {
            return null;
        }

        if (
            typeof valor !== 'number' ||
            !Number.isFinite(valor)
        ) {

            return {
                montoInvalido: true,
            };
        }

        if (!/^\d+(\.\d{1,2})?$/.test(
            String(valor)
        )) {

            return {
                decimalesInvalidos: true,
            };
        }

        return null;
    }

    private validarVigencia(

        informacion: ContratoRenovacionInformacion,

        fechaInicioNueva: string,

        fechaFinNueva: string

    ): string | null {

        const fechaInicioAnterior =
            obtenerFechaFormulario(
                informacion.fechaInicioActual
            );

        const fechaFinAnterior =
            obtenerFechaFormulario(
                informacion.fechaFinActual
            );

        const hoy =
            this.obtenerHoy();

        if (
            !fechaInicioNueva ||
            !fechaFinNueva
        ) {

            return 'Las nuevas fechas de vigencia son obligatorias.';
        }

        if (
            fechaFinNueva <
            fechaInicioNueva
        ) {

            return 'La nueva fecha de fin no puede ser anterior a la fecha de inicio.';
        }

        if (
            fechaFinNueva <=
            fechaFinAnterior
        ) {

            return 'La nueva fecha de fin debe ser posterior al vencimiento anterior.';
        }

        if (fechaFinNueva < hoy) {

            return 'La nueva vigencia no puede encontrarse vencida.';
        }

        if (!informacion.estaVencido) {

            if (
                fechaInicioNueva !==
                fechaInicioAnterior
            ) {

                return 'Para renovar un contrato vigente debes conservar su fecha de inicio actual.';
            }

        } else {

            if (
                fechaInicioNueva <=
                fechaFinAnterior
            ) {

                return 'La nueva fecha de inicio debe ser posterior al vencimiento anterior.';
            }

            if (
                fechaInicioNueva > hoy
            ) {

                return 'La nueva vigencia debe haber iniciado para poder reactivar el contrato.';
            }
        }

        return null;
    }

    protected obtenerHoy(): string {

        const partes =
            new Intl.DateTimeFormat(
                'en-US',
                {
                    timeZone: 'America/Monterrey',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                }
            ).formatToParts(new Date());

        const anio =
            partes.find(
                x => x.type === 'year'
            )?.value;

        const mes =
            partes.find(
                x => x.type === 'month'
            )?.value;

        const dia =
            partes.find(
                x => x.type === 'day'
            )?.value;

        return `${anio}-${mes}-${dia}`;
    }

    // =====================================================
    // MANEJO DE ERRORES
    // =====================================================

    private mensajeError(

        error: unknown,

        fallback: string

    ): string {

        if (error instanceof HttpErrorResponse) {

            if (
                typeof error.error?.message ===
                'string'
            ) {

                return error.error.message;
            }

            const errores =
                error.error?.errors;

            if (
                errores &&
                typeof errores === 'object'
            ) {

                const mensajes =
                    Object.values(errores)

                        .flat()

                        .filter(

                            (x): x is string =>
                                typeof x === 'string'

                        );

                if (mensajes.length > 0) {

                    return mensajes.join(' ');
                }
            }

            if (error.status === 403) {

                return 'No tienes permisos para renovar este contrato.';
            }

            if (error.status === 404) {

                return 'No se encontró el contrato seleccionado.';
            }
        }

        return fallback;
    }
}