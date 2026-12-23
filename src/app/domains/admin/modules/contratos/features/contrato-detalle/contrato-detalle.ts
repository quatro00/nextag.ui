import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    HostListener,
    inject,
    signal,
    untracked,
} from '@angular/core';
import {
    ActivatedRoute,
    Router,
} from '@angular/router';
import {
    takeUntilDestroyed,
    toSignal,
} from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatTabsModule } from '@angular/material/tabs';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import {
    firstValueFrom,
    map,
    Observable,
    Subscription,
} from 'rxjs';
import { EmpresaContextoService } from '@/app/core/empresa-contexto.service';
import { AUTH_ROLES } from '@/app/domains/auth/constants/auth.roles';
import { AuthService } from '@/app/domains/auth/services/auth.services';
import { ContratosService } from '../../services/contratos.service';
import {
    ContratoDetalle,
} from '../../types/contrato.types';
import {
    ContratoOperacion,
    ContratoOperacionDialogData,
    ContratoOperacionDialogResult,
} from '../../types/contrato-operacion.types';
import {
    ESTADOS_CONTRATO,
} from '../../constants/estados-contrato.constants';
import {
    obtenerNombrePeriodicidad,
} from '../../constants/periodicidades-pago.constants';
import {
    obtenerAccionesPermitidasContratoDetalle,
    obtenerEstadoEfectivoContrato,
    obtenerNombreEstadoContrato,
    obtenerClaseEstadoContrato,
    obtenerTextoVigenciaContrato,
    obtenerClaseVigenciaContrato,
    contratoTieneCoberturaVigente,
    formatearFechaContrato,
    formatearMontoContrato,
    obtenerTextoBooleanoContrato,
} from '../../utils/contrato.utils';
import ContratoOperacionDialog
    from '../contrato-operacion-dialog/contrato-operacion-dialog';
import ContratoRenovacionesComponent
    from '../contrato-renovaciones/contrato-renovaciones';
import { ContratoSalidaProtegida } from '../../types/contrato-salida.types';
import { ContratoRenovacionResultado } from '../../types/contrato-renovacion.types';
import ContratoActivosComponent from '../contrato-activos/contrato-activos';
import { ContratoActivosService } from '../../services/contrato-activos.service';
import { ContratoActivoExclusionSolicitud, ContratoActivoRegistroSolicitud } from '../../types/contrato-activo.types';

