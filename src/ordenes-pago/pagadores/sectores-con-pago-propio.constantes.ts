import type { PagoPropioSector } from './interfaces/pagadores-orden-pago.interface';

// La clave es el nombre del sector normalizado (mayúsculas, sin espacios de
// más), igual que en notificaciones/emails-copia-por-sector.ts, para no depender
// de cómo esté escrito en la base. Cambiar esto requiere deploy.
export const SECTORES_CON_PAGO_PROPIO: Record<string, PagoPropioSector> = {
  HELIOTEC: {
    pagadores: ['acosta@segingenieria.com', 'rodriguez@segingenieria.com'],
    copiaListaParaPago: ['garfinkel@segingenieria.com'],
  },
};
