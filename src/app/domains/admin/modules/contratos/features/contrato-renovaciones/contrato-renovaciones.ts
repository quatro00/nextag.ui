import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { EmpresaContextoService }
    from '@/app/core/empresa-contexto.service';
import { ContratoRenovacionesService }
    from '../../services/contrato-renovaciones.service';
import { ContratoRenovacion, ContratoRenovacionResultado }
    from '../../types/contrato-renovacion.types';
import {
    formatearFechaContrato,
    formatearMontoContrato,
} from '../../utils/contrato.utils';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { AuthService } from '@/app/domains/auth/services/auth.services';
import ContratoRenovacionDialog from '../contrato-renovacion-dialog/contrato-renovacion-dialog';
import { ContratoRenovacionDialogData, ContratoRenovacionDialogResult } from '../../types/contrato-renovacion-dialog.types';
import { AUTH_ROLES } from '@/app/domains/auth/constants/auth.roles';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import ContratoRenovacionDetalleDialog from '../contrato-renovacion-detalle-dialog/contrato-renovacion-detalle-dialog';
import { ContratoRenovacionDetalleDialogData } from '../../types/contrato-renovacion-detalle-dialog.types';

@Component({
    selector: 'app-contrato-renovaciones',
    templateUrl: './contrato-renovaciones.html',
    imports: [
        MatButtonModule,
        MatIconModule,
        MatProgressSpinnerModule,
        MatTooltipModule,
    ],
})
export default class ContratoRenovacionesComponent {

    private readonly renovacionesService =
        inject(ContratoRenovacionesService);

    private readonly empresaContexto =
        inject(EmpresaContextoService);

    private readonly dialog =
        inject(MatDialog);

    private readonly auth =
        inject(AuthService);

    private readonly destroyRef =
        inject(DestroyRef);

    private dialogoRenovacionRef?:
        MatDialogRef<
            ContratoRenovacionDialog,
            ContratoRenovacionDialogResult
        >;

    private dialogoDetalleRef?:
        MatDialogRef<
            ContratoRenovacionDetalleDialog,
            void
        >;

    private tokenBloqueoEmpresa?: symbol;

    private destruido = false;
    // =====================================================
    // INPUTS
    // =====================================================

    readonly contratoId =
        input.required<string>();

    readonly empresaId =
        input.required<string>();

    readonly moneda =
        input<string>('MXN');

    readonly visible =
        input<boolean>(true);

    readonly permiteRenovar =
        input<boolean>(false);

    readonly ocupado =
        input<boolean>(false);

    readonly renovado =
        output<ContratoRenovacionResultado>();

    readonly renovacionEnCurso =
        output<boolean>();

    readonly requiereActualizarContrato =
        output<'conflicto' | 'resultado-incierto'>();
    // =====================================================
    // ESTADO
    // =====================================================

    protected readonly renovaciones =
        signal<ContratoRenovacion[]>([]);

    protected readonly loading =
        signal(false);

    protected readonly errorMessage =
        signal<string | null>(null);

    private readonly recarga =
        signal(0);

    protected readonly abriendoRenovacion =
        signal(false);

    protected readonly abriendoDetalle =
        signal(false);

    protected readonly puedeGestionar =
        computed(() =>

            this.auth.hasAnyRole([
                AUTH_ROLES.ADMINISTRADOR,
                AUTH_ROLES.ADMIN_EMPRESA,

            ])

        );

    protected readonly mostrarBotonRenovar =
        computed(() =>
            this.puedeGestionar() &&
            this.permiteRenovar()
        );

    // =====================================================
    // PROPIEDADES CALCULADAS
    // =====================================================

    protected readonly totalRenovaciones =
        computed(() =>
            this.renovaciones().length
        );

    protected readonly ultimaRenovacion =
        computed(() =>
            this.renovaciones()[0] ?? null
        );

    protected readonly contextoValido =
        computed(() =>
            !!this.contratoId() &&
            !!this.empresaId() &&
            this.empresaId() ===
            this.empresaContexto.seleccionada()?.id
        );

    protected readonly formatoFecha =
        formatearFechaContrato;