@Component({
    selector: 'app-contrato-detalle',

    templateUrl: './contrato-detalle.html',

    imports: [
        MatButtonModule,
        MatIconModule,
        MatProgressSpinnerModule,
        MatTooltipModule,
        MatTabsModule,
        ContratoRenovacionesComponent,
        ContratoActivosComponent,
    ],
})
export default class ContratoDetalleComponent
    implements ContratoSalidaProtegida {

    @HostListener('window:beforeunload', ['$event'])
    protected antesDeCerrarVentana(
        evento: BeforeUnloadEvent
    ): void {

        if (!this.puedeSalir()) {

            evento.preventDefault();

            evento.returnValue = '';
        }
    }
    // Agregar aquí las siguientes secciones.
    private readonly route =
        inject(ActivatedRoute);

    private readonly router =
        inject(Router);

    private readonly auth =
        inject(AuthService);

    private readonly dialog =
        inject(MatDialog);

    private readonly destroyRef =
        inject(DestroyRef);

    private readonly contratosService =
        inject(ContratosService);

    private readonly contratoActivosService =
        inject(ContratoActivosService);

    protected readonly empresaContexto =
        inject(EmpresaContextoService);

    protected readonly id = toSignal(

        this.route.paramMap.pipe(
            map(params => params.get('id'))
        ),

        {
            initialValue:
                this.route.snapshot.paramMap.get('id'),
        }
    );

    protected readonly contrato =
        signal<ContratoDetalle | null>(null);

    protected readonly loading =
        signal(false);

    protected readonly confirmando =
        signal(false);

    protected readonly operacionActual =
        signal<ContratoOperacion | null>(null);

    protected readonly errorMessage =
        signal<string | null>(null);

    protected readonly successMessage =
        signal<string | null>(null);

    protected readonly warningMessage =
        signal<string | null>(null);

    protected readonly pestanaSeleccionada =
        signal(0);

    protected readonly indicePestanaActivos = 2;

    protected readonly indicePestanaRenovaciones = 3;

    protected readonly renovacionEnCurso =
        signal(false);

    protected readonly asociacionEnCurso =
        signal(false);

    private readonly empresaDetalle =
        signal<string | null>(null);

    private cargaSub?: Subscription;

    private secuenciaCarga = 0;

    private destruido = false;

    private dialogoOperacionRef?:
        MatDialogRef<
            ContratoOperacionDialog,
            ContratoOperacionDialogResult
        >;

    protected readonly estados =
        ESTADOS_CONTRATO;

    protected readonly nombreEstado =
        obtenerNombreEstadoContrato;

    protected readonly claseEstado =
        obtenerClaseEstadoContrato;

    protected readonly textoVigencia =
        obtenerTextoVigenciaContrato;

    protected readonly claseVigencia =
        obtenerClaseVigenciaContrato;

    protected readonly formatoFecha =
        formatearFechaContrato;

    protected readonly formatoMonto =
        formatearMontoContrato;

    protected readonly textoBooleano =
        obtenerTextoBooleanoContrato;

    protected readonly nombrePeriodicidad =
        obtenerNombrePeriodicidad;

    protected readonly coberturaVigente =
        contratoTieneCoberturaVigente;

    protected readonly puedeGestionar = computed(() =>
        this.auth.hasAnyRole([
            AUTH_ROLES.ADMINISTRADOR,
            AUTH_ROLES.ADMIN_EMPRESA,
        ])
    );

    protected readonly acciones = computed(() => {

        const contrato =
            this.contrato();

        if (!contrato) {
            return null;
        }

        return obtenerAccionesPermitidasContratoDetalle(

            contrato,

            this.puedeGestionar()

        );
    });

    protected readonly ocupado = computed(() =>

        this.loading() ||

        this.confirmando() ||

        this.renovacionEnCurso() ||

        this.asociacionEnCurso() ||

        this.operacionActual() !== null

    );

    protected readonly estadoCalculado = computed(() => {

        const contrato =
            this.contrato();

        if (
            !contrato ||
            !contrato.activo
        ) {
            return false;
        }

        return obtenerEstadoEfectivoContrato(contrato) !==
            contrato.estadoContratoId;
    });

    protected readonly motivoNoActivacion = computed(() => {

        const contrato =
            this.contrato();

        if (
            !contrato ||
            !contrato.activo ||
            !this.puedeGestionar() ||
            contrato.estadoContratoId !==
            ESTADOS_CONTRATO.BORRADOR
        ) {
            return null;
        }

        if (contrato.pendienteInicio) {

            return 'El contrato todavía no ha iniciado su vigencia.';
        }

        if (
            contrato.diasRestantes !== null &&
            contrato.diasRestantes < 0
        ) {

            return 'La fecha de fin del contrato ya transcurrió.';
        }

        return null;
    });

    protected readonly motivoNoEliminacion = computed(() => {

        const contrato =
            this.contrato();

        if (
            !contrato ||
            !contrato.activo ||
            !this.puedeGestionar() ||
            contrato.estadoContratoId !==
            ESTADOS_CONTRATO.BORRADOR
        ) {
            return null;
        }

        if (contrato.totalActivosAsociados > 0) {

            return 'No se puede eliminar mientras tenga activos asociados.';
        }

        if (contrato.totalRenovaciones > 0) {

            return 'No se puede eliminar porque tiene historial de renovaciones.';
        }

        return null;
    });

    constructor() {

        effect(onCleanup => {

            const empresaId =
                this.empresaContexto.seleccionada()?.id ??
                null;

            const contratoId =
                this.id();

            untracked(() => {

                this.cerrarDialogoOperacion();
                this.renovacionEnCurso.set(false);
                this.warningMessage.set(null);
                this.pestanaSeleccionada.set(0);
                this.cargarContrato(
                    empresaId,
                    contratoId,
                    false
                );
            });

            onCleanup(() => {
                this.secuenciaCarga++;
                this.cargaSub?.unsubscribe();
            });
        });

        this.destroyRef.onDestroy(() => {
            this.destruido = true;
            this.secuenciaCarga++;
            this.cargaSub?.unsubscribe();
            this.cerrarDialogoOperacion();
        });
    }

    private cerrarDialogoOperacion(): void {

        const dialogRef =
            this.dialogoOperacionRef;
        this.dialogoOperacionRef =
            undefined;

        if (dialogRef) {
            dialogRef.close({
                confirmado: false,
                motivo: null,
            });
        }
        this.confirmando.set(false);
    }

    private cargarContrato(
        empresaId: string | null,
        contratoId: string | null,
        conservarMensaje: boolean
    ): void {

        this.cargaSub?.unsubscribe();

        const secuencia =
            ++this.secuenciaCarga;

        this.contrato.set(null);

        this.empresaDetalle.set(null);

        this.errorMessage.set(null);

        if (!conservarMensaje) {

            this.successMessage.set(null);
        }

        this.loading.set(
            !!empresaId && !!contratoId
        );

        if (
            !empresaId ||
            !contratoId
        ) {
            return;
        }

        this.cargaSub = this.contratosService

            .getById(contratoId)

            .subscribe({

                next: contrato => {

                    if (!this.contextoVigente(

                        empresaId,

                        contratoId,

                        secuencia

                    )) {
                        return;
                    }

                    if (

                        contrato.empresaId !== empresaId ||

                        contrato.id !== contratoId

                    ) {

                        this.errorMessage.set(

                            'La información recibida no corresponde al contrato o empresa seleccionados.'

                        );

                        this.loading.set(false);

                        return;
                    }

                    this.contrato.set(contrato);

                    this.empresaDetalle.set(empresaId);

                    this.loading.set(false);

                    if (

                        !conservarMensaje &&

                        this.consumirMensajeCreacion(
                            empresaId,
                            contratoId
                        )

                    ) {

                        this.successMessage.set(

                            'Contrato registrado correctamente.'

                        );
                    }
                },

                error: (error: unknown) => {

                    if (!this.contextoVigente(

                        empresaId,

                        contratoId,

                        secuencia

                    )) {
                        return;
                    }

                    this.errorMessage.set(

                        this.mensajeError(

                            error,

                            'No fue posible cargar la información del contrato.'

                        )

                    );

                    this.loading.set(false);
                },

            });
    }

    private contextoVigente(
        empresaId: string,
        contratoId: string,
        secuencia: number
    ): boolean {

        return !this.destruido &&

            this.empresaContexto.empresaId === empresaId &&

            this.id() === contratoId &&

            this.secuenciaCarga === secuencia;
    }

    private consumirMensajeCreacion(
        empresaId: string,
        contratoId: string
    ): boolean {

        const state =
            window.history.state;

        if (

            !state?.contratoCreado ||

            state.empresaId !== empresaId ||

            state.contratoId !== contratoId

        ) {
            return false;
        }

        const nuevoState = {
            ...state,
        };

        delete nuevoState.contratoCreado;

        delete nuevoState.empresaId;

        delete nuevoState.contratoId;

        window.history.replaceState(

            nuevoState,

            ''

        );

        return true;
    }

    protected actualizar(): void {

        if (this.ocupado()) {
            return;
        }
        this.warningMessage.set(null);
        this.cargarContrato(

            this.empresaContexto.empresaId,

            this.id(),

            false

        );
    }

    protected volver(): void {

        if (!this.puedeSalir()) {
            return;
        }

        void this.router.navigate([
            '/admin/contratos',
        ]);
    }

    protected editar(): void {

        const contrato =
            this.contrato();

        if (

            !contrato ||

            this.ocupado() ||

            !this.acciones()?.editar ||

            contrato.empresaId !==
            this.empresaContexto.empresaId

        ) {
            return;
        }

        void this.router.navigate([

            '/admin/contratos',

            contrato.id,

            'editar',

        ]);
    }

    protected async registrarAsociacion(
        solicitud: ContratoActivoRegistroSolicitud
    ): Promise<void> {

        const contrato =
            this.contrato();

        const empresaId =
            this.empresaContexto.empresaId;

        if (

            this.destruido ||

            this.ocupado() ||

            !contrato ||

            !empresaId ||

            this.empresaDetalle() !== empresaId ||

            contrato.id !== this.id() ||

            contrato.id !== solicitud.contratoId ||

            contrato.empresaId !== empresaId ||

            solicitud.empresaId !== empresaId ||

            this.acciones()?.asociarActivos !== true ||

            this.pestanaSeleccionada() !==
            this.indicePestanaActivos

        ) {
            return;
        }

        const contratoId =
            contrato.id;

        const secuencia =
            this.secuenciaCarga;

        const activoIds =
            solicitud.dto.activoIds;

        const idsUnicos =
            new Set(activoIds);

        const observaciones =
            solicitud.dto.observaciones?.trim()
            || null;

        if (

            activoIds.length === 0 ||

            activoIds.length > 200 ||

            idsUnicos.size !== activoIds.length ||

            activoIds.some(
                id => !id?.trim()
            ) ||

            (observaciones?.length ?? 0) > 1000

        ) {

            this.warningMessage.set(

                'La selección de activos o las observaciones no son válidas.'

            );

            return;
        }

        // Bloquear el componente antes de enviar la petición.

        this.asociacionEnCurso.set(true);

        this.errorMessage.set(null);

        this.successMessage.set(null);

        this.warningMessage.set(null);

        const tokenBloqueo =

            this.empresaContexto.bloquearCambioEmpresa(

                'Existe un registro de asociaciones de activos en curso.'

            );

        try {

            const resultado = await firstValueFrom(

                this.contratoActivosService.asociar(

                    contratoId,

                    {

                        activoIds: [...activoIds],

                        observaciones,

                    }

                )

            );

            if (

                !this.contextoVigente(

                    empresaId,

                    contratoId,

                    secuencia

                )

            ) {
                return;
            }

            // Validar que la respuesta corresponda
            // exactamente a los activos solicitados.

            const respuestaValida =

                Array.isArray(resultado) &&

                resultado.length === activoIds.length &&

                new Set(
                    resultado.map(x => x.activoId)
                ).size === activoIds.length &&

                new Set(
                    resultado.map(x => x.id)
                ).size === activoIds.length &&

                resultado.every(x =>

                    !!x.id &&

                    x.empresaId === empresaId &&

                    x.contratoId === contratoId &&

                    x.asociacionVigente === true &&

                    x.fechaExclusion === null &&

                    idsUnicos.has(x.activoId)

                );

            if (!respuestaValida) {

                this.warningMessage.set(

                    'No fue posible verificar el resultado del registro. Consulta los activos asociados antes de intentar nuevamente.'

                );

            } else {

                const total =
                    resultado.length;

                this.successMessage.set(

                    total === 1

                        ? 'Activo asociado correctamente al contrato.'

                        : `${total} activos asociados correctamente al contrato.`

                );

            }

            // Mantener seleccionada la pestaña de activos.

            this.pestanaSeleccionada.set(
                this.indicePestanaActivos
            );

            // Recargar el contrato desde el servidor.

            this.cargarContrato(

                empresaId,

                contratoId,

                true

            );

        } catch (error: unknown) {

            if (

                !this.contextoVigente(

                    empresaId,

                    contratoId,

                    secuencia

                )

            ) {
                return;
            }

            this.successMessage.set(null);

            if (error instanceof HttpErrorResponse) {

                if (error.status === 409) {

                    this.warningMessage.set(

                        'La información cambió durante el registro. Se actualizará el contrato. Revisa los activos asociados antes de realizar una nueva selección.'

                    );

                } else if (

                    error.status === 400 ||

                    error.status === 403 ||

                    error.status === 404

                ) {

                    this.warningMessage.set(

                        this.mensajeError(

                            error,

                            'No fue posible registrar los activos seleccionados.'

                        )

                    );

                } else {

                    this.warningMessage.set(

                        'No fue posible confirmar el resultado del registro. Verifica los activos asociados antes de intentar nuevamente.'

                    );

                }

            } else {

                this.warningMessage.set(

                    'No fue posible confirmar el resultado del registro. Verifica los activos asociados antes de intentar nuevamente.'

                );

            }

            this.pestanaSeleccionada.set(

                this.indicePestanaActivos

            );

            this.cargarContrato(

                empresaId,

                contratoId,

                true

            );

        } finally {

            // Liberar siempre el bloqueo de empresa.

            this.empresaContexto.desbloquearCambioEmpresa(

                tokenBloqueo

            );

            if (!this.destruido) {

                this.asociacionEnCurso.set(false);

            }

        }
    }

    protected async excluirAsociacion(
        solicitud: ContratoActivoExclusionSolicitud
    ): Promise<void> {

        const contrato =
            this.contrato();

        const empresaId =
            this.empresaContexto.empresaId;

        // Validar permisos y contexto.

        if (

            this.destruido ||

            this.ocupado() ||

            !contrato ||

            !empresaId ||

            this.empresaDetalle() !== empresaId ||

            contrato.id !== this.id() ||

            contrato.id !== solicitud.contratoId ||

            contrato.empresaId !== empresaId ||

            solicitud.empresaId !== empresaId ||

            this.acciones()?.excluirActivos !== true ||

            this.pestanaSeleccionada() !==
            this.indicePestanaActivos

        ) {

            return;
        }

        const contratoId =
            contrato.id;

        const secuencia =
            this.secuenciaCarga;

        const motivo =
            solicitud.dto.motivo?.trim();

        if (

            !solicitud.asociacionId?.trim() ||

            !solicitud.activoId?.trim() ||

            !motivo ||

            motivo.length > 500

        ) {

            this.warningMessage.set(

                'La información de exclusión no es válida.'

            );

            return;
        }

        // Bloquear operaciones.

        this.asociacionEnCurso.set(true);

        this.errorMessage.set(null);

        this.successMessage.set(null);

        this.warningMessage.set(null);

        const tokenBloqueo =

            this.empresaContexto.bloquearCambioEmpresa(

                'Existe una exclusión de activo en curso.'

            );

        try {

            const resultado = await firstValueFrom(

                this.contratoActivosService.excluir(

                    contratoId,

                    solicitud.asociacionId,

                    {
                        motivo,
                    }

                )

            );

            if (

                !this.contextoVigente(

                    empresaId,

                    contratoId,

                    secuencia

                )

            ) {

                return;
            }

            // Verificar que el API devolvió
            // exactamente la asociación excluida.

            const respuestaValida =

                !!resultado &&

                resultado.id === solicitud.asociacionId &&

                resultado.activoId === solicitud.activoId &&

                resultado.empresaId === empresaId &&

                resultado.contratoId === contratoId &&

                resultado.asociacionVigente === false &&

                !!resultado.fechaExclusion &&

                resultado.motivoExclusion === motivo;

            if (!respuestaValida) {

                this.warningMessage.set(

                    'No fue posible verificar el resultado de la exclusión. Consulta los activos asociados antes de intentar nuevamente.'

                );

            } else {

                this.successMessage.set(

                    'Activo excluido correctamente del contrato.'

                );

            }

        } catch (error: unknown) {

            if (

                !this.contextoVigente(

                    empresaId,

                    contratoId,

                    secuencia

                )

            ) {

                return;
            }

            this.successMessage.set(null);

            if (error instanceof HttpErrorResponse) {

                if (error.status === 409) {

                    this.warningMessage.set(

                        'La información cambió durante la exclusión. Se actualizará el contrato.'

                    );

                } else if (

                    error.status === 400 ||

                    error.status === 403 ||

                    error.status === 404

                ) {

                    this.warningMessage.set(

                        this.mensajeError(

                            error,

                            'No fue posible excluir el activo del contrato.'

                        )

                    );

                } else {

                    this.warningMessage.set(

                        'No fue posible confirmar el resultado de la exclusión. Verifica los activos asociados antes de intentar nuevamente.'

                    );

                }

            } else {

                this.warningMessage.set(

                    'No fue posible confirmar el resultado de la exclusión.'

                );

            }

        } finally {

            try {

                if (

                    this.contextoVigente(

                        empresaId,

                        contratoId,

                        secuencia

                    )

                ) {

                    // Permanecer en la pestaña de activos.

                    this.pestanaSeleccionada.set(

                        this.indicePestanaActivos

                    );

                    // Recargar el contrato y los activos desde el API.

                    this.cargarContrato(

                        empresaId,

                        contratoId,

                        true

                    );

                }

            } finally {

                // Liberar siempre el bloqueo de empresa.

                this.empresaContexto.desbloquearCambioEmpresa(

                    tokenBloqueo

                );

                if (!this.destruido) {

                    this.asociacionEnCurso.set(false);

                }

            }

        }
    }

    protected contratoRenovado(
        resultado: ContratoRenovacionResultado
    ): void {

        const contratoActual =
            this.contrato();

        const empresaId =
            this.empresaContexto.empresaId;

        if (

            !contratoActual ||

            !empresaId ||

            this.empresaDetalle() !== empresaId ||

            contratoActual.id !== this.id() ||

            resultado.contrato.id !== contratoActual.id ||

            resultado.contrato.empresaId !== empresaId ||

            resultado.renovacion.contratoId !== contratoActual.id ||

            resultado.renovacion.empresaId !== empresaId

        ) {
            return;
        }

        this.contrato.set(
            resultado.contrato
        );

        this.errorMessage.set(null);
        this.warningMessage.set(null);

        this.successMessage.set(

            `Renovación #${resultado.renovacion.numeroRenovacion} registrada correctamente.`

        );

        this.renovacionEnCurso.set(false);
    }

    protected actualizarDespuesDeRenovacion(

        motivo: 'conflicto' | 'resultado-incierto'

    ): void {

        if (this.destruido) {
            return;
        }

        const contrato = this.contrato();
        const empresaId = this.empresaContexto.empresaId;
        const contratoId = this.id();
        this.renovacionEnCurso.set(false);

        if (
            !contrato ||
            !empresaId ||
            !contratoId ||
            contrato.id !== contratoId ||
            contrato.empresaId !== empresaId ||
            this.empresaDetalle() !== empresaId

        ) {
            return;
        }

        this.successMessage.set(null);
        this.warningMessage.set(
            motivo === 'conflicto'
                ? 'El contrato fue modificado. Se consultará nuevamente su información y el historial de renovaciones.'
                : 'No fue posible confirmar el resultado de la renovación. Revisa el historial actualizado antes de intentar registrar otra.'

        );

        this.pestanaSeleccionada.set(
            this.indicePestanaRenovaciones
        );

        this.cargarContrato(
            empresaId,
            contratoId,
            true
        );
    }
    protected cambiarEstadoRenovacion(
        enCurso: boolean
    ): void {

        this.renovacionEnCurso.set(
            enCurso
        );
    }

    protected cambiarPestana(
        indice: number
    ): void {

        if (

            this.asociacionEnCurso() &&

            indice !== this.indicePestanaActivos

        ) {

            this.pestanaSeleccionada.set(

                this.indicePestanaActivos

            );

            return;
        }

        if (

            this.renovacionEnCurso() &&

            indice !== this.indicePestanaRenovaciones

        ) {

            this.pestanaSeleccionada.set(

                this.indicePestanaRenovaciones

            );

            return;
        }

        this.pestanaSeleccionada.set(

            indice

        );
    }

    private obtenerConfiguracionOperacion(
        operacion: ContratoOperacion,
        contrato: ContratoDetalle
    ): ContratoOperacionDialogData {

        const base = {

            operacion,

            numeroContrato:
                contrato.numeroContrato,

            nombreContrato:
                contrato.nombre,

            requiereMotivo: false,

            destructiva: false,

        };

        switch (operacion) {

            case 'activar':

                return {

                    ...base,

                    titulo: 'Activar contrato',

                    mensaje:
                        'El contrato cambiará a estado Vigente. A partir de este momento su vigencia y cobertura podrán considerarse operativas. ¿Deseas continuar?',

                    textoConfirmar: 'Activar contrato',

                };

            case 'suspender':

                return {

                    ...base,

                    titulo: 'Suspender contrato',

                    mensaje:
                        'El contrato cambiará a estado Suspendido. Se conservarán sus activos asociados y su información, pero dejará de considerarse una cobertura vigente mientras permanezca suspendido.',

                    textoConfirmar: 'Suspender contrato',

                };

            case 'reanudar':

                return {

                    ...base,

                    titulo: 'Reanudar contrato',

                    mensaje:
                        'El contrato regresará al estado Vigente, siempre que sus fechas permitan la reanudación.',

                    textoConfirmar: 'Reanudar contrato',

                };

            case 'cancelar':

                return {

                    ...base,

                    titulo: 'Cancelar contrato',

                    mensaje:
                        'El contrato será cancelado definitivamente. Se conservará su información histórica, pero ya no podrá editarse ni renovarse. Esta operación requiere un motivo.',

                    textoConfirmar: 'Cancelar contrato',

                    requiereMotivo: true,

                    destructiva: true,

                };

            case 'finalizar':

                return {

                    ...base,

                    titulo: 'Finalizar contrato',

                    mensaje:
                        'El contrato cambiará a estado Finalizado. Se conservará su historial, pero ya no podrá editarse ni renovarse.',

                    textoConfirmar: 'Finalizar contrato',

                    destructiva: true,

                };

            case 'eliminar':

                return {

                    ...base,

                    titulo: 'Eliminar contrato',

                    mensaje:
                        'El contrato será dado de baja y dejará de aparecer en el listado principal. Su registro se conservará en la base de datos. Esta operación únicamente está permitida para contratos en borrador sin activos asociados ni renovaciones.',

                    textoConfirmar: 'Eliminar contrato',

                    destructiva: true,

                };
        }
    }

    private operacionPermitida(
        operacion: ContratoOperacion,
        contrato: ContratoDetalle
    ): boolean {

        const acciones =
            obtenerAccionesPermitidasContratoDetalle(

                contrato,

                this.puedeGestionar()

            );

        return acciones[operacion] === true;
    }

    protected async solicitarOperacion(
        operacion: ContratoOperacion
    ): Promise<void> {

        const contrato =
            this.contrato();

        const empresaId =
            this.empresaContexto.empresaId;

        if (

            this.ocupado() ||

            !contrato ||

            !empresaId ||

            this.empresaDetalle() !== empresaId ||

            contrato.empresaId !== empresaId ||

            contrato.id !== this.id() ||

            !this.operacionPermitida(
                operacion,
                contrato
            )

        ) {

            return;
        }

        const contratoId =
            contrato.id;

        const secuencia =
            this.secuenciaCarga;

        const configuracion =
            this.obtenerConfiguracionOperacion(

                operacion,

                contrato

            );

        this.confirmando.set(true);

        this.errorMessage.set(null);

        this.successMessage.set(null);

        let dialogRef:
            MatDialogRef<
                ContratoOperacionDialog,
                ContratoOperacionDialogResult
            > | undefined;

        let resultado:
            ContratoOperacionDialogResult | undefined;

        try {

            dialogRef = this.dialog.open<

                ContratoOperacionDialog,

                ContratoOperacionDialogData,

                ContratoOperacionDialogResult

            >(

                ContratoOperacionDialog,

                {

                    width: '520px',

                    maxWidth: '95vw',

                    autoFocus: false,

                    disableClose: true,

                    data: configuracion,

                }

            );

            this.dialogoOperacionRef =
                dialogRef;

            resultado = await firstValueFrom(

                dialogRef.afterClosed().pipe(

                    takeUntilDestroyed(
                        this.destroyRef
                    )

                ),

                {

                    defaultValue: undefined,

                }

            );

        } catch (error) {

            if (this.contextoVigente(

                empresaId,

                contratoId,

                secuencia

            )) {

                this.errorMessage.set(

                    this.mensajeError(

                        error,

                        'No fue posible confirmar la operación.'

                    )

                );
            }

            return;

        } finally {

            if (
                this.dialogoOperacionRef === dialogRef
            ) {

                this.dialogoOperacionRef =
                    undefined;

                if (!this.destruido) {

                    this.confirmando.set(false);
                }
            }
        }

        if (

            !resultado?.confirmado ||

            !this.contextoVigente(

                empresaId,

                contratoId,

                secuencia

            )

        ) {

            return;
        }

        const actual =
            this.contrato();

        if (

            !actual ||

            actual.id !== contratoId ||

            actual.empresaId !== empresaId ||

            this.empresaDetalle() !== empresaId ||

            !this.operacionPermitida(

                operacion,

                actual

            )

        ) {

            this.errorMessage.set(

                'La operación ya no está disponible para el contrato seleccionado.'

            );

            return;
        }

        await this.ejecutarOperacion(

            operacion,

            actual,

            resultado.motivo,

            empresaId,

            secuencia

        );
    }

    public puedeSalir(): boolean {

        return !(

            this.operacionActual() !== null ||

            this.confirmando() ||

            this.renovacionEnCurso() ||

            this.asociacionEnCurso()

        );
    }

    private obtenerPeticionOperacion(
        operacion: Exclude<ContratoOperacion, 'eliminar'>,
        id: string,
        motivo: string | null
    ): Observable<ContratoDetalle> {

        switch (operacion) {

            case 'activar':

                return this.contratosService.activar(id);

            case 'suspender':

                return this.contratosService.suspender(id);

            case 'reanudar':

                return this.contratosService.reanudar(id);

            case 'cancelar':

                return this.contratosService.cancelar(

                    id,

                    {
                        motivo: motivo ?? '',
                    }

                );

            case 'finalizar':

                return this.contratosService.finalizar(id);
        }
    }

    private obtenerMensajeOperacion(
        operacion: ContratoOperacion
    ): string {

        switch (operacion) {

            case 'activar':

                return 'Contrato activado correctamente.';

            case 'suspender':

                return 'Contrato suspendido correctamente.';

            case 'reanudar':

                return 'Contrato reanudado correctamente.';

            case 'cancelar':

                return 'Contrato cancelado correctamente.';

            case 'finalizar':

                return 'Contrato finalizado correctamente.';

            case 'eliminar':

                return 'Contrato eliminado correctamente.';
        }
    }

    private async ejecutarOperacion(
        operacion: ContratoOperacion,
        contrato: ContratoDetalle,
        motivo: string | null,
        empresaId: string,
        secuencia: number
    ): Promise<void> {

        if (

            this.ocupado() ||

            !this.contextoVigente(

                empresaId,

                contrato.id,

                secuencia

            ) ||

            !this.operacionPermitida(
                operacion,
                contrato
            )

        ) {
            return;
        }

        if (

            operacion === 'cancelar' &&

            !motivo?.trim()

        ) {

            this.errorMessage.set(

                'El motivo de cancelación es obligatorio.'

            );

            return;
        }

        this.operacionActual.set(
            operacion
        );

        this.errorMessage.set(null);

        this.successMessage.set(null);

        try {

            if (operacion === 'eliminar') {

                await firstValueFrom(

                    this.contratosService.delete(
                        contrato.id
                    )

                );

                if (!this.contextoVigente(

                    empresaId,

                    contrato.id,

                    secuencia

                )) {
                    return;
                }

                this.successMessage.set(

                    this.obtenerMensajeOperacion(
                        operacion
                    )

                );

                // Recargar el contrato después de
                // la baja lógica. El detalle seguirá
                // disponible en modo de solo lectura.

                this.cargarContrato(

                    empresaId,

                    contrato.id,

                    true

                );

                return;
            }

            const actualizado =
                await firstValueFrom(

                    this.obtenerPeticionOperacion(

                        operacion,

                        contrato.id,

                        motivo

                    )

                );

            if (!this.contextoVigente(

                empresaId,

                contrato.id,

                secuencia

            )) {
                return;
            }

            if (

                actualizado.empresaId !== empresaId ||

                actualizado.id !== contrato.id

            ) {

                this.errorMessage.set(

                    'La respuesta recibida no corresponde al contrato seleccionado.'

                );

                return;
            }

            this.contrato.set(
                actualizado
            );

            this.successMessage.set(

                this.obtenerMensajeOperacion(
                    operacion
                )

            );

        } catch (error) {

            if (this.contextoVigente(

                empresaId,

                contrato.id,

                secuencia

            )) {

                this.errorMessage.set(

                    this.mensajeError(

                        error,

                        'No fue posible realizar la operación solicitada.'

                    )

                );
            }

        } finally {

            if (!this.destruido) {

                this.operacionActual.set(null);
            }
        }
    }

    protected formatoFechaHora(
        valor: string | null | undefined
    ): string {

        if (!valor) {

            return '—';
        }

        // Los campos de auditoría se almacenan en UTC.
        // SQL Server puede devolverlos sin información
        // explícita de zona horaria.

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
            Number.isNaN(
                fecha.getTime()
            )
        ) {
            return '—';
        }

        return new Intl.DateTimeFormat(

            'es-MX',

            {

                dateStyle: 'medium',

                timeStyle: 'short',

                timeZone:
                    'America/Monterrey',

            }

        ).format(fecha);
    }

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

            const errores =
                error.error?.errors;

            if (

                errores &&

                typeof errores === 'object'

            ) {

                const mensajes = Object

                    .values(errores)

                    .flat()

                    .filter(

                        (x): x is string =>
                            typeof x === 'string'

                    );

                if (mensajes.length > 0) {

                    return mensajes.join(' ');
                }
            }
        }

        return fallback;
    }


}