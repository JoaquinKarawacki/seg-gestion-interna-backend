import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '../../generated/prisma/client';
import { EstadoOP, EstadoOC, RolUsuario } from '../../generated/prisma/enums';
import { tieneRol } from '../comun/autorizacion/roles.util';
import type {
  OrdenCompraModel,
  OrdenPagoModel,
} from '../../generated/prisma/models';
import { ALMACENAMIENTO } from '../almacenamiento/puertos/almacenamiento.puerto';
import type {
  ArchivoAlmacenado,
  IAlmacenamiento,
} from '../almacenamiento/puertos/almacenamiento.puerto';
import { COTIZACIONES_REPOSITORIO } from '../cotizaciones/interfaces/cotizaciones-repositorio.interface';
import type { ICotizacionesRepositorio } from '../cotizaciones/interfaces/cotizaciones-repositorio.interface';
import { PROYECTOS_REPOSITORIO } from '../proyectos/interfaces/proyectos-repositorio.interface';
import type { IProyectosRepositorio } from '../proyectos/interfaces/proyectos-repositorio.interface';
import { ORDENES_COMPRA_REPOSITORIO } from '../ordenes-compra/interfaces/ordenes-compra-repositorio.interface';
import type { IOrdenesCompraRepositorio } from '../ordenes-compra/interfaces/ordenes-compra-repositorio.interface';
import { ACCIONES_AUDITORIA } from '../auditoria/acciones-auditoria.constantes';
import { AuditoriaService } from '../auditoria/auditoria.service';
import { UsuarioAutenticado } from '../comun/interfaces/usuario-autenticado.interface';
import { ActualizarOrdenPagoDto } from './dtos/actualizar-orden-pago.dto';
import { CrearOrdenPagoDto } from './dtos/crear-orden-pago.dto';
import { RespuestaOrdenPagoDto } from './dtos/respuesta-orden-pago.dto';
import { construirEventoOrdenPagoEstadoCambiado } from './eventos/construir-evento-estado-cambiado-op';
import { EVENTOS } from './eventos/eventos.constantes';
import {
  ORDENES_PAGO_REPOSITORIO,
  FiltrosOrdenPago,
  PaginacionOrdenPago,
} from './interfaces/ordenes-pago-repositorio.interface';
import type { IOrdenesPagoRepositorio } from './interfaces/ordenes-pago-repositorio.interface';
import { AprobadorOrdenPagoService } from './aprobacion/aprobador-orden-pago.service';
import { mapearRespuestaOrdenPago } from './ordenes-pago.mapper';
import { CadenaValidacionOP } from './validaciones/cadena-validacion-op';
import { ValidarProveedorCoincideCotizacionEslabon } from './validaciones/validar-proveedor-coincide-cotizacion.eslabon';

const CARPETA_ARCHIVOS = 'ordenes-pago';
const CODIGO_REFERENCIA_INVALIDA = 'P2003';

export interface ArchivoDescargado {
  buffer: Buffer;
  nombreArchivo: string;
}

interface JerarquiaDerivada {
  clienteId: string | null;
  proyectoId: string | null;
}

@Injectable()
export class OrdenesPagoService {
  constructor(
    @Inject(ORDENES_PAGO_REPOSITORIO)
    private readonly ordenesPagoRepositorio: IOrdenesPagoRepositorio,
    @Inject(COTIZACIONES_REPOSITORIO)
    private readonly cotizacionesRepositorio: ICotizacionesRepositorio,
    @Inject(PROYECTOS_REPOSITORIO)
    private readonly proyectosRepositorio: IProyectosRepositorio,
    @Inject(ORDENES_COMPRA_REPOSITORIO)
    private readonly ordenesCompraRepositorio: IOrdenesCompraRepositorio,
    @Inject(ALMACENAMIENTO)
    private readonly almacenamiento: IAlmacenamiento,
    private readonly cadenaValidacionOP: CadenaValidacionOP,
    private readonly validarProveedorEslabon: ValidarProveedorCoincideCotizacionEslabon,
    private readonly auditoriaService: AuditoriaService,
    private readonly emisorEventos: EventEmitter2,
    private readonly aprobadorOrdenPagoService: AprobadorOrdenPagoService,
  ) {}

