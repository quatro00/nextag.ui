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
    ],
})
export default class ContratoActivosComponent {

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

    readonly visible =
        input<boolean>(true);

    readonly ocupado =
        input<boolean>(false);


    // =====================================================
    // ESTADO
    // =====================================================

    private readonly estadoConsulta =
        signal<EstadoConsultaActivos | null>(null);

    private readonly recarga =
        signal(0);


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

    }


    // =====================================================
    // ACCIONES
    // =====================================================

    protected actualizar(): void {

        if (
            this.loading() ||
            this.ocupado() ||
            !this.visible() ||
            !this.contextoValido()
        ) {
            return;
        }

        this.estadoConsulta.set(null);

        this.recarga.update(x => x + 1);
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