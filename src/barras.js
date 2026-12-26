// Función B de GS k: el número dice qué código es y cuántos bytes siguen.
const TIPOS = { ean13: 67, ean8: 68, code128: 73 };

/** Dígito de control de EAN: pesos 3 y 1 empezando por la derecha. */
export function digitoEAN(digitos) {
  const suma = [...digitos].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0);
  return String((10 - (suma % 10)) % 10);
}

/**
 * Revisa el código y lo prepara para la impresora.
 * `modulos` es el ancho en barras finas, con el margen en blanco que necesita
 * el lector a cada lado.
 */
export function prepararBarras(contenido, tipo) {
  if (!Object.hasOwn(TIPOS, tipo)) throw new TypeError('`tipo` es ean13, ean8 o code128');
  const texto = String(contenido ?? '').trim();

  if (tipo !== 'code128') {
    const largo = tipo === 'ean13' ? 13 : 8;
    if (!/^\d+$/.test(texto) || (texto.length !== largo && texto.length !== largo - 1)) {
      throw new RangeError(`${tipo} lleva ${largo} números, o ${largo - 1} para calcular el último`);
    }
    const base = texto.slice(0, largo - 1);
    const codigo = base + digitoEAN(base);
    if (texto.length === largo && texto !== codigo) {
      throw new RangeError(`El dígito de control de ${texto} no coincide: debería terminar en ${codigo.at(-1)}`);
    }
    const modulos = tipo === 'ean13' ? 95 + 18 : 67 + 14;
    return { numero: TIPOS[tipo], texto: codigo, datos: [...codigo].map((c) => c.charCodeAt(0)), modulos };
  }

  if (!/^[\x20-\x7e]+$/.test(texto)) throw new RangeError('code128 lleva letras sin tilde, números y signos');
  // Los números de a pares ocupan la mitad (juego C); lo demás va en el juego B.
  const pares = texto.length % 2 === 0 && /^\d+$/.test(texto);
  const datos = pares
    ? [0x7b, 0x43, ...texto.match(/\d\d/g).map(Number)]
    : [0x7b, 0x42, ...[...texto.replaceAll('{', '{{')].map((c) => c.charCodeAt(0))];
  if (datos.length > 255) throw new RangeError('El código es demasiado largo');
  const simbolos = pares ? texto.length / 2 : texto.length;
  // Inicio y control miden 11 módulos cada uno; el final, 13; el margen, 10 por lado.
  return { numero: TIPOS[tipo], texto, datos, modulos: 11 * (simbolos + 2) + 13 + 20 };
}