    protected readonly formatoMonto =
        formatearMontoContrato;

    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    constructor() {

        effect(onCleanup => {

            const contratoId =
                this.contratoId();

            const empresaId =
                this.empresaId();

            const empresaSeleccionadaId =
                this.empresaContexto.seleccionada()?.id;

            const visible =
                this.visible();

            // Dependencia utilizada para recargar
            // manualmente el historial.
            this.recarga();

            let cancelado = false;

            const subscription = untracked(() => {

                this.renovaciones.set([]);

                this.errorMessage.set(null);

                this.loading.set(false);

                if (
                    !visible ||
                    !contratoId ||
                    !empresaId ||
                    empresaId !== empresaSeleccionadaId
                ) {
                    return undefined;
                }

                this.loading.set(true);

                return this.renovacionesService

                    .getAll(contratoId)

                    .subscribe({

                        next: renovaciones => {

                            if (
                                cancelado ||
                                !this.esContextoVigente(
                                    empresaId,
                                    contratoId
                                )
                            ) {
                                return;
                            }

                            const respuestaValida =
                                renovaciones.every(x =>
                                    x.empresaId === empresaId &&
                                    x.contratoId === contratoId
                                );

                            if (!respuestaValida) {

                                this.renovaciones.set([]);

                                this.errorMessage.set(
                                    'La información recibida no corresponde al contrato seleccionado.'
                                );

                                this.loading.set(false);

                                return;
                            }

                            const ordenadas = [
                                ...renovaciones,
                            ].sort(
                                (a, b) =>
                                    b.numeroRenovacion -
                                    a.numeroRenovacion
                            );

                            this.renovaciones.set(
                                ordenadas
                            );

                            this.loading.set(false);
                        },

                        error: (error: unknown) => {

                            if (
                                cancelado ||
                                !this.esContextoVigente(
                                    empresaId,
                                    contratoId
                                )
                            ) {
                                return;
                            }

                            this.renovaciones.set([]);

                            this.errorMessage.set(
                                this.mensajeError(
                                    error,
                                    'No fue posible cargar el historial de renovaciones.'
                                )
                            );

                            this.loading.set(false);

                            //-----
                        },


                    });
            });

            onCleanup(() => {

                cancelado = true;

                subscription?.unsubscribe();
            });
        });
        this.destroyRef.onDestroy(() => {

            this.destruido = true;

            const dialogoRenovacion =
                this.dialogoRenovacionRef;

            const dialogoDetalle =
                this.dialogoDetalleRef;

            this.dialogoRenovacionRef =
                undefined;

            this.dialogoDetalleRef =
                undefined;

            dialogoRenovacion?.close();

            dialogoDetalle?.close();

            this.liberarContextoRenovacion();

        });
    }
    //---------
    // =====================================================
    // ACCIONES
    // =====================================================

    protected verDetalleRenovacion(
        renovacion: ContratoRenovacion
    ): void {

        if (

            this.loading() ||

            this.ocupado() ||

            this.abriendoRenovacion() ||

            this.abriendoDetalle() ||

            !this.contextoValido() ||

            !this.visible()

        ) {
            return;
        }

        const contratoId =
            this.contratoId();

        const empresaId =
            this.empresaId();

        if (

            !renovacion.id ||

            renovacion.contratoId !== contratoId ||

            renovacion.empresaId !== empresaId

        ) {

            this.errorMessage.set(

                'La renovación no corresponde al contrato seleccionado.'

            );

            return;
        }

        const data: ContratoRenovacionDetalleDialogData = {

            contratoId,

            empresaId,

            renovacionId:
                renovacion.id,

            numeroRenovacion:
                renovacion.numeroRenovacion,

            moneda:
                this.moneda(),
        };

        this.abriendoDetalle.set(true);

        try {

            const dialogRef =
                this.dialog.open<

                    ContratoRenovacionDetalleDialog,

                    ContratoRenovacionDetalleDialogData,

                    void

                >(

                    ContratoRenovacionDetalleDialog,

                    {

                        data,

                        width: '850px',

                        maxWidth: '95vw',

                        maxHeight: '95vh',

                        disableClose: false,

                        autoFocus: false,

                        restoreFocus: true,

                    }

                );

            this.dialogoDetalleRef =
                dialogRef;

            dialogRef.afterClosed()

                .pipe(
                    takeUntilDestroyed(this.destroyRef)
                )

                .subscribe(() => {

                    this.dialogoDetalleRef =
                        undefined;

                    this.abriendoDetalle.set(false);

                });

        } catch (error) {

            this.dialogoDetalleRef =
                undefined;

            this.abriendoDetalle.set(false);

            this.errorMessage.set(

                this.mensajeError(

                    error,

                    'No fue posible abrir el detalle de la renovación.'

                )

            );
        }
    }

    private bloquearContextoRenovacion(): void {

        if (this.tokenBloqueoEmpresa) {
            return;
        }

        this.tokenBloqueoEmpresa =

            this.empresaContexto.bloquearCambioEmpresa(

                'Existe una renovación de contrato en curso. Cierra el formulario antes de cambiar de empresa.'

            );
    }

