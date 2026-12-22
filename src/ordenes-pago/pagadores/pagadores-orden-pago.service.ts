import { Inject, Injectable } from '@nestjs/common';
import { RolUsuario } from '../../../generated/prisma/enums';
import { SECTORES_REPOSITORIO } from '../../sectores/interfaces/sectores-repositorio.interface';
import type { ISectoresRepositorio } from '../../sectores/interfaces/sectores-repositorio.interface';
import { USUARIOS_REPOSITORIO } from '../../usuarios/interfaces/usuarios-repositorio.interface';
import type {
  IUsuariosRepositorio,
  UsuarioConSector,
} from '../../usuarios/interfaces/usuarios-repositorio.interface';
import type {
  OrdenPagoConSector,
  OrdenPagoParaPagar,
  PagoPropioSector,
} from './interfaces/pagadores-orden-pago.interface';
import { SECTORES_CON_PAGO_PROPIO } from './sectores-con-pago-propio.constantes';

/**
 * Quién paga las Órdenes de Pago de cada sector.
 *
 * Por defecto las paga Administración: cualquier usuario PAGOS activo. Los
 * sectores de SECTORES_CON_PAGO_PROPIO pagan por su cuenta: sus OP las pagan
 * solo sus `pagadores`. Un PAGOS que pertenece a uno de esos sectores paga solo
 * ese sector, así no le llegan los pagos de Administración.
 *
 * Es la única fuente de esta regla: la usan el mail de "lista para pago", el
 * Excel de pagos, el permiso para confirmar/observar un pago y el frontend, para
 * que nadie reciba un aviso de una OP que no puede pagar, o al revés.
 */
@Injectable()
export class PagadoresOrdenPagoService {
  constructor(
    @Inject(USUARIOS_REPOSITORIO)
    private readonly usuariosRepositorio: IUsuariosRepositorio,
    @Inject(SECTORES_REPOSITORIO)
    private readonly sectoresRepositorio: ISectoresRepositorio,
  ) {}

  async buscarEmailsPagadores(nombreSector: string): Promise<string[]> {
    const pagadores = await this.buscarPagadoresActivos();
    return pagadores
      .filter((pagador) => this.pagaSector(pagador, nombreSector))
      .map((pagador) => pagador.email);
  }

  // null si el sector lo paga Administración: va la copia del sector de siempre.
  obtenerCopiaListaParaPago(nombreSector: string): string[] | null {
    return this.obtenerPagoPropio(nombreSector)?.copiaListaParaPago ?? null;
  }

  async filtrarOrdenesQuePaga<T extends OrdenPagoConSector>(
    usuarioId: string,
    ordenes: T[],
  ): Promise<T[]> {
    const pagador = await this.buscarPagadorActivo(usuarioId);
    if (!pagador) {
      return [];
    }
    return ordenes.filter((orden) =>
      this.pagaSector(pagador, orden.sector.nombre),
    );
  }

  async listarSectoresQuePaga(usuarioId: string): Promise<string[]> {
    const pagador = await this.buscarPagadorActivo(usuarioId);
    if (!pagador) {
      return [];
    }
    const sectores = await this.sectoresRepositorio.buscarTodos();
    return sectores
      .filter((sector) => this.pagaSector(pagador, sector.nombre))
      .map((sector) => sector.id);
  }

  async puedePagar(
    orden: OrdenPagoParaPagar,
    usuarioId: string,
  ): Promise<boolean> {
    const sectoresQuePaga = await this.listarSectoresQuePaga(usuarioId);
    return sectoresQuePaga.includes(orden.sectorId);
  }

  // Se busca entre los PAGOS activos (no por id) para aplicar el mismo criterio
  // que el mail: un usuario sin rol PAGOS o inactivo no paga nada.
  private async buscarPagadorActivo(
    usuarioId: string,
  ): Promise<UsuarioConSector | undefined> {
    const pagadores = await this.buscarPagadoresActivos();
    return pagadores.find((usuario) => usuario.id === usuarioId);
  }

  private buscarPagadoresActivos(): Promise<UsuarioConSector[]> {
    return this.usuariosRepositorio.buscarActivosPorRolConSector(
      RolUsuario.PAGOS,
    );
  }

  private pagaSector(pagador: UsuarioConSector, nombreSector: string): boolean {
    const pagoPropio = this.obtenerPagoPropio(nombreSector);
    if (pagoPropio) {
      const email = normalizarEmail(pagador.email);
      return pagoPropio.pagadores.some((p) => normalizarEmail(p) === email);
    }
    return !pagador.sector || !this.obtenerPagoPropio(pagador.sector.nombre);
  }

  private obtenerPagoPropio(nombreSector: string): PagoPropioSector | null {
    return SECTORES_CON_PAGO_PROPIO[normalizarSector(nombreSector)] ?? null;
  }
}

function normalizarSector(nombreSector: string): string {
  return nombreSector.trim().toUpperCase();
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}
