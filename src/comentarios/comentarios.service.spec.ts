import { EstadoOP, RolUsuario } from '../../generated/prisma/enums';
import type { AuditoriaService } from '../auditoria/auditoria.service';
import type { UsuarioAutenticado } from '../comun/interfaces/usuario-autenticado.interface';
import type { IOrdenesCompraRepositorio } from '../ordenes-compra/interfaces/ordenes-compra-repositorio.interface';
import { AprobadorOrdenPagoService } from '../ordenes-pago/aprobacion/aprobador-orden-pago.service';
import type { OrdenesPagoAprobacionService } from '../ordenes-pago/aprobacion/ordenes-pago-aprobacion.service';
import type { IOrdenesPagoRepositorio } from '../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import { ComentariosService } from './comentarios.service';
import type { IComentariosRepositorio } from './interfaces/comentarios-repositorio.interface';

const SECTOR = 'sector-emove';
const OP = {
  id: 'op-1',
  numero: 1,
  sectorId: SECTOR,
  ordenCompraId: null,
  solicitanteId: 'solicitante',
  estado: EstadoOP.PENDIENTE,
};

function usuarioSinRolEncargado(
  sectoresSuplente: string[],
): UsuarioAutenticado {
  return {
    id: 'usuario',
    email: 'usuario@test',
    roles: [RolUsuario.SOLICITANTE],
    sectorId: SECTOR,
    sectoresEncargado: [],
    sectoresSuplente,
  };
}

function crearServicio() {
  const marcarEnConsulta = jest.fn();
  const servicio = new ComentariosService(
    {
      crear: jest.fn().mockResolvedValue({ id: 'comentario-1' }),
    } as unknown as IComentariosRepositorio,
    {
      buscarPorId: jest.fn().mockResolvedValue(OP),
    } as unknown as IOrdenesPagoRepositorio,
    { marcarEnConsulta } as unknown as OrdenesPagoAprobacionService,
    new AprobadorOrdenPagoService({} as IOrdenesCompraRepositorio),
    { registrar: jest.fn() } as unknown as AuditoriaService,
  );
  return { servicio, marcarEnConsulta };
}

describe('ComentariosService: comentar una OP pendiente', () => {
  it('el suplente sin rol ENCARGADO la pasa a EN_CONSULTA', async () => {
    const { servicio, marcarEnConsulta } = crearServicio();
    const suplente = usuarioSinRolEncargado([SECTOR]);

    await servicio.crear(OP.id, { texto: '¿Qué incluye?' }, suplente);

    expect(marcarEnConsulta).toHaveBeenCalledWith(OP.id, suplente);
  });

  it('un solicitante común comenta sin cambiar el estado', async () => {
    const { servicio, marcarEnConsulta } = crearServicio();

    await servicio.crear(
      OP.id,
      { texto: '¿Qué incluye?' },
      usuarioSinRolEncargado([]),
    );

    expect(marcarEnConsulta).not.toHaveBeenCalled();
  });
});
