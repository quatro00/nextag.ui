import {
    HttpClient,
    HttpParams,
} from '@angular/common/http';
import {
    inject,
    Injectable,
} from '@angular/core';
import { Observable } from 'rxjs';
import { API_URL } from '@/app/core/config/api.config';
import {
    ActivoContrato,
    ContratoActivo,
    ContratoActivoAsociar,
    ContratoActivoDisponibleListado,
    ContratoActivoExcluir,
    ContratoActivoFiltros,
} from '../types/contrato-activo.types';


@Injectable({
    providedIn: 'root',
})
export class ContratoActivosService {

    private readonly http =
        inject(HttpClient);

    private readonly api =
        inject(API_URL);

    private readonly endpoint =
        `${this.api}/contratos`;


    getAll(
        contratoId: string
    ): Observable<ContratoActivo[]> {

        return this.http.get<ContratoActivo[]>(
            this.construirEndpoint(contratoId)
        );
    }


    getHistorial(
        contratoId: string
    ): Observable<ContratoActivo[]> {

        return this.http.get<ContratoActivo[]>(
            `${this.construirEndpoint(contratoId)}/historial`
        );
    }


    getDisponibles(
        contratoId: string,
        filtros: ContratoActivoFiltros = {}
    ): Observable<ContratoActivoDisponibleListado> {

        const params =
            this.construirParametros(filtros);

        return this.http.get<ContratoActivoDisponibleListado>(
            `${this.construirEndpoint(contratoId)}/disponibles`,
            { params }
        );
    }


    asociar(
        contratoId: string,
        dto: ContratoActivoAsociar
    ): Observable<ContratoActivo[]> {

        return this.http.post<ContratoActivo[]>(
            `${this.construirEndpoint(contratoId)}/asociar`,
            dto
        );
    }


    excluir(
        contratoId: string,
        id: string,
        dto: ContratoActivoExcluir
    ): Observable<ContratoActivo> {

        return this.http.patch<ContratoActivo>(
            `${this.construirEndpoint(contratoId)}/${id}/excluir`,
            dto
        );
    }


    getContratosPorActivo(
        activoId: string,
        incluirHistorial: boolean = false
    ): Observable<ActivoContrato[]> {

        const params = new HttpParams()
            .set(
                'incluirHistorial',
                String(incluirHistorial)
            );

        return this.http.get<ActivoContrato[]>(
            `${this.api}/activos/${activoId}/contratos`,
            { params }
        );
    }


    private construirEndpoint(
        contratoId: string
    ): string {

        return `${this.endpoint}/${contratoId}/activos`;
    }


    private construirParametros(
        filtros: ContratoActivoFiltros
    ): HttpParams {

        let params = new HttpParams();

        const establecer = (
            clave: string,
            valor: string | number | null | undefined
        ): void => {

            if (
                valor === undefined ||
                valor === null
            ) {
                return;
            }

            if (typeof valor === 'string') {

                const texto = valor.trim();

                if (!texto) {
                    return;
                }

                params = params.set(
                    clave,
                    texto
                );

                return;
            }

            params = params.set(
                clave,
                String(valor)
            );
        };

        establecer(
            'buscar',
            filtros.buscar
        );

        establecer(
            'categoriaActivoId',
            filtros.categoriaActivoId
        );

        establecer(
            'sucursalId',
            filtros.sucursalId
        );

        establecer(
            'ubicacionId',
            filtros.ubicacionId
        );

        establecer(
            'estadoActivoId',
            filtros.estadoActivoId
        );

        establecer(
            'pagina',
            filtros.pagina
        );

        establecer(
            'registrosPorPagina',
            filtros.registrosPorPagina
        );

        return params;
    }
}