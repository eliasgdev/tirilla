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

// Anchos de barra y espacio, alternados, de cada símbolo de Code 128. Los tres
// últimos son los inicios A, B y C.
const CODE128 = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 ' +
  '112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 ' +
  '311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 ' +
  '112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 ' +
  '313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 ' +
  '122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 ' +
  '124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 ' +
  '114311 411113 411311 113141 114131 311141 411131 211412 211214 211232'
).split(' ');
const FIN128 = '2331112';

// Los números de EAN en el juego L; el R es su negativo y el G, el R al revés.
const EAN_L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
// El primer número de EAN-13 no se dibuja: se lee en qué juego van los seis siguientes.
const EAN_JUEGOS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** El código como barras finas: 1 negra, 0 blanca, sin el margen. */
export function dibujarBarras({ numero, texto, datos }) {
  const bits = numero === TIPOS.code128 ? dibujar128(datos) : dibujarEAN(texto);
  return [...bits].map(Number);
}

function dibujar128([, juego, ...datos]) {
  const simbolos = juego === 0x43 ? datos : [];
  if (juego === 0x42) {
    for (let i = 0; i < datos.length; i++) {
      simbolos.push(datos[i] - 32);
      if (datos[i] === 0x7b) i++; // la llave va doble en la orden y una vez en el papel
    }
  }
  const inicio = juego === 0x43 ? 105 : 104;
  const control = simbolos.reduce((s, v, i) => s + v * (i + 1), inicio) % 103;
  return [inicio, ...simbolos, control]
    .map((v) => CODE128[v])
    .concat(FIN128)
    .map((anchos) => [...anchos].map((a, i) => String((i + 1) % 2).repeat(Number(a))).join(''))
    .join('');
}

function dibujarEAN(texto) {
  const negativo = (s) => s.replace(/[01]/g, (b) => 1 - b);
  const juegos = { L: (d) => EAN_L[d], R: (d) => negativo(EAN_L[d]), G: (d) => [...negativo(EAN_L[d])].reverse().join('') };
  const es13 = texto.length === 13;
  const cuerpo = es13 ? texto.slice(1) : texto;
  const mitad = cuerpo.length / 2;
  const orden = es13 ? EAN_JUEGOS[texto[0]] : 'LLLL';
  const izquierda = [...cuerpo.slice(0, mitad)].map((d, i) => juegos[orden[i]](d)).join('');
  const derecha = [...cuerpo.slice(mitad)].map(juegos.R).join('');
  return `101${izquierda}01010${derecha}101`;
}
