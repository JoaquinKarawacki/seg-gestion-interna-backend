import { Inject, Injectable } from '@nestjs/common';
import type { UsuarioAutenticado } from '../comun/interfaces/usuario-autenticado.interface';
import { ORDENES_PAGO_REPOSITORIO } from '../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import type { IOrdenesPagoRepositorio } from '../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import { PagadoresOrdenPagoService } from '../ordenes-pago/pagadores/pagadores-orden-pago.service';
import { construirExcelPagos } from './construir-excel-pagos';
import { mapearFilaPago } from './fila-pago';

export interface ArchivoExcel {
  buffer: Buffer;
  nombreArchivo: string;
}

@Injectable()
export class ExportacionPagosService {
  constructor(
    @Inject(ORDENES_PAGO_REPOSITORIO)
    private readonly ordenesPagoRepositorio: IOrdenesPagoRepositorio,
    private readonly pagadoresOrdenPagoService: PagadoresOrdenPagoService,
  ) {}

  // Genera el Excel con las OPs aprobadas que paga este usuario (las de los
  // sectores que paga, ver PagadoresOrdenPagoService). Es de solo lectura: no
  // cambia estados ni dispara eventos.
  async generarExcelPagosAprobados(
    usuario: UsuarioAutenticado,
  ): Promise<ArchivoExcel> {
    const aprobadas =
      await this.ordenesPagoRepositorio.buscarAprobadasParaPago();
    const ordenes = await this.pagadoresOrdenPagoService.filtrarOrdenesQuePaga(
      usuario.id,
      aprobadas,
    );
    const filas = ordenes.map(mapearFilaPago);
    const buffer = await construirExcelPagos(filas);
    return { buffer, nombreArchivo: `pagos-${fechaArchivo()}.xlsx` };
  }
}

// Fecha local (es-UY) en formato AAAA-MM-DD para el nombre del archivo.
function fechaArchivo(): string {
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}
