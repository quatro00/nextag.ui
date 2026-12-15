import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    effect,
    inject,
    signal,
    untracked,
} from '@angular/core';
import {
    MAT_DIALOG_DATA,
    MatDialogModule,
    MatDialogRef,
} from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
    EmpresaContextoService,
} from '@/app/core/empresa-contexto.service';
import {
    ContratoRenovacionesService,
} from '../../services/contrato-renovaciones.service';
import {
    ContratoRenovacion,
} from '../../types/contrato-renovacion.types';
import {
    ContratoRenovacionDetalleDialogData,
} from '../../types/contrato-renovacion-detalle-dialog.types';
import {
    formatearFechaContrato,
    formatearMontoContrato,
} from '../../utils/contrato.utils';

@Component({
    selector: 'app-contrato-renovacion-detalle-dialog',

    templateUrl: './contrato-renovacion-detalle-dialog.html',

    imports: [
        MatDialogModule,
        MatButtonModule,
        MatIconModule,
        MatProgressSpinnerModule,
    ],
})
export default class ContratoRenovacionDetalleDialog {

    protected readonly data =
        inject<ContratoRenovacionDetalleDialogData>(
            MAT_DIALOG_DATA
        );

    private readonly dialogRef =
        inject(
            MatDialogRef<
                ContratoRenovacionDetalleDialog,
                void
            >
        );

    private readonly renovacionesService =
        inject(ContratoRenovacionesService);

    private readonly empresaContexto =
        inject(EmpresaContextoService);

    // =====================================================
    // ESTADO
    // =====================================================

    protected readonly renovacion =
        signal<ContratoRenovacion | null>(null);

    protected readonly loading =
        signal(false);

    protected readonly errorMessage =
        signal<string | null>(null);

    private readonly recarga =
        signal(0);

    // =====================================================
    // PROPIEDADES CALCULADAS
    // =====================================================

    protected readonly contextoValido =
        computed(() =>

            this.empresaContexto.seleccionada()?.id ===
                this.data.empresaId

        );

    protected readonly diferenciaMonto =
        computed<number | null>(() => {

            const renovacion =
                this.renovacion();

            if (
                !renovacion ||
                renovacion.montoAnterior === null ||
                renovacion.montoNuevo === null
            ) {
                return null;
            }

            const diferencia =
                renovacion.montoNuevo -
                renovacion.montoAnterior;

            return Number(
                diferencia.toFixed(2)
            );
        });

    protected readonly porcentajeVariacion =
        computed<number | null>(() => {

            const renovacion =
                this.renovacion();

            const diferencia =
                this.diferenciaMonto();

            if (
                !renovacion ||
                renovacion.montoAnterior === null ||
                renovacion.montoAnterior === 0 ||
                diferencia === null
            ) {
                return null;
            }

            return (
                diferencia /
                renovacion.montoAnterior
            ) * 100;
        });

    protected readonly textoVariacion =
        computed(() => {

            const renovacion =
                this.renovacion();

            if (!renovacion) {
                return '—';
            }

            if (
                renovacion.montoAnterior === null &&
                renovacion.montoNuevo === null
            ) {

                return 'Sin monto definido';
            }

            if (renovacion.montoAnterior === null) {

                return 'Se estableció un monto';
            }

            if (renovacion.montoNuevo === null) {

                return 'Se eliminó el monto definido';
            }

            const diferencia =
                this.diferenciaMonto();

            if (diferencia === null) {
                return '—';
            }

            if (diferencia > 0) {

                return 'Incremento del monto';
            }

            if (diferencia < 0) {

                return 'Disminución del monto';
            }

            return 'Sin cambios en el monto';
        });

    protected readonly claseVariacion =
        computed(() => {

            const diferencia =
                this.diferenciaMonto();

            if (
                diferencia === null ||
                diferencia === 0
            ) {

                return 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
            }

            if (diferencia > 0) {

                return 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300';
            }

            return 'bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-300';
        });

