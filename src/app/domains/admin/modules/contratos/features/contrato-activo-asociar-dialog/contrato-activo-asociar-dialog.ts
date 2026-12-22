import { HttpErrorResponse } from '@angular/common/http';

import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    signal,
} from '@angular/core';

import {
    FormControl,
    FormGroup,
    ReactiveFormsModule,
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
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import {
    MatPaginatorIntl,
    MatPaginatorModule,
    PageEvent,
} from '@angular/material/paginator';

import {
    takeUntilDestroyed,
} from '@angular/core/rxjs-interop';

import {
    forkJoin,
    Subscription,
} from 'rxjs';

import { EmpresaContextoService }
    from '@/app/core/empresa-contexto.service';

import { AuthService }
    from '@/app/domains/auth/services/auth.services';

import { AUTH_ROLES }
    from '@/app/domains/auth/constants/auth.roles';

import { CategoriasActivoService }
    from '../../../categorias-activo/services/categorias-activo.service';

import { CategoriaActivoList }
    from '../../../categorias-activo/types/categoria-activo.types';

import { SucursalesService }
    from '../../../sucursales/services/sucursales.service';

import { SucursalList }
    from '../../../sucursales/types/sucursal.types';

import { UbicacionesService }
    from '../../../ubicaciones/services/ubicaciones.service';

import { UbicacionList }
    from '../../../ubicaciones/types/ubicacion.types';

import { ActivosService }
    from '../../../activos/services/activos.service';

import { EstadoActivo }
    from '../../../activos/types/activo.types';

import { ContratoActivosService }
    from '../../services/contrato-activos.service';

import {
    ContratoActivoDisponible,
    ContratoActivoFiltros,
} from '../../types/contrato-activo.types';

import {
    ContratoActivoAsociarDialogData,
    ContratoActivoAsociarDialogResult,
} from '../../types/contrato-activo-asociar-dialog.types';

import { crearContratosPaginatorIntl }
    from '../../providers/contratos-paginator-intl';


@Component({
    selector: 'app-contrato-activo-asociar-dialog',

    templateUrl: './contrato-activo-asociar-dialog.html',

    imports: [
        ReactiveFormsModule,
        MatDialogModule,
        MatButtonModule,
        MatIconModule,
        MatFormFieldModule,
        MatInputModule,
        MatSelectModule,
        MatCheckboxModule,
        MatProgressSpinnerModule,
        MatPaginatorModule,
    ],

    providers: [
        {
            provide: MatPaginatorIntl,
            useFactory: crearContratosPaginatorIntl,
        },
    ],
})
export default class ContratoActivoAsociarDialog {

    protected readonly data =
        inject<ContratoActivoAsociarDialogData>(
            MAT_DIALOG_DATA
        );

    private readonly dialogRef =
        inject(
            MatDialogRef<
                ContratoActivoAsociarDialog,
                ContratoActivoAsociarDialogResult
            >
        );

    private readonly destroyRef =
        inject(DestroyRef);

    private readonly empresaContexto =
        inject(EmpresaContextoService);

    private readonly auth =
        inject(AuthService);

    private readonly contratoActivosService =
        inject(ContratoActivosService);

    private readonly categoriasService =
        inject(CategoriasActivoService);

    private readonly sucursalesService =
        inject(SucursalesService);

    private readonly ubicacionesService =
        inject(UbicacionesService);

    private readonly activosService =
        inject(ActivosService);

    private consultaSub?: Subscription;

    private secuenciaConsulta = 0;


    // =====================================================
    // CONSTANTES
    // =====================================================

    protected readonly maxActivos = 200;

    protected readonly maxObservaciones = 1000;

    protected readonly opcionesPagina = [
        10, 25, 50, 100,
    ];


    // =====================================================
    // CATÁLOGOS
    // =====================================================

    protected readonly categorias =
        signal<CategoriaActivoList[]>([]);

    protected readonly sucursales =
        signal<SucursalList[]>([]);

    protected readonly ubicaciones =
        signal<UbicacionList[]>([]);

    protected readonly estados =
        signal<EstadoActivo[]>([]);


    // =====================================================
    // ESTADO
    // =====================================================

    protected readonly cargandoCatalogos =
        signal(true);

    protected readonly loading =
        signal(false);

    protected readonly errorCatalogos =
        signal<string | null>(null);

    protected readonly errorMessage =
        signal<string | null>(null);

    protected readonly validationMessage =
        signal<string | null>(null);

    protected readonly disponibles =
        signal<ContratoActivoDisponible[]>([]);

    protected readonly seleccionados =
        signal<ContratoActivoDisponible[]>([]);

    protected readonly totalRegistros =
        signal(0);

    protected readonly pagina =
        signal(1);

    protected readonly registrosPorPagina =
        signal(25);

    private filtrosAplicados: ContratoActivoFiltros = {};


    // =====================================================
    // FORMULARIOS
    // =====================================================

    protected readonly formFiltros =
        new FormGroup({

            buscar: new FormControl('', {
                nonNullable: true,
            }),

            categoriaActivoId: new FormControl('', {
                nonNullable: true,
            }),

            sucursalId: new FormControl('', {
                nonNullable: true,
            }),

            ubicacionId: new FormControl('', {
                nonNullable: true,
            }),

            estadoActivoId: new FormControl(0, {
                nonNullable: true,
            }),

        });


    protected readonly observaciones =
        new FormControl('', {

            nonNullable: true,

            validators: [
                Validators.maxLength(1000),
            ],

        });


    // =====================================================
    // PROPIEDADES CALCULADAS
    // =====================================================

    protected readonly contextoValido =
        computed(() =>

            !!this.data.contratoId &&

            !!this.data.empresaId &&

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


    protected readonly totalSeleccionados =
        computed(() =>

            this.seleccionados().length

        );


    private readonly idsSeleccionados =
        computed(() =>

            new Set(
                this.seleccionados().map(x => x.id)
            )

        );


    protected readonly puedeConfirmar =
        computed(() =>

            this.contextoValido() &&

            this.tienePermisos() &&

            !this.loading() &&

            !this.cargandoCatalogos() &&

            !this.errorCatalogos() &&

            !this.errorMessage() &&

            this.totalSeleccionados() > 0 &&

            this.totalSeleccionados() <=
                this.maxActivos

        );


    // =====================================================
    // CONSTRUCTOR
    // =====================================================

    constructor() {

        if (
            !this.contextoValido() ||
            !this.tienePermisos()
        ) {

            this.dialogRef.close();

            return;
        }

        const tokenBloqueo =
            this.empresaContexto.bloquearCambioEmpresa(

                'Existe una selección de activos en curso.'

            );

        this.destroyRef.onDestroy(() => {

            this.consultaSub?.unsubscribe();

            this.empresaContexto.desbloquearCambioEmpresa(
                tokenBloqueo
            );

        });

        effect(() => {

            if (
                !this.contextoValido() ||
                !this.tienePermisos()
            ) {

                this.dialogRef.close();

            }
        });

        const inicial =
            this.data.seleccionInicial;

        if (inicial) {

            const unicos = Array.from(

                new Map(

                    inicial.activos.map(x => [x.id, x])

                ).values()

            );

            this.seleccionados.set(

                unicos.slice(0, this.maxActivos)

            );

            this.observaciones.setValue(

                inicial.observaciones ?? ''

            );
        }

        this.formFiltros.controls.sucursalId

            .valueChanges

            .pipe(
                takeUntilDestroyed(this.destroyRef)
            )

            .subscribe(() => {

                this.formFiltros.controls.ubicacionId
                    .setValue('');

            });

        this.cargarCatalogos();
    }


    // =====================================================
    // CATÁLOGOS
    // =====================================================

    protected cargarCatalogos(): void {

        if (
            !this.contextoValido() ||
            !this.tienePermisos()
        ) {
            return;
        }

        this.cargandoCatalogos.set(true);

        this.errorCatalogos.set(null);

        forkJoin({

            categorias:
                this.categoriasService.getAll(),

            sucursales:
                this.sucursalesService.getAll(),

            ubicaciones:
                this.ubicacionesService.getAll(),

            estados:
                this.activosService.getEstados(),

        })

            .pipe(
                takeUntilDestroyed(this.destroyRef)
            )

            .subscribe({

                next: resultado => {

                    if (
                        !this.contextoValido() ||
                        !this.tienePermisos()
                    ) {
                        return;
                    }

                    const empresaId =
                        this.data.empresaId;

                    const respuestaValida =

                        resultado.categorias.every(
                            x => x.empresaId === empresaId
                        ) &&

                        resultado.sucursales.every(
                            x => x.empresaId === empresaId
                        ) &&

                        resultado.ubicaciones.every(
                            x => x.empresaId === empresaId
                        );

                    if (!respuestaValida) {

                        this.errorCatalogos.set(
                            'Los catálogos no corresponden a la empresa seleccionada.'
                        );

                        this.cargandoCatalogos.set(false);

                        return;
                    }

                    this.categorias.set(
                        resultado.categorias
                    );

                    this.sucursales.set(
                        resultado.sucursales
                    );

                    this.ubicaciones.set(
                        resultado.ubicaciones
                    );

                    this.estados.set(
                        resultado.estados
                    );

                    this.cargandoCatalogos.set(false);

                    this.buscar();
                },

                error: (error: unknown) => {

                    this.errorCatalogos.set(

                        this.mensajeError(
                            error,
                            'No fue posible cargar los catálogos de activos.'
                        )

                    );

                    this.cargandoCatalogos.set(false);
                },

            });
    }


    protected ubicacionesFiltradas(): UbicacionList[] {

        const sucursalId =
            this.formFiltros.controls.sucursalId.value;

        if (!sucursalId) {

            return this.ubicaciones();

        }

        return this.ubicaciones().filter(

            x => x.sucursalId === sucursalId

        );
    }


    // =====================================================
    // BÚSQUEDA Y PAGINACIÓN
    // =====================================================

    protected buscar(): void {

        const valores =
            this.formFiltros.getRawValue();

        this.filtrosAplicados = {

            buscar:
                valores.buscar.trim() || null,

            categoriaActivoId:
                valores.categoriaActivoId || null,

            sucursalId:
                valores.sucursalId || null,

            ubicacionId:
                valores.ubicacionId || null,

            estadoActivoId:
                valores.estadoActivoId || null,

        };

        this.cargarPagina(1);
    }


    protected limpiarFiltros(): void {

        this.formFiltros.reset();

        this.buscar();
    }


    protected cambiarPagina(
        evento: PageEvent
    ): void {

        this.registrosPorPagina.set(
            evento.pageSize
        );

        this.cargarPagina(
            evento.pageIndex + 1
        );
    }


    protected reintentar(): void {

        this.cargarPagina(
            this.pagina()
        );
    }


    private cargarPagina(
        pagina: number
    ): void {

        if (
            !this.contextoValido() ||
            !this.tienePermisos() ||
            this.cargandoCatalogos() ||
            this.errorCatalogos()
        ) {
            return;
        }

        const secuencia =
            ++this.secuenciaConsulta;

        this.consultaSub?.unsubscribe();

        this.pagina.set(pagina);

        this.disponibles.set([]);

        this.loading.set(true);

        this.errorMessage.set(null);

        const filtros: ContratoActivoFiltros = {

            ...this.filtrosAplicados,

            pagina,

            registrosPorPagina:
                this.registrosPorPagina(),

        };

        this.consultaSub =

            this.contratoActivosService

                .getDisponibles(
                    this.data.contratoId,
                    filtros
                )

                .pipe(
                    takeUntilDestroyed(this.destroyRef)
                )

                .subscribe({

                    next: resultado => {

                        if (
                            secuencia !== this.secuenciaConsulta ||
                            !this.contextoValido() ||
                            !this.tienePermisos()
                        ) {
                            return;
                        }

                        this.totalRegistros.set(
                            resultado.totalRegistros
                        );

                        this.registrosPorPagina.set(
                            resultado.registrosPorPagina
                        );

                        const ultimaPagina =
                            Math.max(
                                resultado.totalPaginas,
                                1
                            );

                        if (resultado.pagina > ultimaPagina) {

                            this.cargarPagina(
                                ultimaPagina
                            );

                            return;
                        }

                        this.pagina.set(
                            resultado.pagina
                        );

                        this.disponibles.set(
                            resultado.items
                        );

                        this.loading.set(false);
                    },

                    error: (error: unknown) => {

                        if (
                            secuencia !== this.secuenciaConsulta ||
                            !this.contextoValido() ||
                            !this.tienePermisos()
                        ) {
                            return;
                        }

                        this.errorMessage.set(

                            this.mensajeError(
                                error,
                                'No fue posible consultar los activos disponibles.'
                            )

                        );

                        this.loading.set(false);
                    },

                });
    }


    // =====================================================
    // SELECCIÓN
    // =====================================================

    protected estaSeleccionado(
        activoId: string
    ): boolean {

        return this.idsSeleccionados()
            .has(activoId);
    }


    protected cambiarSeleccion(
        activo: ContratoActivoDisponible,
        seleccionado: boolean
    ): void {

        if (
            !this.contextoValido() ||
            !this.tienePermisos()
        ) {
            return;
        }

        this.validationMessage.set(null);

        if (!seleccionado) {

            this.quitarSeleccion(activo.id);

            return;
        }

        if (
            this.estaSeleccionado(activo.id) ||
            !this.disponibles().some(
                x => x.id === activo.id
            )
        ) {
            return;
        }

        if (
            this.totalSeleccionados() >=
                this.maxActivos
        ) {

            this.validationMessage.set(

                `Solo puedes seleccionar hasta ${this.maxActivos} activos por operación.`

            );

            return;
        }

        this.seleccionados.update(

            actuales => [
                ...actuales,
                activo,
            ]

        );
    }


    protected quitarSeleccion(
        activoId: string
    ): void {

        this.seleccionados.update(

            actuales => actuales.filter(

                x => x.id !== activoId

            )

        );

        this.validationMessage.set(null);
    }


    protected limpiarSeleccion(): void {

        this.seleccionados.set([]);

        this.validationMessage.set(null);
    }


    // =====================================================
    // CONFIRMACIÓN DEL DIÁLOGO
    // =====================================================

    protected confirmar(): void {

        if (
            !this.puedeConfirmar() ||
            this.observaciones.invalid
        ) {
            return;
        }

        const resultado:
            ContratoActivoAsociarDialogResult = {

                activos: [
                    ...this.seleccionados(),
                ],

                observaciones:

                    this.observaciones.value.trim()

                    || null,

            };

        this.dialogRef.close(resultado);
    }


    protected cancelar(): void {

        this.dialogRef.close();
    }


    private mensajeError(
        error: unknown,
        mensajePredeterminado: string
    ): string {

        if (

            error instanceof HttpErrorResponse &&

            typeof error.error?.message === 'string' &&

            error.error.message.trim()

        ) {

            return error.error.message;

        }

        return mensajePredeterminado;
    }

}