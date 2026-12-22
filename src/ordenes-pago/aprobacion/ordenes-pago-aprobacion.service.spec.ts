import { ForbiddenException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { EstadoOP, RolUsuario } from '../../../generated/prisma/enums';
import type { OrdenPagoModel } from '../../../generated/prisma/models';
import type { AuditoriaService } from '../../auditoria/auditoria.service';
import type { UsuarioAutenticado } from '../../comun/interfaces/usuario-autenticado.interface';
import type { IOrdenesPagoRepositorio } from '../interfaces/ordenes-pago-repositorio.interface';
import type { PagadoresOrdenPagoService } from '../pagadores/pagadores-orden-pago.service';
import type { AprobadorOrdenPagoService } from './aprobador-orden-pago.service';
import { OrdenesPagoAprobacionService } from './ordenes-pago-aprobacion.service';

const MOTIVO = 'Cuenta incorrecta';
const PAGADOR: UsuarioAutenticado = {
  id: 'pagador',
  email: 'pagador@test',
  roles: [RolUsuario.PAGOS],
  sectorId: null,
  sectoresEncargado: [],
  sectoresSuplente: [],
};

function crearServicio(estadoInicial: EstadoOP, puedePagar: boolean) {
  const orden = {
    id: 'op-1',
    numero: 1,
    sectorId: 'sector-heliotec',
    estado: estadoInicial,
    monto: 100,
  } as unknown as OrdenPagoModel;
  const cambiarEstado = jest.fn(
    (_id: string, _anterior: EstadoOP, estado: EstadoOP) =>
      Promise.resolve({ ...orden, estado }),
  );
  const emit = jest.fn();
  const servicio = new OrdenesPagoAprobacionService(
    {
      buscarPorId: jest.fn().mockResolvedValue(orden),
      cambiarEstado,
    } as unknown as IOrdenesPagoRepositorio,
    { emit } as unknown as EventEmitter2,
    { registrar: jest.fn() } as unknown as AuditoriaService,
    {} as AprobadorOrdenPagoService,
    {
      puedePagar: jest.fn().mockResolvedValue(puedePagar),
    } as unknown as PagadoresOrdenPagoService,
  );
  return { servicio, cambiarEstado, emit };
}

type Accion = (
  servicio: OrdenesPagoAprobacionService,
) => Promise<{ estado: EstadoOP }>;

const ACCIONES: [string, EstadoOP, EstadoOP, Accion][] = [
  [
    'confirmar el pago',
    EstadoOP.APROBADO,
    EstadoOP.PAGADO,
    (servicio) => servicio.confirmarPago('op-1', PAGADOR),
  ],
  [
    'observar el pago',
    EstadoOP.APROBADO,
    EstadoOP.PAGO_OBSERVADO,
    (servicio) => servicio.observarPago('op-1', PAGADOR, MOTIVO),
  ],
  [
    'resolver la observación',
    EstadoOP.PAGO_OBSERVADO,
    EstadoOP.APROBADO,
    (servicio) => servicio.resolverObservacion('op-1', PAGADOR),
  ],
];

describe('OrdenesPagoAprobacionService: acciones de pago', () => {
  it.each(ACCIONES)(
    'quien paga el sector puede %s',
    async (_nombre, desde, hacia, accion) => {
      const { servicio } = crearServicio(desde, true);
      const resultado = await accion(servicio);
      expect(resultado.estado).toBe(hacia);
    },
  );

  it.each(ACCIONES)(
    'quien no paga el sector NO puede %s: ni cambia la orden ni avisa',
    async (_nombre, desde, _hacia, accion) => {
      const { servicio, cambiarEstado, emit } = crearServicio(desde, false);
      await expect(accion(servicio)).rejects.toThrow(ForbiddenException);
      expect(cambiarEstado).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalled();
    },
  );
});