    protected readonly formatoFecha =
        formatearFechaContrato;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    constructor() {

        effect(onCleanup => {

            const contextoValido =
                this.contextoValido();

            // Dependencia para reintentar la consulta.
            this.recarga();

            let cancelado = false;

            const subscription = untracked(() => {

                this.renovacion.set(null);

                this.errorMessage.set(null);

                this.loading.set(false);

                if (!contextoValido) {

                    this.dialogRef.close();

                    return undefined;
                }

                this.loading.set(true);

                return this.renovacionesService

                    .getById(

                        this.data.contratoId,

                        this.data.renovacionId

                    )

                    .subscribe({

                        next: renovacion => {

                            if (
                                cancelado ||
                                !this.contextoValido()
                            ) {
                                return;
                            }

                            if (

                                renovacion.id !==
                                    this.data.renovacionId ||

                                renovacion.contratoId !==
                                    this.data.contratoId ||

                                renovacion.empresaId !==
                                    this.data.empresaId

                            ) {

                                this.errorMessage.set(

                                    'La información recibida no corresponde a la renovación seleccionada.'

                                );

                                this.loading.set(false);

                                return;
                            }

                            this.renovacion.set(
                                renovacion
                            );

                            this.loading.set(false);
                        },

                        error: (error: unknown) => {

                            if (
                                cancelado ||
                                !this.contextoValido()
                            ) {
                                return;
                            }

                            this.renovacion.set(null);

                            this.errorMessage.set(

                                this.mensajeError(

                                    error,

                                    'No fue posible consultar el detalle de la renovación.'

                                )

                            );

                            this.loading.set(false);
                        },

                    });

            });

            onCleanup(() => {

                cancelado = true;

                subscription?.unsubscribe();

            });
        });
    }

    // =====================================================
    // ACCIONES
    // =====================================================

    protected cerrar(): void {

        this.dialogRef.close();
    }

    protected reintentar(): void {

        if (
            this.loading() ||
            !this.contextoValido()
        ) {
            return;
        }

        this.recarga.update(
            valor => valor + 1
        );
    }

    // =====================================================
    // FORMATEADORES
    // =====================================================

    protected formatoMonto(
        monto: number | null
    ): string {

        return formatearMontoContrato(

            monto,

            this.data.moneda

        );
    }

    protected formatoDiferencia(
        diferencia: number | null
    ): string {

        if (diferencia === null) {
            return '—';
        }

        const prefijo =
            diferencia > 0
                ? '+'
                : '';

        return `${prefijo}${this.formatoMonto(diferencia)}`;
    }

    protected formatoPorcentaje(
        porcentaje: number | null
    ): string {

        if (porcentaje === null) {
            return '—';
        }

        return new Intl.NumberFormat(
            'es-MX',
            {
                style: 'percent',

                minimumFractionDigits: 2,

                maximumFractionDigits: 2,

                signDisplay: 'exceptZero',
            }
        ).format(
            porcentaje / 100
        );
    }

    protected formatoFechaHora(
        valor: string | null | undefined
    ): string {

        if (!valor) {
            return '—';
        }

        const tieneZonaHoraria =
            /(?:Z|[+-]\d{2}:\d{2})$/i.test(
                valor
            );

        const valorUtc =
            tieneZonaHoraria
                ? valor
                : `${valor}Z`;

        const fecha =
            new Date(valorUtc);

        if (
            Number.isNaN(fecha.getTime())
        ) {
            return '—';
        }

        return new Intl.DateTimeFormat(

            'es-MX',

            {
                dateStyle: 'medium',

                timeStyle: 'short',

                timeZone: 'America/Monterrey',
            }

        ).format(fecha);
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

            if (error.status === 403) {

                return 'No tienes permisos para consultar esta renovación.';
            }

            if (error.status === 404) {

                return 'No se encontró la renovación seleccionada.';
            }
        }

        return fallback;
    }
}