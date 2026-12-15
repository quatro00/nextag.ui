import {
    ContratoRenovacionResultado,
} from './contrato-renovacion.types';

export interface ContratoRenovacionDialogData {
    contratoId: string;
    empresaId: string;
}

export type ContratoRenovacionDialogResult =

    | {
        tipo: 'registrada';
        resultado: ContratoRenovacionResultado;
    }

    | {
        tipo: 'cancelada';
    }

    | {
        tipo: 'requiere-recarga';
        motivo: 'conflicto' | 'resultado-incierto';
    };