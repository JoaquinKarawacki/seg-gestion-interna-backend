import { ConflictException } from '@nestjs/common';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { EstadoOP, RolUsuario } from '../../generated/prisma/enums';
import type { IAlmacenamiento } from '../almacenamiento/puertos/almacenamiento.puerto';
import type { AuditoriaService } from '../auditoria/auditoria.service';
import type { UsuarioAutenticado } from '../comun/interfaces/usuario-autenticado.interface';
import type { ICotizacionesRepositorio } from '../cotizaciones/interfaces/cotizaciones-repositorio.interface';
import type { IOrdenesCompraRepositorio } from '../ordenes-compra/interfaces/ordenes-compra-repositorio.interface';
import type { IProyectosRepositorio } from '../proyectos/interfaces/proyectos-repositorio.interface';
import type { AprobadorOrdenPagoService } from './aprobacion/aprobador-orden-pago.service';
import type { IOrdenesPagoRepositorio } from './interfaces/ordenes-pago-repositorio.interface';
import { OrdenesPagoService } from './ordenes-pago.service';
import type { CadenaValidacionOP } from './validaciones/cadena-validacion-op';
import type { ValidarProveedorCoincideCotizacionEslabon } from './validaciones/validar-proveedor-coincide-cotizacion.eslabon';

// ts-jest no resuelve los imports .js del client generado; acá no hace falta.
jest.mock('../../generated/prisma/client', () => ({ Prisma: {} }));

const RUTA_ANTERIOR = 'ordenes-pago/anterior.pdf';
const RUTA_NUEVA = 'ordenes-pago/nueva.pdf';
const FACTURA = {
  buffer: Buffer.from('pdf'),
  originalname: 'nueva.pdf',
} as Express.Multer.File;
const USUARIO: UsuarioAutenticado = {
  id: 'usuario',
  email: 'usuario@test',
  roles: [RolUsuario.SOLICITANTE],
  sectorId: null,
  sectoresEncargado: [],
  sectoresSuplente: [],
};

function crearServicio(estado: EstadoOP, facturaPdfRuta: string | null) {
  const orden = { id: 'op-1', numero: 1, monto: 100, estado, facturaPdfRuta };
  const guardar = jest.fn().mockResolvedValue({ referencia: RUTA_NUEVA });
  const eliminar = jest.fn();
  const actualizar = jest.fn((_id: string, datos: object) =>
    Promise.resolve({ ...orden, ...datos }),
  );
  const servicio = new OrdenesPagoService(
    {
      buscarPorId: jest.fn().mockResolvedValue(orden),
      actualizar,
    } as unknown as IOrdenesPagoRepositorio,
    {} as ICotizacionesRepositorio,
    {} as IProyectosRepositorio,
    {} as IOrdenesCompraRepositorio,
    { guardar, eliminar } as unknown as IAlmacenamiento,
    {} as CadenaValidacionOP,
    {} as ValidarProveedorCoincideCotizacionEslabon,
    { registrar: jest.fn() } as unknown as AuditoriaService,
    {} as EventEmitter2,
    {} as AprobadorOrdenPagoService,
  );
  return { servicio, guardar, eliminar, actualizar };
}

describe('OrdenesPagoService.adjuntarFactura', () => {
  it('OP pagada con factura: la rechaza y no toca ningún archivo', async () => {
    const { servicio, guardar, eliminar, actualizar } = crearServicio(
      EstadoOP.PAGADO,
      RUTA_ANTERIOR,
    );

    await expect(
      servicio.adjuntarFactura('op-1', FACTURA, USUARIO),
    ).rejects.toThrow(ConflictException);
    expect(guardar).not.toHaveBeenCalled();
    expect(eliminar).not.toHaveBeenCalled();
    expect(actualizar).not.toHaveBeenCalled();
  });

  it('OP pagada sin factura: permite adjuntarla', async () => {
    const { servicio, eliminar } = crearServicio(EstadoOP.PAGADO, null);

    const orden = await servicio.adjuntarFactura('op-1', FACTURA, USUARIO);

    expect(orden.facturaPdfRuta).toBe(RUTA_NUEVA);
    expect(eliminar).not.toHaveBeenCalled();
  });

  it('OP no pagada con factura: la reemplaza y borra la anterior', async () => {
    const { servicio, eliminar } = crearServicio(
      EstadoOP.APROBADO,
      RUTA_ANTERIOR,
    );

    const orden = await servicio.adjuntarFactura('op-1', FACTURA, USUARIO);

    expect(orden.facturaPdfRuta).toBe(RUTA_NUEVA);
    expect(eliminar).toHaveBeenCalledWith(RUTA_ANTERIOR);
  });
});
