import {
    ContratoActivoDisponible,
} from './contrato-activo.types';


export interface ContratoActivoAsociarDialogData {

    contratoId: string;

    empresaId: string;

    seleccionInicial?: ContratoActivoAsociarDialogResult | null;
}


export interface ContratoActivoAsociarDialogResult {

    activos: ContratoActivoDisponible[];

    observaciones: string | null;
}