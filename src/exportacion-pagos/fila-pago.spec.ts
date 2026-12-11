import type { OrdenPagoParaPago } from '../ordenes-pago/interfaces/ordenes-pago-repositorio.interface';
import { mapearFilaPago } from './fila-pago';

// OP mínima para el mapeo. El monto imita un Prisma.Decimal (solo se usa
// toNumber), así el test no depende del client de Prisma.
function orden(
  monto: number,
  pagaIva: boolean,
  ivaIncluido = false,
): OrdenPagoParaPago {
  return {
    numero: 1,
    fecha: new Date('2026-12-11'),
    monto: { toNumber: () => monto },
    pagaIva,
    ivaIncluido,
    moneda: 'UYU',
    formaPago: 'DIFERIDO',
    tipo: 'SERVICIO',
    concepto: 'Prueba',
    proveedor: {
      nombre: 'Proveedor',
      rut: '123',
      banco: 'BROU',
      tipoCuenta: 'CAJA_AHORRO',
      numeroCuentaPesos: '001',
      numeroCuentaDolares: null,
    },
    proyecto: null,
    sector: { nombre: 'Sector' },
    solicitante: { nombre: 'Solicitante' },
    ordenCompra: null,
    historialEstados: [],
  } as unknown as OrdenPagoParaPago;
}

describe('mapearFilaPago - monto con IVA', () => {
  it('si paga IVA y el monto es neto, le suma el 22%', () => {
    const fila = mapearFilaPago(orden(1000, true));
    expect(fila.monto).toBe(1000);
    expect(fila.montoConIva).toBe(1220);
    expect(fila.pagaIva).toBe('Sí');
  });

  it('si no paga IVA, el total es el monto', () => {
    const fila = mapearFilaPago(orden(1000, false));
    expect(fila.montoConIva).toBe(1000);
    expect(fila.pagaIva).toBe('No');
  });

  it('si el monto ya incluye IVA, no lo suma dos veces', () => {
    expect(mapearFilaPago(orden(1220, true, true)).montoConIva).toBe(1220);
  });

  it('redondea el total a centavos', () => {
    expect(mapearFilaPago(orden(333.33, true)).montoConIva).toBe(406.66);
  });
});
