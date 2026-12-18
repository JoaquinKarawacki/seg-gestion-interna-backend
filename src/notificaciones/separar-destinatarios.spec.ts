import { separarDestinatarios } from './separar-destinatarios';

describe('separarDestinatarios', () => {
  it('deja Para y copia separados', () => {
    expect(separarDestinatarios(['a@x'], ['b@x', 'c@x'])).toEqual({
      para: ['a@x'],
      copia: ['b@x', 'c@x'],
    });
  });

  it('quien está en Para no se repite en copia (sin importar mayúsculas)', () => {
    expect(
      separarDestinatarios(['rodriguez@x'], ['Rodriguez@X', 'b@x']),
    ).toEqual({ para: ['rodriguez@x'], copia: ['b@x'] });
  });

  it('saca repetidos dentro de cada lista', () => {
    expect(separarDestinatarios(['a@x', 'A@x'], ['b@x', 'b@x'])).toEqual({
      para: ['a@x'],
      copia: ['b@x'],
    });
  });

  it('sin nadie en Para, la copia pasa a Para', () => {
    expect(separarDestinatarios([], ['b@x', 'c@x'])).toEqual({
      para: ['b@x', 'c@x'],
      copia: [],
    });
  });

  it('sin nadie en ningún lado, queda vacío', () => {
    expect(separarDestinatarios([], [])).toEqual({ para: [], copia: [] });
  });
});
