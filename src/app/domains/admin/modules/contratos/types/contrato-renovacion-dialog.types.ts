import {
    ContratoRenovacionResultado,
} from './contrato-renovacion.types';

export interface ContratoRenovacionDialogData {
    contratoId: string;
    empresaId: string;
}

export type ContratoRenovacionDialogResult =
    ContratoRenovacionResultado;