  async listar(
    filtros: FiltrosOrdenPago,
    paginacion: PaginacionOrdenPago,
  ): Promise<{ datos: RespuestaOrdenPagoDto[]; total: number }> {
    const [ordenes, total] = await Promise.all([
      this.ordenesPagoRepositorio.buscarConFiltros(filtros, paginacion),
      this.ordenesPagoRepositorio.contarConFiltros(filtros),
    ]);

    return {
      datos: ordenes.map((orden) => mapearRespuestaOrdenPago(orden)),
      total,
    };
  }

  async buscarPorId(id: string): Promise<RespuestaOrdenPagoDto> {
    const orden = await this.obtenerOrdenOFallar(id);
    const aprobadorAsignadoId =
      await this.aprobadorOrdenPagoService.resolverAprobadorAsignadoId(orden);
    return { ...mapearRespuestaOrdenPago(orden), aprobadorAsignadoId };
  }

  async crear(
    dto: CrearOrdenPagoDto,
    usuario: UsuarioAutenticado,
    factura?: Express.Multer.File,
  ): Promise<RespuestaOrdenPagoDto> {
    // La OP siempre nace de una orden de compra (OrdenCompra) APROBADA: de ella
    // se heredan tipo, sector, proveedor, moneda, IVA incluido y la cotización
    // (relación 1:1), y de la cotización se deriva proyecto/cliente/tarea. El
    // usuario solo ajusta monto, concepto, forma de pago, si paga IVA y la factura.
    const ordenCompra = await this.resolverOrdenCompraAprobada(
      dto.ordenCompraId,
    );
    // La OC puede no tener cotización (categorías sin proyecto): en ese caso la
    // OP hereda jerarquía nula y la cadena de monto no topea contra nada.
    const cotizacionId = ordenCompra.cotizacionId;
    const jerarquia = await this.derivarJerarquia(cotizacionId);
    const monto = new Prisma.Decimal(dto.monto);

    await this.cadenaValidacionOP.ejecutar({
      proveedorId: ordenCompra.proveedorId,
      cotizacionId,
      monto,
      confirmarExcesoMonto: dto.confirmarExcesoMonto ?? false,
    });

    const facturaGuardada = factura
      ? await this.almacenamiento.guardar(
          factura.buffer,
          factura.originalname,
          CARPETA_ARCHIVOS,
        )
      : null;

    try {
      const orden = await this.ejecutarOMapearReferenciaInvalida(() =>
        this.ordenesPagoRepositorio.crear({
          tipo: ordenCompra.tipo,
          fecha: new Date(dto.fecha),
          solicitanteId: usuario.id,
          sectorId: ordenCompra.sectorId,
          proveedorId: ordenCompra.proveedorId,
          clienteId: jerarquia.clienteId,
          proyectoId: jerarquia.proyectoId,
          cotizacionId,
          ordenCompraId: ordenCompra.id,
          moneda: ordenCompra.moneda,
          monto,
          concepto: dto.concepto,
          formaPago: dto.formaPago,
          pagaIva: dto.pagaIva,
          ivaIncluido: ordenCompra.ivaIncluido,
          observaciones: dto.observaciones ?? null,
          facturaPdfRuta: facturaGuardada?.referencia ?? null,
        }),
      );

      await this.auditoriaService.registrar({
        usuarioId: usuario.id,
        usuarioEmail: usuario.email,
        accion: ACCIONES_AUDITORIA.CREAR_ORDEN_PAGO,
        descripcion: `Creó la orden de pago #${orden.numero} desde la orden de compra #${ordenCompra.numero}${
          dto.confirmarExcesoMonto ? ' con confirmación de exceso de monto' : ''
        }`,
        entidad: 'OrdenPago',
        entidadId: orden.id,
      });

      return mapearRespuestaOrdenPago(orden);
    } catch (error) {
      await this.revertirArchivoGuardado(facturaGuardada);
      throw error;
    }
  }

