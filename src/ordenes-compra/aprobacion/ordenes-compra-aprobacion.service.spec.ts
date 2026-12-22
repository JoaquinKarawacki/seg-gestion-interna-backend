import { ForbiddenException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { EstadoOC, RolUsuario } from '../../../generated/prisma/enums';
import type { OrdenCompraModel } from '../../../generated/prisma/models';
import type { AuditoriaService } from '../../auditoria/auditoria.service';
import type { UsuarioAutenticado } from '../../comun/interfaces/usuario-autenticado.interface';
import type { IOrdenesCompraRepositorio } from '../interfaces/ordenes-compra-repositorio.interface';
import { OrdenesCompraAprobacionService } from './ordenes-compra-aprobacion.service';

const SECTOR = 'sector-emove';
const OTRO_SECTOR = 'sector-otro';
const MOTIVO = 'Falta el detalle';
const OC = {
  id: 'oc-1',
  numero: 1,
  sectorId: SECTOR,
  solicitanteId: 'solicitante',
  estado: EstadoOC.PENDIENTE,
  monto: 100,
} as unknown as OrdenCompraModel;

function usuario(extra: Partial<UsuarioAutenticado> = {}): UsuarioAutenticado {
  return {
    id: 'usuario',
    email: 'usuario@test',
    roles: [RolUsuario.SOLICITANTE],
    sectorId: SECTOR,
    sectoresEncargado: [],
    sectoresSuplente: [],
    ...extra,
  };
}

function crearServicio() {
  const cambiarEstado = jest.fn(
    (_id: string, _anterior: EstadoOC, estado: EstadoOC) =>
      Promise.resolve({ ...OC, estado }),
  );
  const repo = {
    buscarPorId: jest.fn().mockResolvedValue(OC),
    cambiarEstado,
  } as unknown as IOrdenesCompraRepositorio;
  const servicio = new OrdenesCompraAprobacionService(
    repo,
    { emit: jest.fn() } as unknown as EventEmitter2,
    { registrar: jest.fn() } as unknown as AuditoriaService,
  );
  return { servicio, cambiarEstado };
}

describe('OrdenesCompraAprobacionService: quién aprueba o rechaza', () => {
  it.each([
    ['suplente sin rol ENCARGADO', usuario({ sectoresSuplente: [SECTOR] })],
    [
      'encargado del sector',
      usuario({ roles: [RolUsuario.ENCARGADO], sectoresEncargado: [SECTOR] }),
    ],
  ])('%s puede', async (_caso, quien) => {
    const { servicio } = crearServicio();

    const aprobada = await servicio.aprobar(OC.id, quien);
    const rechazada = await servicio.rechazar(OC.id, quien, MOTIVO);

    expect(aprobada.estado).toBe(EstadoOC.APROBADO);
    expect(rechazada.estado).toBe(EstadoOC.RECHAZADO);
  });

  it.each([
    ['solicitante común del mismo sector', usuario()],
    ['suplente de otro sector', usuario({ sectoresSuplente: [OTRO_SECTOR] })],
    [
      'encargado de otro sector',
      usuario({
        roles: [RolUsuario.ENCARGADO],
        sectoresEncargado: [OTRO_SECTOR],
      }),
    ],
    [
      'usuario con el sector asignado pero sin rol ENCARGADO',
      usuario({ sectoresEncargado: [SECTOR] }),
    ],
  ])('%s NO puede y la orden no cambia', async (_caso, quien) => {
    const { servicio, cambiarEstado } = crearServicio();

    await expect(servicio.aprobar(OC.id, quien)).rejects.toThrow(
      ForbiddenException,
    );
    await expect(servicio.rechazar(OC.id, quien, MOTIVO)).rejects.toThrow(
      ForbiddenException,
    );
    expect(cambiarEstado).not.toHaveBeenCalled();
  });

  it('el suplente no puede anular', async () => {
    const { servicio, cambiarEstado } = crearServicio();
    const suplente = usuario({ sectoresSuplente: [SECTOR] });

    await expect(servicio.anular(OC.id, suplente, MOTIVO)).rejects.toThrow(
      ForbiddenException,
    );
    expect(cambiarEstado).not.toHaveBeenCalled();
  });
});
