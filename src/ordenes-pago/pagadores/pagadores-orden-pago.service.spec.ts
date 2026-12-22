import type { ISectoresRepositorio } from '../../sectores/interfaces/sectores-repositorio.interface';
import type {
  IUsuariosRepositorio,
  UsuarioConSector,
} from '../../usuarios/interfaces/usuarios-repositorio.interface';
import { PagadoresOrdenPagoService } from './pagadores-orden-pago.service';

function pagador(id: string, nombreSector: string | null): UsuarioConSector {
  return {
    id,
    email: `${id}@segingenieria.com`,
    sector: nombreSector ? { nombre: nombreSector } : null,
  } as UsuarioConSector;
}

const ACOSTA = pagador('acosta', 'HELIOTEC');
const RODRIGUEZ = pagador('rodriguez', 'ADMINISTRACION');
const ALBORNOZ = pagador('albornoz', 'ADMINISTRACION');
const SOTO = pagador('soto', null);
const PAGADORES_ACTIVOS = [ACOSTA, RODRIGUEZ, ALBORNOZ, SOTO];

const SECTORES = [
  { id: 'sector-heliotec', nombre: 'Heliotec' },
  { id: 'sector-ae', nombre: 'AE' },
];

function crearServicio(pagadores = PAGADORES_ACTIVOS) {
  const usuarios = {
    buscarActivosPorRolConSector: jest.fn().mockResolvedValue(pagadores),
  } as unknown as IUsuariosRepositorio;
  const sectores = {
    buscarTodos: jest.fn().mockResolvedValue(SECTORES),
  } as unknown as ISectoresRepositorio;
  return new PagadoresOrdenPagoService(usuarios, sectores);
}

function orden(id: string, nombreSector: string) {
  return { id, sector: { nombre: nombreSector } };
}

describe('PagadoresOrdenPagoService', () => {
  describe('buscarEmailsPagadores', () => {
    it('HELIOTEC: solo sus pagadores (acosta y rodriguez)', async () => {
      await expect(
        crearServicio().buscarEmailsPagadores('HELIOTEC'),
      ).resolves.toEqual([
        'acosta@segingenieria.com',
        'rodriguez@segingenieria.com',
      ]);
    });

    it('sector que paga Administración: todos los PAGOS menos acosta', async () => {
      await expect(
        crearServicio().buscarEmailsPagadores('AE'),
      ).resolves.toEqual([
        'rodriguez@segingenieria.com',
        'albornoz@segingenieria.com',
        'soto@segingenieria.com',
      ]);
    });

    it('ignora mayúsculas y espacios en el nombre del sector', async () => {
      await expect(
        crearServicio().buscarEmailsPagadores(' Heliotec '),
      ).resolves.toEqual([
        'acosta@segingenieria.com',
        'rodriguez@segingenieria.com',
      ]);
    });

    it('un pagador configurado que no es PAGOS activo no recibe', async () => {
      const servicio = crearServicio([RODRIGUEZ, ALBORNOZ]);
      await expect(servicio.buscarEmailsPagadores('HELIOTEC')).resolves.toEqual(
        ['rodriguez@segingenieria.com'],
      );
    });
  });

  describe('obtenerCopiaListaParaPago', () => {
    it('HELIOTEC: garfinkel', () => {
      expect(crearServicio().obtenerCopiaListaParaPago('HELIOTEC')).toEqual([
        'garfinkel@segingenieria.com',
      ]);
    });

    it('sector que paga Administración: null (va la copia del sector)', () => {
      expect(crearServicio().obtenerCopiaListaParaPago('AE')).toBeNull();
    });
  });

  describe('filtrarOrdenesQuePaga', () => {
    const ORDENES = [orden('op-heliotec', 'HELIOTEC'), orden('op-ae', 'AE')];

    async function idsQuePaga(usuarioId: string): Promise<string[]> {
      const ordenes = await crearServicio().filtrarOrdenesQuePaga(
        usuarioId,
        ORDENES,
      );
      return ordenes.map((o) => o.id);
    }

    it('acosta: solo HELIOTEC', async () => {
      await expect(idsQuePaga('acosta')).resolves.toEqual(['op-heliotec']);
    });

    it('rodriguez: todo', async () => {
      await expect(idsQuePaga('rodriguez')).resolves.toEqual([
        'op-heliotec',
        'op-ae',
      ]);
    });

    it('albornoz: todo menos HELIOTEC', async () => {
      await expect(idsQuePaga('albornoz')).resolves.toEqual(['op-ae']);
    });

    it('usuario que no es PAGOS activo: nada', async () => {
      await expect(idsQuePaga('ex-pagos')).resolves.toEqual([]);
    });
  });

  describe('listarSectoresQuePaga y puedePagar', () => {
    it.each([
      ['acosta', ['sector-heliotec']],
      ['rodriguez', ['sector-heliotec', 'sector-ae']],
      ['albornoz', ['sector-ae']],
      ['ex-pagos', []],
    ])('%s', async (usuarioId, esperados) => {
      const servicio = crearServicio();

      await expect(servicio.listarSectoresQuePaga(usuarioId)).resolves.toEqual(
        esperados,
      );
      for (const { id: sectorId } of SECTORES) {
        await expect(
          servicio.puedePagar({ sectorId }, usuarioId),
        ).resolves.toBe(esperados.includes(sectorId));
      }
    });
  });
});
