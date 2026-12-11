import type { OrdenCompraExportable } from '../ordenes-compra/interfaces/ordenes-compra-repositorio.interface';
import { mapearFilaCompra } from './fila-compra';

// OC mínima para el mapeo. El monto imita un Prisma.Decimal (solo se usa
// toNumber), así el test no depende del client de Prisma.
function orden(
  monto: number,
  pagaIva: boolean,
  ivaIncluido = false,
): OrdenCompraExportable {
  return {
    numero: 1,
    categoria: 'INTERNO_SEG',
    estado: 'APROBADO',
    monto: { toNumber: () => monto },
    pagaIva,
    ivaIncluido,
    moneda: 'UYU',
    proveedor: { nombre: 'Proveedor' },
    proyecto: null,
    sector: { nombre: 'Sector' },
  } as unknown as OrdenCompraExportable;
}

describe('mapearFilaCompra - monto con IVA', () => {
  it('si paga IVA y el monto es neto, le suma el 22%', () => {
    const fila = mapearFilaCompra(orden(1000, true));
    expect(fila.monto).toBe(1000);
    expect(fila.montoConIva).toBe(1220);
    expect(fila.pagaIva).toBe('Sí');
  });

  it('si no paga IVA, el total es el monto', () => {
    const fila = mapearFilaCompra(orden(1000, false));
    expect(fila.montoConIva).toBe(1000);
    expect(fila.pagaIva).toBe('No');
  });

  it('si el monto ya incluye IVA, no lo suma dos veces', () => {
    expect(mapearFilaCompra(orden(1220, true, true)).montoConIva).toBe(1220);
  });

  it('redondea el total a centavos', () => {
    expect(mapearFilaCompra(orden(333.33, true)).montoConIva).toBe(406.66);
  });
});
