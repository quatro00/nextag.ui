export interface ContratoActivo {
    id: string;
    empresaId: string;
    contratoId: string;
    activoId: string;

    activoCodigo: string;
    activoNombre: string;

    numeroInventario: string | null;
    numeroSerie: string | null;

    categoriaActivoId: string;
    categoriaActivoNombre: string;

    estadoActivoId: number;
    estadoActivoNombre: string;

    fechaInclusion: string;
    fechaExclusion: string | null;

    motivoExclusion: string | null;
    observaciones: string | null;

    asociacionVigente: boolean;

    fechaCreacion: string;
    usuarioCreacion: string;

    fechaActualizacion: string | null;
    usuarioModificacion: string | null;
}


export interface ContratoActivoDisponible {
    id: string;

    codigo: string;
    nombre: string;

    numeroInventario: string | null;
    numeroSerie: string | null;

    categoriaActivoId: string;
    categoriaActivoNombre: string;

    sucursalId: string;
    sucursalNombre: string;

    ubicacionId: string | null;
    ubicacionNombre: string | null;

    estadoActivoId: number;
    estadoActivoNombre: string;
}


export interface ContratoActivoDisponibleListado {
    items: ContratoActivoDisponible[];

    totalRegistros: number;
    pagina: number;
    registrosPorPagina: number;
    totalPaginas: number;
}


export interface ContratoActivoFiltros {
    buscar?: string | null;

    categoriaActivoId?: string | null;
    sucursalId?: string | null;
    ubicacionId?: string | null;
    estadoActivoId?: number | null;

    pagina?: number;
    registrosPorPagina?: number;
}


export interface ContratoActivoAsociar {
    activoIds: string[];
    observaciones: string | null;
}


export interface ContratoActivoExcluir {
    motivo: string;
}


export interface ActivoContrato {
    id: string;
    activoId: string;
    contratoId: string;

    numeroContrato: string;
    contratoNombre: string;

    tipoContratoId: string;
    tipoContratoNombre: string;

    estadoContratoId: number;
    estadoContratoClave: string;
    estadoContratoNombre: string;

    clienteId: string | null;
    clienteNombre: string | null;

    proveedorId: string | null;
    proveedorNombre: string | null;

    fechaInicioContrato: string;
    fechaFinContrato: string | null;

    contratoActivo: boolean;
    contratoVencido: boolean;
    coberturaVigente: boolean;

    fechaInclusion: string;
    fechaExclusion: string | null;

    motivoExclusion: string | null;
    observaciones: string | null;

    asociacionVigente: boolean;
}

export interface ContratoActivoRegistroSolicitud {
    contratoId: string;
    empresaId: string;
    dto: ContratoActivoAsociar;
}

export interface ContratoActivoExclusionSolicitud {
    contratoId: string;
    empresaId: string;
    asociacionId: string;
    activoId: string;
    dto: ContratoActivoExcluir;
}