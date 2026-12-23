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
import { EmpresaContextoService }
    from '@/app/core/empresa-contexto.service';
import { ContratoActivosService }
    from '../../services/contrato-activos.service';
import { ContratoActivo, ContratoActivoExcluir, ContratoActivoExclusionSolicitud, ContratoActivoRegistroSolicitud }
    from '../../types/contrato-activo.types';
import { formatearFechaContrato }
    from '../../utils/contrato.utils';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import ContratoActivoAsociarDialog from '../contrato-activo-asociar-dialog/contrato-activo-asociar-dialog';
import { ContratoActivoAsociarDialogData, ContratoActivoAsociarDialogResult } from '../../types/contrato-activo-asociar-dialog.types';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import ContratoActivoExcluirDialog from '../contrato-activo-excluir-dialog/contrato-activo-excluir-dialog';
import ContratoActivosHistorialComponent from '../contrato-activos-historial/contrato-activos-historial';


interface EstadoConsultaActivos {

    contratoId: string;

    empresaId: string;

    loading: boolean;

    activos: ContratoActivo[];

    errorMessage: string | null;
}


@Component({
    selector: 'app-contrato-activos',

    templateUrl: './contrato-activos.html',

    imports: [
        MatButtonModule,
        MatIconModule,
        MatProgressSpinnerModule,
        ContratoActivosHistorialComponent,
    ],
})
export default class ContratoActivosComponent {

    private readonly contratoActivosService =
        inject(ContratoActivosService);

    private readonly empresaContexto =
        inject(EmpresaContextoService);

    private readonly dialog =
        inject(MatDialog);

    private readonly destroyRef =
        inject(DestroyRef);

    private dialogoAsociarRef?:

        MatDialogRef<
            ContratoActivoAsociarDialog,
            ContratoActivoAsociarDialogResult
        >;

    private dialogoExcluirRef?:
        MatDialogRef<
            ContratoActivoExcluirDialog,
            ContratoActivoExcluir
        >;

    // =====================================================
    // INPUTS
    // =====================================================

    readonly contratoId =
        input.required<string>();

    readonly empresaId =
        input.required<string>();

    readonly visible =
        input<boolean>(true);

    readonly ocupado =
        input<boolean>(false);

    readonly permiteAsociar =
        input<boolean>(false);

    readonly permiteExcluir =
        input<boolean>(false);
    // =====================================================
    // OUTPUTS
    // =====================================================

    readonly solicitudRegistro =
        output<ContratoActivoRegistroSolicitud>();

    readonly solicitudExclusion =
        output<ContratoActivoExclusionSolicitud>();

    // =====================================================
    // ESTADO
    // =====================================================

    private readonly estadoConsulta =
        signal<EstadoConsultaActivos | null>(null);

    private readonly recarga =
        signal(0);

    protected readonly abriendoAsociacion =
        signal(false);

    protected readonly seleccionPendiente =
        signal<ContratoActivoAsociarDialogResult | null>(
            null
        );

    protected readonly confirmandoRegistro =
        signal(false);

    protected readonly abriendoExclusion =
        signal(false);

    protected readonly historialVisible =
        signal(false);
    // =====================================================
    // PROPIEDADES CALCULADAS
    // =====================================================

    protected readonly puedeConsultarHistorial =
        computed(() =>
            this.visible() &&
            this.contextoValido() &&
            !this.ocupado() &&
            !this.abriendoAsociacion() &&
            !this.abriendoExclusion()
        );

    protected readonly puedeRegistrarAsociacion =
        computed(() => {

            const seleccion =
                this.seleccionPendiente();

            return (
                this.puedeAbrirAsociacion() &&
                seleccion !== null &&
                seleccion.activos.length > 0 &&
                seleccion.activos.length <= 200
            );
        });

    protected readonly puedeAbrirAsociacion =
        computed(() =>
            this.permiteAsociar() &&
            this.visible() &&
            this.contextoValido() &&
            !this.loading() &&
            !this.errorMessage() &&
            !this.ocupado() &&
            !this.abriendoAsociacion() &&
            !this.abriendoExclusion()

        );

    protected readonly contextoValido =
        computed(() =>

            !!this.contratoId() &&

            !!this.empresaId() &&

            this.empresaId() ===
            this.empresaContexto.seleccionada()?.id

        );


    private readonly consultaActual =
        computed(() => {

            const estado =
                this.estadoConsulta();

            if (
                !this.visible() ||
                !this.contextoValido() ||
                !estado ||
                estado.contratoId !== this.contratoId() ||
                estado.empresaId !== this.empresaId()
            ) {
                return null;
            }

            return estado;
        });


    protected readonly activos =
        computed(() =>

            this.consultaActual()?.activos ?? []

        );


    protected readonly loading =
        computed(() =>

            this.visible() &&

            this.contextoValido() &&

            (this.consultaActual()?.loading ?? true)

        );


    protected readonly errorMessage =
        computed(() =>

            this.consultaActual()?.errorMessage ?? null

        );