  async actualizar(
    id: string,
    dto: ActualizarOrdenPagoDto,
    usuario: UsuarioAutenticado,
  ): Promise<RespuestaOrdenPagoDto> {
    const ordenExistente = await this.obtenerOrdenOFallar(id);
    this.validarPertenencia(ordenExistente, usuario);
    this.validarEsBorrador(ordenExistente);

    if (dto.proveedorId && ordenExistente.cotizacionId) {
      await this.validarProveedorEslabon.ejecutarValidacion({
        proveedorId: dto.proveedorId,
        cotizacionId: ordenExistente.cotizacionId,
        monto: ordenExistente.monto,
      });
    }

    const orden = await this.ejecutarOMapearReferenciaInvalida(() =>
      this.ordenesPagoRepositorio.actualizar(id, {
        tipo: dto.tipo,
        fecha: dto.fecha ? new Date(dto.fecha) : undefined,
        sectorId: dto.sectorId,
        proveedorId: dto.proveedorId,
        moneda: dto.moneda,
        concepto: dto.concepto,
        formaPago: dto.formaPago,
        pagaIva: dto.pagaIva,
        ivaIncluido: dto.ivaIncluido,
        observaciones: dto.observaciones,
      }),
    );

    await this.auditoriaService.registrar({
      usuarioId: usuario.id,
      usuarioEmail: usuario.email,
      accion: ACCIONES_AUDITORIA.ACTUALIZAR_ORDEN_PAGO,
      descripcion: `Actualizó la orden de compra #${orden.numero}`,
      entidad: 'OrdenPago',
      entidadId: orden.id,
    });

    return mapearRespuestaOrdenPago(orden);
  }

  // Edita una OP aprobada y la reenvía a aprobación. Solo el solicitante, el
  // encargado del sector o un admin (validarPertenencia). El aprobador se
  // re-notifica solo: el evento de paso a PENDIENTE dispara el mail.
  async modificar(
    id: string,
    dto: ActualizarOrdenPagoDto,
    usuario: UsuarioAutenticado,
  ): Promise<RespuestaOrdenPagoDto> {
    const ordenExistente = await this.obtenerOrdenOFallar(id);
    this.validarPertenencia(ordenExistente, usuario);
    this.validarEsAprobada(ordenExistente);

    if (dto.proveedorId && ordenExistente.cotizacionId) {
      await this.validarProveedorEslabon.ejecutarValidacion({
        proveedorId: dto.proveedorId,
        cotizacionId: ordenExistente.cotizacionId,
        monto: ordenExistente.monto,
      });
    }

    const orden = await this.ejecutarOMapearReferenciaInvalida(() =>
      this.ordenesPagoRepositorio.modificarYReaprobar(
        id,
        {
          tipo: dto.tipo,
          fecha: dto.fecha ? new Date(dto.fecha) : undefined,
          sectorId: dto.sectorId,
          proveedorId: dto.proveedorId,
          moneda: dto.moneda,
          concepto: dto.concepto,
          formaPago: dto.formaPago,
          pagaIva: dto.pagaIva,
          ivaIncluido: dto.ivaIncluido,
          observaciones: dto.observaciones,
        },
        usuario.id,
      ),
    );

    if (!orden) {
      throw new ConflictException({
        error: 'TRANSICION_INVALIDA',
        mensaje:
          'La orden de pago fue modificada por otra acción mientras tanto — volvé a revisarla antes de reintentar',
      });
    }

    this.emisorEventos.emit(
      EVENTOS.ORDEN_PAGO_ESTADO_CAMBIADO,
      construirEventoOrdenPagoEstadoCambiado(
        orden,
        EstadoOP.APROBADO,
        usuario.id,
        'Editada y reenviada a aprobación',
      ),
    );

    await this.auditoriaService.registrar({
      usuarioId: usuario.id,
      usuarioEmail: usuario.email,
      accion: ACCIONES_AUDITORIA.ACTUALIZAR_ORDEN_PAGO,
      descripcion: `Editó y reenvió a aprobación la orden de pago #${orden.numero}`,
      entidad: 'OrdenPago',
      entidadId: orden.id,
    });

    return mapearRespuestaOrdenPago(orden);
  }

