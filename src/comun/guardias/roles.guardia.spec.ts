import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolUsuario } from '../../../generated/prisma/enums';
import { OrdenesCompraAprobacionController } from '../../ordenes-compra/aprobacion/ordenes-compra-aprobacion.controller';
import { OrdenesPagoAprobacionController } from '../../ordenes-pago/aprobacion/ordenes-pago-aprobacion.controller';
import { RolesGuardia } from './roles.guardia';

type Controlador =
  | typeof OrdenesCompraAprobacionController
  | typeof OrdenesPagoAprobacionController;

function pasaElGuard(controlador: Controlador, metodo: string): boolean {
  const manejador = Object.getOwnPropertyDescriptor(
    controlador.prototype,
    metodo,
  )?.value as () => unknown;
  const contexto = {
    getHandler: () => manejador,
    getClass: () => controlador,
    switchToHttp: () => ({
      getRequest: () => ({ user: { roles: [RolUsuario.SOLICITANTE] } }),
    }),
  } as unknown as ExecutionContext;
  return new RolesGuardia(new Reflector()).canActivate(contexto);
}

// El suplente puede no tener rol ENCARGADO: si alguien vuelve a poner @Roles en
// aprobar/rechazar, recibe 403 antes de que el service mire sus sectores.
describe('RolesGuardia en los endpoints de aprobación, sin rol ENCARGADO', () => {
  it.each([
    ['OC', OrdenesCompraAprobacionController],
    ['OP', OrdenesPagoAprobacionController],
  ])('%s: deja llegar al service en aprobar y rechazar', (_tipo, control) => {
    expect(pasaElGuard(control, 'aprobar')).toBe(true);
    expect(pasaElGuard(control, 'rechazar')).toBe(true);
  });

  it.each([
    ['OC anular', OrdenesCompraAprobacionController, 'anular'],
    ['OP anular', OrdenesPagoAprobacionController, 'anular'],
    ['OP confirmarPago', OrdenesPagoAprobacionController, 'confirmarPago'],
  ])('%s: sigue bloqueado', (_caso, control, metodo) => {
    expect(() => pasaElGuard(control, metodo)).toThrow(ForbiddenException);
  });
});
