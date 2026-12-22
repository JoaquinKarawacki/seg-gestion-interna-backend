// Sector que paga sus órdenes de pago por su cuenta, en vez de Administración.
export interface PagoPropioSector {
  // Tienen que tener rol PAGOS y estar activos; si no, se ignoran.
  pagadores: string[];
  // Reemplaza a la copia del sector en el mail de "lista para pago".
  copiaListaParaPago: string[];
}

// Lo mínimo de una OP que hace falta para saber quién la paga.
export interface OrdenPagoConSector {
  sector: { nombre: string };
}

// Una OP sin la relación de sector cargada (la que manejan las transiciones).
export interface OrdenPagoParaPagar {
  sectorId: string;
}