    protected readonly totalActivos =
        computed(() =>

            this.activos().length

        );


    protected readonly formatoFecha =
        formatearFechaContrato;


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

            const numeroRecarga =
                this.recarga();

            let cancelado = false;

            const subscription = untracked(() => {

                this.estadoConsulta.set(null);

                if (
                    !visible ||
                    !contratoId ||
                    !empresaId ||
                    empresaId !== empresaSeleccionadaId
                ) {
                    return undefined;
                }

                this.estadoConsulta.set({

                    contratoId,

                    empresaId,

                    loading: true,

                    activos: [],

                    errorMessage: null,

                });

                return this.contratoActivosService

                    .getAll(contratoId)

                    .subscribe({

                        next: activos => {

                            if (
                                cancelado ||
                                !this.esContextoVigente(
                                    empresaId,
                                    contratoId,
                                    numeroRecarga
                                )
                            ) {
                                return;
                            }

                            const respuestaValida =

                                Array.isArray(activos) &&

                                activos.every(x =>

                                    x.empresaId === empresaId &&

                                    x.contratoId === contratoId &&

                                    x.asociacionVigente === true &&

                                    x.fechaExclusion === null

                                );

                            if (!respuestaValida) {

                                this.estadoConsulta.set({

                                    contratoId,

                                    empresaId,

                                    loading: false,

                                    activos: [],

                                    errorMessage:
                                        'La información recibida no corresponde a los activos asociados al contrato seleccionado.',

                                });

                                return;
                            }

                            this.estadoConsulta.set({

                                contratoId,

                                empresaId,

                                loading: false,

                                activos,

                                errorMessage: null,

                            });
                        },


                        error: (error: unknown) => {

                            if (
                                cancelado ||
                                !this.esContextoVigente(
                                    empresaId,
                                    contratoId,
                                    numeroRecarga
                                )
                            ) {
                                return;
                            }

                            this.estadoConsulta.set({

                                contratoId,

                                empresaId,

                                loading: false,

                                activos: [],

                                errorMessage:
                                    this.mensajeError(error),

                            });
                        },

                    });

            });


