export interface DestinatariosCorreo {
  para: string[];
  copia: string[];
}

// Quien ya está en Para no se repite en copia. Si no queda nadie en Para, la
// copia pasa a Para para que el aviso no se pierda (antes de separar Para y CC
// iban todos juntos en Para, así que nadie deja de recibir un mail que recibía).
export function separarDestinatarios(
  para: string[],
  copia: string[],
): DestinatariosCorreo {
  const paraSinRepetidos = sinRepetidos(para);
  const enPara = new Set(paraSinRepetidos.map(normalizarEmail));
  const copiaSinRepetidos = sinRepetidos(copia).filter(
    (email) => !enPara.has(normalizarEmail(email)),
  );

  if (paraSinRepetidos.length === 0) {
    return { para: copiaSinRepetidos, copia: [] };
  }
  return { para: paraSinRepetidos, copia: copiaSinRepetidos };
}

function sinRepetidos(emails: string[]): string[] {
  const vistos = new Set<string>();
  return emails.filter((email) => {
    const normalizado = normalizarEmail(email);
    if (vistos.has(normalizado)) {
      return false;
    }
    vistos.add(normalizado);
    return true;
  });
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}
