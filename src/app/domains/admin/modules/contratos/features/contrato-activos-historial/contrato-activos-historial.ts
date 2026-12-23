import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    effect,
    inject,
    input,
    signal,
    untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { EmpresaContextoService }
    from '@/app/core/empresa-contexto.service';
import { ContratoActivosService }
    from '../../services/contrato-activos.service';
import { ContratoActivo }
    from '../../types/contrato-activo.types';
import { formatearFechaContrato }
    from '../../utils/contrato.utils';


type FiltroHistorial =
    | 'todas'
    | 'vigentes'
    | 'excluidas';


interface EstadoConsultaHistorial {
    contratoId: string;
    empresaId: string;
    numeroRecarga: number;
    loading: boolean;
    items: ContratoActivo[];
    errorMessage: string | null;
}


@Component({
    selector: 'app-contrato-activos-historial',
    templateUrl: './contrato-activos-historial.html',
    imports: [
        MatButtonModule,
        MatButtonToggleModule,
        MatIconModule,
        MatProgressSpinnerModule,
    ],
})
export default class ContratoActivosHistorialComponent {

    private readonly contratoActivosService =
        inject(ContratoActivosService);

    private readonly empresaContexto =
        inject(EmpresaContextoService);


    // =====================================================
    // INPUTS
    // =====================================================

    readonly contratoId =
        input.required<string>();

    readonly empresaId =
        input.required<string>();

    readonly ocupado =
        input<boolean>(false);


    // =====================================================
    // ESTADO
    // =====================================================

    private readonly estadoConsulta =
        signal<EstadoConsultaHistorial | null>(null);

    private readonly recarga =
        signal(0);

    protected readonly filtro =
        signal<FiltroHistorial>('todas');


    // =====================================================
    // PROPIEDADES CALCULADAS
    // =====================================================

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

                !this.contextoValido() ||

                this.ocupado() ||

                !estado ||

                estado.contratoId !== this.contratoId() ||

                estado.empresaId !== this.empresaId() ||

                estado.numeroRecarga !== this.recarga()

            ) {

                return null;
            }

            return estado;
        });


    protected readonly historial =
        computed(() =>

            this.consultaActual()?.items ?? []

        );


    protected readonly loading =
        computed(() =>

            this.contextoValido() &&

            !this.ocupado() &&

            (this.consultaActual()?.loading ?? true)

        );


    protected readonly errorMessage =
        computed(() =>

            this.consultaActual()?.errorMessage ?? null

        );


    protected readonly vigentes =
        computed(() =>

            this.historial().filter(x =>

                x.asociacionVigente === true

            )

        );


    protected readonly excluidas =
        computed(() =>

            this.historial().filter(x =>

                x.asociacionVigente === false

            )

        );


    protected readonly historialFiltrado =
        computed(() => {

            switch (this.filtro()) {

                case 'vigentes':

                    return this.vigentes();

                case 'excluidas':

                    return this.excluidas();

                default:

                    return this.historial();

            }
        });


    protected readonly totalHistorial =
        computed(() =>

            this.historial().length

        );


    protected readonly totalVigentes =
        computed(() =>

            this.vigentes().length

        );


    protected readonly totalExcluidas =
        computed(() =>

            this.excluidas().length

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

            const numeroRecarga =
                this.recarga();

            const ocupado =
                this.ocupado();

            let cancelado = false;

            const subscription = untracked(() => {

                this.estadoConsulta.set(null);

                if (

                    ocupado ||

                    !contratoId ||

                    !empresaId ||

                    empresaId !== empresaSeleccionadaId

                ) {

                    return undefined;
                }

                this.estadoConsulta.set({

                    contratoId,

                    empresaId,

                    numeroRecarga,

                    loading: true,

                    items: [],

                    errorMessage: null,

                });

                return this.contratoActivosService

                    .getHistorial(contratoId)

                    .subscribe({

                        next: items => {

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
                                this.validarRespuesta(

                                    items,

                                    empresaId,

                                    contratoId

                                );

                            this.estadoConsulta.set({

                                contratoId,

                                empresaId,

                                numeroRecarga,

                                loading: false,

                                items:
                                    respuestaValida
                                        ? items
                                        : [],

                                errorMessage:
                                    respuestaValida
                                        ? null
                                        : 'La información recibida no corresponde al historial del contrato seleccionado.',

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

                                numeroRecarga,

                                loading: false,

                                items: [],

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

    }


    // =====================================================
    // ACCIONES
    // =====================================================

    protected actualizar(): void {

        if (

            this.loading() ||

            this.ocupado() ||

            !this.contextoValido()

        ) {

            return;
        }

        this.estadoConsulta.set(null);

        this.recarga.update(x => x + 1);
    }


    protected cambiarFiltro(
        valor: unknown
    ): void {

        if (

            valor !== 'todas' &&

            valor !== 'vigentes' &&

            valor !== 'excluidas'

        ) {

            return;
        }

        this.filtro.set(valor);
    }


    // =====================================================
    // MÉTODOS PRIVADOS
    // =====================================================

    private validarRespuesta(

        items: ContratoActivo[],

        empresaId: string,

        contratoId: string

    ): boolean {

        if (!Array.isArray(items)) {

            return false;
        }

        const ids =
            new Set<string>();

        for (const item of items) {

            if (

                !item ||

                !item.id ||

                !item.activoId ||

                !item.fechaInclusion ||

                item.empresaId !== empresaId ||

                item.contratoId !== contratoId ||

                ids.has(item.id)

            ) {

                return false;
            }

            const asociacionValida =

                (

                    item.asociacionVigente === true &&

                    item.fechaExclusion === null

                ) ||

                (

                    item.asociacionVigente === false &&

                    typeof item.fechaExclusion === 'string' &&

                    !!item.fechaExclusion.trim()

                );

            if (!asociacionValida) {

                return false;
            }

            ids.add(item.id);

        }

        return true;
    }


    private esContextoVigente(

        empresaId: string,

        contratoId: string,

        numeroRecarga: number

    ): boolean {

        return (

            !this.ocupado() &&

            this.empresaId() === empresaId &&

            this.contratoId() === contratoId &&

            this.empresaContexto.seleccionada()?.id === empresaId &&

            this.recarga() === numeroRecarga

        );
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

        return 'No fue posible consultar el historial de asociaciones.';
    }

}