/** Parte un texto en renglones sin cortar palabras, salvo las que no caben. */
export function partir(texto, ancho) {
  const renglones = [];
  let actual = '';
  for (let palabra of texto.split(/ +/).filter(Boolean)) {
    if (actual && actual.length + 1 + palabra.length <= ancho) {
      actual += ' ' + palabra;
      continue;
    }
    if (actual) renglones.push(actual);
    while (palabra.length > ancho) {
      renglones.push(palabra.slice(0, ancho));
      palabra = palabra.slice(ancho);
    }
    actual = palabra;
  }
  if (actual || !renglones.length) renglones.push(actual);
  return renglones;
}

/**
 * Texto a la izquierda y valor a la derecha. El valor nunca se parte ni se
 * recorta: si no caben juntos, el texto baja de renglón y, si el valor ocupa
 * casi todo el papel, queda solo en el suyo.
 */
export function fila(izquierda, derecha, ancho) {
  if (!derecha) return partir(izquierda, ancho);
  if (derecha.length > ancho) {
    throw new RangeError(`«${derecha}» no cabe en ${ancho} columnas`);
  }
  const libre = ancho - derecha.length - 1;
  if (libre < Math.min(8, izquierda.length)) {
    return [...partir(izquierda, ancho), derecha.padStart(ancho)];
  }
  const [primero, ...resto] = partir(izquierda, libre);
  return [primero.padEnd(ancho - derecha.length) + derecha, ...resto];
}
