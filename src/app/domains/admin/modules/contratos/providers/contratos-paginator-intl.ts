import {
    MatPaginatorIntl,
} from '@angular/material/paginator';

export function crearContratosPaginatorIntl():
    MatPaginatorIntl {

    const paginator =
        new MatPaginatorIntl();

    paginator.itemsPerPageLabel =
        'Registros por página:';

    paginator.nextPageLabel =
        'Página siguiente';

    paginator.previousPageLabel =
        'Página anterior';

    paginator.firstPageLabel =
        'Primera página';

    paginator.lastPageLabel =
        'Última página';

    paginator.getRangeLabel = (

        page: number,

        pageSize: number,

        length: number

    ): string => {

        const total =
            Math.max(length, 0);

        if (

            total === 0 ||

            pageSize === 0

        ) {

            return `0 de ${total.toLocaleString('es-MX')}`;
        }

        const inicio =
            page * pageSize;

        const fin =
            Math.min(

                inicio + pageSize,

                total

            );

        if (inicio >= total) {

            return `0 de ${total.toLocaleString('es-MX')}`;
        }

        return `${(inicio + 1).toLocaleString('es-MX')} – ${fin.toLocaleString('es-MX')} de ${total.toLocaleString('es-MX')}`;
    };

    return paginator;
}