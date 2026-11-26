export interface ContratoSalidaProtegida {
    puedeSalir(): boolean | Promise<boolean>;
}