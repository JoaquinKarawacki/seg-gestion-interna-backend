import type { OrdenPagoExportable } from '../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import { mapearFilaOrdenPago } from './fila-orden-pago';

// OP mínima para el mapeo. El monto imita un Prisma.Decimal (solo se usa
// toNumber), así el test no depende del client de Prisma.
function orden(
  monto: number,
  pagaIva: boolean,
  ivaIncluido = false,
): OrdenPagoExportable {
  return {
    numero: 1,
    fecha: new Date('2026-12-11'),
    estado: 'APROBADO',
    monto: { toNumber: () => monto },
    pagaIva,
    ivaIncluido,
    moneda: 'UYU',
    formaPago: 'DIFERIDO',
    tipo: 'SERVICIO',
    concepto: 'Prueba',
    proveedor: { nombre: 'Proveedor' },
    proyecto: null,
    sector: { nombre: 'Sector' },
    solicitante: { nombre: 'Solicitante' },
    ordenCompra: null,
  } as unknown as OrdenPagoExportable;
}

describe('mapearFilaOrdenPago - monto con IVA', () => {
  it('si paga IVA y el monto es neto, le suma el 22%', () => {
    const fila = mapearFilaOrdenPago(orden(1000, true));
    expect(fila.monto).toBe(1000);
    expect(fila.montoConIva).toBe(1220);
  });

  it('si no paga IVA, el total es el monto', () => {
    expect(mapearFilaOrdenPago(orden(1000, false)).montoConIva).toBe(1000);
  });

  it('si el monto ya incluye IVA, no lo suma dos veces', () => {
    expect(mapearFilaOrdenPago(orden(1220, true, true)).montoConIva).toBe(1220);
  });

  it('redondea el total a centavos', () => {
    expect(mapearFilaOrdenPago(orden(333.33, true)).montoConIva).toBe(406.66);
  });
});
