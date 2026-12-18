import { Module } from '@nestjs/common';
import { OrdenesPagoModulo } from '../ordenes-pago/ordenes-pago.modulo';
import { ExportacionPagosController } from './exportacion-pagos.controller';
import { ExportacionPagosService } from './exportacion-pagos.service';

// OrdenesPagoModulo exporta ORDENES_PAGO_REPOSITORIO (para leer las OPs
// aprobadas) y PagadoresOrdenPagoService (para quedarse con las que paga cada
// usuario).
@Module({
  imports: [OrdenesPagoModulo],
  controllers: [ExportacionPagosController],
  providers: [ExportacionPagosService],
})
export class ExportacionPagosModulo {}