    private liberarContextoRenovacion(): void {

        const token =
            this.tokenBloqueoEmpresa;

        this.tokenBloqueoEmpresa =
            undefined;

        if (token) {

            this.empresaContexto
                .desbloquearCambioEmpresa(token);
        }
    }

    private finalizarEstadoRenovacion(): void {

        this.dialogoRenovacionRef =
            undefined;

        this.liberarContextoRenovacion();

        this.abriendoRenovacion.set(false);

        if (!this.destruido) {

            this.renovacionEnCurso.emit(
                false
            );
        }
    }

    protected abrirRenovacion(): void {

        if (

            this.destruido ||

            !this.mostrarBotonRenovar() ||

            !this.contextoValido() ||

            !this.visible() ||

            this.loading() ||

            this.errorMessage() !== null ||

            this.ocupado() ||

            this.abriendoRenovacion() ||

            this.abriendoDetalle()

        ) {
            return;
        }


        const contratoId =
            this.contratoId();

        const empresaId =
            this.empresaId();

        const data: ContratoRenovacionDialogData = {

            contratoId,

            empresaId,

        };

        this.abriendoRenovacion.set(
            true
        );

        this.bloquearContextoRenovacion();

        this.renovacionEnCurso.emit(
            true
        );

        try {

            const dialogRef =
                this.dialog.open<

                    ContratoRenovacionDialog,

                    ContratoRenovacionDialogData,

                    ContratoRenovacionDialogResult

                >(

                    ContratoRenovacionDialog,

                    {

                        data,

                        width: '800px',

                        maxWidth: '95vw',

                        maxHeight: '95vh',

                        disableClose: true,

                        closeOnNavigation: false,

                        autoFocus: false,

                        restoreFocus: true,

                    }

                );

            this.dialogoRenovacionRef =
                dialogRef;

            dialogRef.afterClosed()

                .pipe(
                    takeUntilDestroyed(this.destroyRef)
                )

                .subscribe(respuesta => {

                    this.finalizarEstadoRenovacion();

                    if (

                        this.destruido ||

                        !this.esMismoContrato(
                            empresaId,
                            contratoId
                        )

                    ) {
                        return;
                    }

                    if (!respuesta) {

                        this.requiereActualizarContrato.emit(
                            'resultado-incierto'
                        );

                        return;
                    }

                    if (respuesta.tipo === 'cancelada') {

                        return;
                    }

                    if (
                        respuesta.tipo ===
                        'requiere-recarga'
                    ) {

                        this.requiereActualizarContrato.emit(
                            respuesta.motivo
                        );

                        return;
                    }

                    const resultado =
                        respuesta.resultado;

                    if (

                        resultado.contrato.id !== contratoId ||

                        resultado.contrato.empresaId !== empresaId ||

                        resultado.renovacion.contratoId !== contratoId ||

                        resultado.renovacion.empresaId !== empresaId

                    ) {

                        this.requiereActualizarContrato.emit(
                            'resultado-incierto'
                        );

                        return;
                    }

                    this.renovado.emit(
                        resultado
                    );

                    this.recarga.update(
                        valor => valor + 1
                    );

                });

        } catch (error) {

            this.finalizarEstadoRenovacion();

            this.errorMessage.set(

                this.mensajeError(

                    error,

                    'No fue posible abrir el formulario de renovación.'

                )

            );
        }
    }

    protected actualizar(): void {

        if (

            this.loading() ||

            this.abriendoRenovacion() ||

            this.abriendoDetalle() ||

            this.ocupado() ||

            !this.contextoValido() ||

            !this.visible()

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

    protected formatoMontoRenovacion(
        monto: number | null
    ): string {

        if (
            monto === null ||
            monto === undefined
        ) {
            return '—';
        }

        return this.formatoMonto(
            monto,
            this.moneda()
        );
    }

    // =====================================================
    // VALIDACIONES
    // =====================================================

    private esMismoContrato(
        empresaId: string,
        contratoId: string
    ): boolean {

        return (
            !this.destruido &&
            this.empresaId() === empresaId &&
            this.contratoId() === contratoId &&
            this.empresaContexto.empresaId === empresaId
        );
    }

    private esContextoVigente(
        empresaId: string,
        contratoId: string
    ): boolean {
        return (
            this.visible() &&
            this.esMismoContrato(
                empresaId,
                contratoId
            )
        );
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
                typeof error.error?.message === 'string'
            ) {
                return error.error.message;
            }

            if (error.status === 403) {

                return 'No tienes permisos para consultar las renovaciones del contrato.';
            }

            if (error.status === 404) {

                return 'No se encontró el contrato seleccionado.';
            }
        }

        return fallback;
    }
}