  async adjuntarFactura(
    id: string,
    factura: Express.Multer.File,
    usuario: UsuarioAutenticado,
  ): Promise<RespuestaOrdenPagoDto> {
    const ordenExistente = await this.obtenerOrdenOFallar(id);
    this.validarPuedeCambiarFactura(ordenExistente);
    const facturaGuardada = await this.almacenamiento.guardar(
      factura.buffer,
      factura.originalname,
      CARPETA_ARCHIVOS,
    );

    try {
      const orden = await this.ordenesPagoRepositorio.actualizar(id, {
        facturaPdfRuta: facturaGuardada.referencia,
      });

      if (ordenExistente.facturaPdfRuta) {
        await this.almacenamiento.eliminar(ordenExistente.facturaPdfRuta);
      }

      await this.auditoriaService.registrar({
        usuarioId: usuario.id,
        usuarioEmail: usuario.email,
        accion: ACCIONES_AUDITORIA.ADJUNTAR_FACTURA_ORDEN_PAGO,
        descripcion: `Adjuntó la factura de la orden de compra #${orden.numero}`,
        entidad: 'OrdenPago',
        entidadId: orden.id,
      });

      return mapearRespuestaOrdenPago(orden);
    } catch (error) {
      await this.revertirArchivoGuardado(facturaGuardada);
      throw error;
    }
  }

  async descargarFactura(id: string): Promise<ArchivoDescargado> {
    const orden = await this.obtenerOrdenOFallar(id);

    if (!orden.facturaPdfRuta) {
      throw new NotFoundException({
        error: 'ORDEN_PAGO_SIN_FACTURA',
        mensaje: 'Esta orden de compra no tiene una factura adjunta',
      });
    }

    const buffer = await this.almacenamiento.leer(orden.facturaPdfRuta);
    return { buffer, nombreArchivo: `orden-pago-${orden.numero}.pdf` };
  }

  async eliminar(id: string, usuario: UsuarioAutenticado): Promise<void> {
    const orden = await this.obtenerOrdenOFallar(id);
    this.validarPertenencia(orden, usuario);
    this.validarEsBorrador(orden);

    const comentariosAsociados =
      await this.ordenesPagoRepositorio.contarComentariosAsociados(id);

    if (comentariosAsociados > 0) {
      throw new UnprocessableEntityException({
        error: 'ORDEN_PAGO_CON_COMENTARIOS_ASOCIADOS',
        mensaje:
          'No se puede eliminar la orden de compra porque tiene comentarios cargados',
      });
    }

    await this.ordenesPagoRepositorio.eliminar(id);

    if (orden.facturaPdfRuta) {
      await this.almacenamiento.eliminar(orden.facturaPdfRuta);
    }

    await this.auditoriaService.registrar({
      usuarioId: usuario.id,
      usuarioEmail: usuario.email,
      accion: ACCIONES_AUDITORIA.ELIMINAR_ORDEN_PAGO,
      descripcion: `Eliminó la orden de compra #${orden.numero}`,
      entidad: 'OrdenPago',
      entidadId: orden.id,
    });
  }

  /**
   * Carga la orden de compra (OrdenCompra) desde la que nace la OP y valida que
   * exista y esté APROBADA. Devuelve la OC completa para heredar sus datos
   * (tipo, sector, proveedor, moneda, IVA incluido y cotización).
   */
  private async resolverOrdenCompraAprobada(
    ordenCompraId: string,
  ): Promise<OrdenCompraModel> {
    const ordenCompra =
      await this.ordenesCompraRepositorio.buscarPorId(ordenCompraId);

    if (!ordenCompra) {
      throw new NotFoundException({
        error: 'ORDEN_COMPRA_NO_ENCONTRADA',
        mensaje: 'No existe una orden de compra con ese ID',
      });
    }

    if (ordenCompra.estado !== EstadoOC.APROBADO) {
      throw new UnprocessableEntityException({
        error: 'OC_NO_APROBADA',
        mensaje:
          'Solo se puede generar una orden de pago desde una orden de compra aprobada',
      });
    }

    return ordenCompra;
  }