            onCleanup(() => {

                cancelado = true;

                subscription?.unsubscribe();

            });

        });

        effect(() => {

            this.contratoId();

            this.empresaId();

            this.visible();

            this.permiteAsociar();

            this.permiteExcluir();

            this.empresaContexto.seleccionada()?.id;

            untracked(() => {

                this.dialogoAsociarRef?.close();

                this.dialogoExcluirRef?.close();

                this.seleccionPendiente.set(null);

                this.confirmandoRegistro.set(false);

                this.historialVisible.set(false);

            });

        });


        this.destroyRef.onDestroy(() => {
            this.dialogoAsociarRef?.close();
            this.dialogoExcluirRef?.close();
        });

    }


    // =====================================================
    // ACCIONES
    // =====================================================

    protected alternarHistorial(): void {

        if (!this.puedeConsultarHistorial()) {

            return;
        }

        this.historialVisible.update(x => !x);
    }

    protected puedeExcluirActivo(
        activo: ContratoActivo
    ): boolean {

        return (

            this.permiteExcluir() &&

            this.visible() &&

            this.contextoValido() &&

            !this.loading() &&

            !this.errorMessage() &&

            !this.ocupado() &&

            !this.abriendoAsociacion() &&

            !this.abriendoExclusion() &&

            !this.seleccionPendiente() &&

            !this.confirmandoRegistro() &&

            !!activo.id &&

            !!activo.activoId &&

            activo.empresaId === this.empresaId() &&

            activo.contratoId === this.contratoId() &&

            activo.asociacionVigente === true &&

            activo.fechaExclusion === null

        );
    }

    protected actualizar(): void {

        if (
            this.loading() ||
            this.ocupado() ||
            this.abriendoAsociacion() ||
            this.abriendoExclusion() ||
            !this.visible() ||
            !this.contextoValido()
        ) {
            return;
        }

        this.estadoConsulta.set(null);
        this.recarga.update(x => x + 1);
    }

    protected abrirAsociacion(): void {

        if (!this.puedeAbrirAsociacion()) {
            return;
        }

        this.confirmandoRegistro.set(false);

        const contratoId =
            this.contratoId();

        const empresaId =
            this.empresaId();

        const data:
            ContratoActivoAsociarDialogData = {

            contratoId,

            empresaId,

            seleccionInicial:
                this.seleccionPendiente(),

        };

        this.abriendoAsociacion.set(true);

        try {

            const dialogRef = this.dialog.open<

                ContratoActivoAsociarDialog,

                ContratoActivoAsociarDialogData,

                ContratoActivoAsociarDialogResult

            >(

                ContratoActivoAsociarDialog,

                {

                    data,

                    width: '1200px',

                    maxWidth: '95vw',

                    maxHeight: '90vh',

                    disableClose: true,

                    autoFocus: false,

                }

            );

            this.dialogoAsociarRef = dialogRef;

            dialogRef
                .afterClosed()
                .pipe(
                    takeUntilDestroyed(this.destroyRef)
                )
                .subscribe(resultado => {
                    this.dialogoAsociarRef =
                        undefined;
                    this.abriendoAsociacion.set(false);
                    if (
                        !resultado ||
                        !this.visible() ||
                        !this.permiteAsociar() ||
                        !this.contextoValido() ||
                        this.contratoId() !== contratoId ||
                        this.empresaId() !== empresaId
                    ) {
                        return;
                    }

                    this.seleccionPendiente.set(
                        resultado
                    );

                });

        } catch (error) {

            this.dialogoAsociarRef =
                undefined;

            this.abriendoAsociacion.set(false);

            console.error(
                'No fue posible abrir el diálogo de asociación.',
                error
            );

        }
    }

    protected abrirExclusion(
        activo: ContratoActivo
    ): void {

        if (!this.puedeExcluirActivo(activo)) {

            return;
        }

        const contratoId =
            this.contratoId();
        const empresaId =
            this.empresaId();
        const asociacionId =
            activo.id;
        const activoId =
            activo.activoId;
        this.abriendoExclusion.set(true);
        try {
            const dialogRef = this.dialog.open<
                ContratoActivoExcluirDialog,
                ContratoActivo,
                ContratoActivoExcluir
            >(
                ContratoActivoExcluirDialog,
                {
                    data: activo,
                    width: '560px',
                    maxWidth: '95vw',
                    maxHeight: '90vh',
                    disableClose: true,
                    autoFocus: false,
                }

            );

            this.dialogoExcluirRef =
                dialogRef;

            dialogRef.afterClosed()

                .pipe(
                    takeUntilDestroyed(this.destroyRef)
                )

                .subscribe(resultado => {

                    this.dialogoExcluirRef =
                        undefined;

                    this.abriendoExclusion.set(false);

                    if (

                        !resultado ||

                        this.contratoId() !== contratoId ||

                        this.empresaId() !== empresaId

                    ) {

                        return;
                    }

                    const asociacionActual =
                        this.activos().find(x =>

                            x.id === asociacionId &&

                            x.activoId === activoId

                        );

                    if (

                        !asociacionActual ||

                        !this.puedeExcluirActivo(asociacionActual)

                    ) {

                        return;
                    }

                    const motivo =
                        resultado.motivo?.trim();

                    if (!motivo || motivo.length > 500) {

                        return;
                    }

                    const solicitud:
                        ContratoActivoExclusionSolicitud = {

                        contratoId,

                        empresaId,

                        asociacionId,

                        activoId,

                        dto: {
                            motivo,
                        },

                    };

                    this.solicitudExclusion.emit(
                        solicitud
                    );

                });

        } catch (error) {

            this.dialogoExcluirRef =
                undefined;

            this.abriendoExclusion.set(false);

            console.error(

                'No fue posible abrir el diálogo de exclusión.',

                error

            );
        }
    }

    protected prepararRegistro(): void {

        if (!this.puedeRegistrarAsociacion()) {
            return;
        }

        this.confirmandoRegistro.set(true);
    }


    protected cancelarConfirmacionRegistro(): void {

        this.confirmandoRegistro.set(false);
    }


    protected registrarSeleccion(): void {

        if (
            !this.confirmandoRegistro() ||
            !this.puedeRegistrarAsociacion()
        ) {
            return;
        }

        const seleccion =
            this.seleccionPendiente();

        if (!seleccion) {
            return;
        }

        const solicitud:
            ContratoActivoRegistroSolicitud = {

            contratoId:
                this.contratoId(),

            empresaId:
                this.empresaId(),

            dto: {

                activoIds:
                    seleccion.activos.map(
                        x => x.id
                    ),

                observaciones:
                    seleccion.observaciones?.trim()
                    || null,

            },

        };

        this.confirmandoRegistro.set(false);

        this.solicitudRegistro.emit(
            solicitud
        );
    }

    protected limpiarSeleccionPendiente(): void {

        if (

            this.abriendoAsociacion() ||

            this.ocupado()

        ) {
            return;
        }

        this.confirmandoRegistro.set(false);

        this.seleccionPendiente.set(null);
    }

    // =====================================================
    // MÉTODOS PRIVADOS
    // =====================================================

    private esContextoVigente(
        empresaId: string,
        contratoId: string,
        numeroRecarga: number
    ): boolean {

        return this.visible() &&

            this.contratoId() === contratoId &&

            this.empresaId() === empresaId &&

            this.empresaContexto.seleccionada()?.id === empresaId &&

            this.recarga() === numeroRecarga;
    }


    private mensajeError(
        error: unknown
    ): string {

        if (error instanceof HttpErrorResponse) {

            if (
                typeof error.error?.message === 'string' &&
                error.error.message.trim()
            ) {
                return error.error.message;
            }
        }

        return 'No fue posible consultar los activos asociados al contrato.';
    }

}