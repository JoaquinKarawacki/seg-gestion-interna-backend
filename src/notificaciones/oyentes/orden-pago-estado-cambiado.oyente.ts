import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OnEvent } from '@nestjs/event-emitter';
import { EstadoOP, RolUsuario } from '../../../generated/prisma/enums';
import type { UsuarioModel } from '../../../generated/prisma/models';
import { AprobadorOrdenPagoService } from '../../ordenes-pago/aprobacion/aprobador-orden-pago.service';
import type { OrdenPagoParaAprobar } from '../../ordenes-pago/aprobacion/aprobador-orden-pago.service';
import { EVENTOS } from '../../ordenes-pago/eventos/eventos.constantes';
import type { EventoOrdenPagoEstadoCambiado } from '../../ordenes-pago/eventos/orden-pago-estado-cambiado.evento';
import { ORDENES_PAGO_REPOSITORIO } from '../../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import type { IOrdenesPagoRepositorio } from '../../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import { PagadoresOrdenPagoService } from '../../ordenes-pago/pagadores/pagadores-orden-pago.service';
import { USUARIOS_REPOSITORIO } from '../../usuarios/interfaces/usuarios-repositorio.interface';
import type { IUsuariosRepositorio } from '../../usuarios/interfaces/usuarios-repositorio.interface';
import { CorreoService } from '../correo.service';
import { obtenerEmailsEnCopiaPorSector } from '../emails-copia-por-sector';
import { obtenerPlantilla, TipoDestinatario } from '../plantillas-orden-pago';

type OrdenPagoANotificar = OrdenPagoParaAprobar & {
  sector: { nombre: string };
};

@Injectable()
export class OrdenPagoEstadoCambiadoOyente {
  private readonly logger = new Logger(OrdenPagoEstadoCambiadoOyente.name);

  constructor(
    @Inject(USUARIOS_REPOSITORIO)
    private readonly usuariosRepositorio: IUsuariosRepositorio,
    @Inject(ORDENES_PAGO_REPOSITORIO)
    private readonly ordenesPagoRepositorio: IOrdenesPagoRepositorio,
    private readonly correoService: CorreoService,
    private readonly configService: ConfigService,
    private readonly aprobadorOrdenPagoService: AprobadorOrdenPagoService,
    private readonly pagadoresOrdenPagoService: PagadoresOrdenPagoService,
  ) {}

  @OnEvent(EVENTOS.ORDEN_PAGO_ESTADO_CAMBIADO)
  async cuandoCambiaEstadoOrdenPago(
    evento: EventoOrdenPagoEstadoCambiado,
  ): Promise<void> {
    const baseUrl = this.configService.get<string>('FRONTEND_URL', '');

    // Todo el manejo del evento es fail-soft: como se dispara con emit() (no
    // emitAsync()) y no hay un handler de unhandledRejection en main.ts, una
    // excepción sin atrapar acá (incluida la carga de la OP, la resolución de
    // destinatarios o el envío del mail) tumbaría el proceso entero, no solo
    // esta notificación puntual.
    try {
      const op = await this.ordenesPagoRepositorio.buscarDetalle(
        evento.ordenPagoId,
      );
      if (!op) {
        this.logger.warn(
          `No se encontró la orden de pago ${evento.ordenPagoId} para notificar`,
        );
        return;
      }

      const plantilla = obtenerPlantilla(evento, op, baseUrl);
      if (!plantilla) {
        this.logger.warn(
          `Sin plantilla de notificación para el estado ${evento.estadoNuevo}`,
        );
        return;
      }

      const destinatarios = await this.resolverEmails(
        plantilla.destinatarios,
        evento,
        op,
      );

      await this.correoService.enviar(
        destinatarios,
        plantilla.asunto,
        plantilla.cuerpo,
        this.resolverCopia(plantilla.destinatarios, op.sector.nombre),
      );
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `No se pudo procesar la notificación de cambio de estado: ${mensaje}`,
      );
    }
  }

  private async resolverEmails(
    tipos: TipoDestinatario[],
    evento: EventoOrdenPagoEstadoCambiado,
    op: OrdenPagoANotificar,
  ): Promise<string[]> {
    const emails = new Set<string>();

    for (const tipo of tipos) {
      const emailsDelTipo = await this.buscarEmailsPorTipo(tipo, evento, op);
      emailsDelTipo.forEach((email) => emails.add(email));
    }

    return [...emails];
  }

  // Un sector que paga por su cuenta define su propia copia para el mail de
  // "lista para pago" (el único que va a ROL_PAGOS); el resto lleva la del sector.
  private resolverCopia(
    tipos: TipoDestinatario[],
    nombreSector: string,
  ): string[] {
    const copiaListaParaPago = tipos.includes('ROL_PAGOS')
      ? this.pagadoresOrdenPagoService.obtenerCopiaListaParaPago(nombreSector)
      : null;
    return copiaListaParaPago ?? obtenerEmailsEnCopiaPorSector(nombreSector);
  }

  private async buscarEmailsPorTipo(
    tipo: TipoDestinatario,
    evento: EventoOrdenPagoEstadoCambiado,
    op: OrdenPagoANotificar,
  ): Promise<string[]> {
    if (tipo === 'SOLICITANTE') {
      const solicitante = await this.usuariosRepositorio.buscarPorId(
        evento.solicitanteId,
      );
      return solicitante ? [solicitante.email] : [];
    }

    if (tipo === 'ENCARGADO_SECTOR') {
      const encargados = await this.buscarEncargados(evento, op);
      return encargados.map((usuario) => usuario.email);
    }

    return this.pagadoresOrdenPagoService.buscarEmailsPagadores(
      op.sector.nombre,
    );
  }

  private async buscarEncargados(
    evento: EventoOrdenPagoEstadoCambiado,
    op: OrdenPagoANotificar,
  ): Promise<UsuarioModel[]> {
    // "Pendiente de tu aprobación": va solo a quien aprobó la OC de origen, que
    // es quien la aprueba. Sin aprobador asignado (OP histórica, o ya no está en
    // el sector), a todos los encargados del sector como antes.
    if (evento.estadoNuevo === EstadoOP.PENDIENTE) {
      const aprobadorId =
        await this.aprobadorOrdenPagoService.resolverAprobadorAsignadoId(op);
      const aprobador = aprobadorId
        ? await this.usuariosRepositorio.buscarPorId(aprobadorId)
        : null;
      if (aprobador) {
        return [aprobador];
      }
    }

    return this.usuariosRepositorio.buscarActivosPorRol(
      RolUsuario.ENCARGADO,
      evento.sectorId,
    );
  }
}
