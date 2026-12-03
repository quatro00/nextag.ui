import { HttpClient } from '@angular/common/http';
import {
    inject,
    Injectable,
} from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@/app/core/config/api.config';
import {
    ContratoRenovacion,
    ContratoRenovacionGuardar,
    ContratoRenovacionInformacion,
    ContratoRenovacionResultado,
} from '../types/contrato-renovacion.types';

@Injectable({
    providedIn: 'root',
})
export class ContratoRenovacionesService {

    private readonly http =
        inject(HttpClient);

    private readonly endpoint =
        `${inject(API_URL)}/contratos`;

    getAll(
        contratoId: string
    ): Observable<ContratoRenovacion[]> {

        return this.http.get<ContratoRenovacion[]>(
            this.construirEndpoint(contratoId)
        );
    }

    getById(
        contratoId: string,
        id: string
    ): Observable<ContratoRenovacion> {

        return this.http.get<ContratoRenovacion>(
            `${this.construirEndpoint(contratoId)}/${id}`
        );
    }

    getInformacion(
        contratoId: string
    ): Observable<ContratoRenovacionInformacion> {

        return this.http.get<ContratoRenovacionInformacion>(
            `${this.construirEndpoint(contratoId)}/informacion`
        );
    }

    renovar(
        contratoId: string,
        dto: ContratoRenovacionGuardar
    ): Observable<ContratoRenovacionResultado> {

        return this.http.post<ContratoRenovacionResultado>(
            this.construirEndpoint(contratoId),
            dto
        );
    }

    private construirEndpoint(
        contratoId: string
    ): string {

        return `${this.endpoint}/${contratoId}/renovaciones`;
    }
}