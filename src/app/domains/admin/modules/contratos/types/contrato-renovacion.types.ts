import { ContratoDetalle } from './contrato.types';

export interface ContratoRenovacion {
    id: string;
    empresaId: string;
    contratoId: string;
    numeroRenovacion: number;
    fechaInicioAnterior: string;
    fechaFinAnterior: string | null;
    fechaInicioNueva: string;
    fechaFinNueva: string | null;
    montoAnterior: number | null;
    montoNuevo: number | null;
    motivo: string | null;
    observaciones: string | null;
    fechaRenovacion: string;
    fechaCreacion: string;
    usuarioCreacion: string;
    fechaActualizacion: string | null;
    usuarioModificacion: string | null;
}

export interface ContratoRenovacionGuardar {
    fechaInicioNueva: string;
    fechaFinNueva: string;
    montoNuevo: number | null;
    conservarMontoActual: boolean;
    motivo: string;
    observaciones: string | null;
    fechaInicioEsperada: string;
    fechaFinEsperada: string;
    montoEsperado: number | null;
    ultimaRenovacionEsperada: number;
    fechaActualizacionEsperada: string | null;
}

export interface ContratoRenovacionInformacion {
    contratoId: string;
    numeroContrato: string;
    nombre: string;
    estadoContratoId: number;
    estadoEfectivoId: number;
    estadoContratoNombre: string;
    fechaInicioActual: string;
    fechaFinActual: string | null;
    montoActual: number | null;
    moneda: string;
    renovacionAutomatica: boolean;
    diasAvisoNoRenovacion: number | null;
    totalRenovaciones: number;
    ultimaRenovacion: number;
    siguienteRenovacion: number;
    totalActivosAsociados: number;
    activo: boolean;
    estaVencido: boolean;
    puedeRenovar: boolean;
    motivoNoDisponible: string | null;
    fechaInicioSugerida: string | null;
    fechaFinSugerida: string | null;
    fechaActualizacion: string | null;
}

export interface ContratoRenovacionResultado {
    renovacion: ContratoRenovacion;
    contrato: ContratoDetalle;
}