  private async derivarJerarquia(
    cotizacionId?: string | null,
  ): Promise<JerarquiaDerivada> {
    if (!cotizacionId) {
      return { clienteId: null, proyectoId: null };
    }

    const cotizacion =
      await this.cotizacionesRepositorio.buscarPorId(cotizacionId);

    if (!cotizacion) {
      throw new NotFoundException({
        error: 'COTIZACION_NO_ENCONTRADA',
        mensaje: 'No existe una cotización con ese ID',
      });
    }

    // La cotización puede no tener proyecto (OC de categoría sin proyecto).
    const proyecto = cotizacion.proyectoId
      ? await this.proyectosRepositorio.buscarPorId(cotizacion.proyectoId)
      : null;

    return {
      clienteId: proyecto?.clienteId ?? null,
      proyectoId: cotizacion.proyectoId,
    };
  }

  private async obtenerOrdenOFallar(id: string): Promise<OrdenPagoModel> {
    const orden = await this.ordenesPagoRepositorio.buscarPorId(id);

    if (!orden) {
      throw new NotFoundException({
        error: 'ORDEN_PAGO_NO_ENCONTRADA',
        mensaje: 'No existe una orden de compra con ese ID',
      });
    }

    return orden;
  }

  private async revertirArchivoGuardado(
    archivoGuardado: ArchivoAlmacenado | null,
  ): Promise<void> {
    if (archivoGuardado) {
      await this.almacenamiento.eliminar(archivoGuardado.referencia);
    }
  }

  private validarPertenencia(
    orden: OrdenPagoModel,
    usuario: UsuarioAutenticado,
  ): void {
    const esElSolicitante = usuario.id === orden.solicitanteId;
    const esDelMismoSector = usuario.sectoresEncargado.includes(orden.sectorId);
    const esAdmin = tieneRol(usuario, RolUsuario.ADMIN);

    if (!esElSolicitante && !esDelMismoSector && !esAdmin) {
      throw new ForbiddenException({
        error: 'SIN_PERMISO_SOBRE_ORDEN_PAGO',
        mensaje: 'No tenés permiso sobre esta orden de compra',
      });
    }
  }

  private validarEsBorrador(orden: OrdenPagoModel): void {
    if (orden.estado !== EstadoOP.BORRADOR) {
      throw new ConflictException({
        error: 'ORDEN_PAGO_NO_ES_BORRADOR',
        mensaje:
          'Solo se puede editar o eliminar una orden de compra en estado BORRADOR',
      });
    }
  }

  private validarEsAprobada(orden: OrdenPagoModel): void {
    if (orden.estado !== EstadoOP.APROBADO) {
      throw new ConflictException({
        error: 'ORDEN_PAGO_NO_APROBADA',
        mensaje: 'Solo se puede editar una orden de pago aprobada',
      });
    }
  }

  // Una OP pagada conserva la factura con la que se pagó: reemplazarla borra el
  // PDF anterior. Si no tenía, se puede adjuntar (puede llegar después del pago).
  private validarPuedeCambiarFactura(orden: OrdenPagoModel): void {
    if (orden.estado === EstadoOP.PAGADO && orden.facturaPdfRuta) {
      throw new ConflictException({
        error: 'FACTURA_DE_ORDEN_PAGADA',
        mensaje:
          'No se puede reemplazar la factura de una orden de pago pagada',
      });
    }
  }

  private async ejecutarOMapearReferenciaInvalida<T>(
    operacion: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operacion();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === CODIGO_REFERENCIA_INVALIDA
      ) {
        throw new NotFoundException({
          error: 'PROVEEDOR_O_SECTOR_NO_ENCONTRADO',
          mensaje: 'El proveedor o el sector indicado no existen',
        });
      }

      throw error;
    }
  }
}
