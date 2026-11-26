import { CanDeactivateFn } from '@angular/router';
import {
    ContratoSalidaProtegida,
} from '../types/contrato-salida.types';

export const contratoSalidaGuard:
    CanDeactivateFn<ContratoSalidaProtegida> =
    (component) => {
        return component.puedeSalir();
    };