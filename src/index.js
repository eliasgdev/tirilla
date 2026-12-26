import { codificar, limpiar } from './codificacion.js';
import { fila, partir } from './columnas.js';

const ESC = 0x1b;
const GS = 0x1d;
const ALINEACION = { izquierda: 0, centro: 1, derecha: 2 };
const CORRECCION = { L: 48, M: 49, Q: 50, H: 51 };

/** Columnas de la letra normal en cada ancho de papel. */
export const COLUMNAS = { 58: 32, 80: 48 };

export class Tirilla {
  #pasos = [];
  #columnas;
  #paginaCodigos;

  /**
   * @param {object} [opciones]
   * @param {58|80} [opciones.papel=80] ancho del rollo en milímetros
   * @param {number} [opciones.columnas] si tu impresora usa otro número
   * @param {number} [opciones.paginaCodigos=19] número de la tabla CP858 en tu impresora
   */
  constructor({ papel = 80, columnas, paginaCodigos = 19 } = {}) {
    this.#columnas = columnas ?? COLUMNAS[papel];
    if (!Number.isInteger(this.#columnas) || this.#columnas < 16) {
      throw new RangeError('El papel es de 58 u 80 mm; para otro ancho pasa `columnas` (16 o más)');
    }
    if (!Number.isInteger(paginaCodigos) || paginaCodigos < 0 || paginaCodigos > 255) {
      throw new RangeError('`paginaCodigos` va de 0 a 255');
    }
    this.#paginaCodigos = paginaCodigos;
  }

  get columnas() {
    return this.#columnas;
  }

  /** Un renglón o párrafo. Con `grande`, la letra ocupa el doble. */
  texto(contenido, { alinear = 'izquierda', negrita = false, grande = false } = {}) {
    if (!(alinear in ALINEACION)) throw new TypeError('`alinear` es izquierda, centro o derecha');
    const ancho = grande ? Math.floor(this.#columnas / 2) : this.#columnas;
    const renglones = String(contenido ?? '')
      .split(/\r?\n/)
      .flatMap((r) => partir(limpiar(r), ancho));
    this.#pasos.push({ tipo: 'texto', renglones, alinear, negrita, grande });
    return this;
  }

  titulo(contenido) {
    return this.texto(contenido, { alinear: 'centro', negrita: true, grande: true });
  }

  centro(contenido) {
    return this.texto(contenido, { alinear: 'centro' });
  }

  /** Descripción a la izquierda y valor a la derecha. */
  fila(izquierda, derecha, { negrita = false } = {}) {
    const renglones = fila(limpiar(izquierda), limpiar(derecha), this.#columnas);
    this.#pasos.push({ tipo: 'texto', renglones, alinear: 'izquierda', negrita, grande: false });
    return this;
  }

  separador(caracter = '-') {
    const [letra = '-'] = limpiar(caracter);
    return this.texto(letra.repeat(this.#columnas));
  }

  espacio(renglones = 1) {
    for (let i = 0; i < renglones; i++) this.texto('');
    return this;
  }

  /** QR dibujado por la impresora. `tamano` son los puntos de cada cuadro (1 a 16). */
  qr(contenido, { tamano = 6, correccion = 'M' } = {}) {
    const datos = new TextEncoder().encode(String(contenido ?? ''));
    if (!datos.length || datos.length > 2331) throw new RangeError('El QR lleva entre 1 y 2331 bytes');
    if (!Number.isInteger(tamano) || tamano < 1 || tamano > 16) throw new RangeError('`tamano` va de 1 a 16');
    if (!(correccion in CORRECCION)) throw new TypeError('`correccion` es L, M, Q o H');
    this.#pasos.push({ tipo: 'qr', contenido: String(contenido), datos, tamano, correccion });
    return this;
  }

  /** Corta el papel, después de avanzar lo que hay entre el cabezal y la cuchilla. */
  cortar() {
    this.#pasos.push({ tipo: 'cortar' });
    return this;
  }

  /** Abre el cajón de dinero conectado a la impresora. */
  abrirCajon() {
    this.#pasos.push({ tipo: 'cajon' });
    return this;
  }

  /** Los bytes ESC/POS que se mandan a la impresora. */
  bytes() {
    // ESC @ reinicia (borra la negrita o el tamaño que dejó otro recibo).
    const salida = [ESC, 0x40, ESC, 0x74, this.#paginaCodigos];
    for (const paso of this.#pasos) {
      switch (paso.tipo) {
        case 'texto':
          salida.push(ESC, 0x61, ALINEACION[paso.alinear], ESC, 0x45, +paso.negrita, GS, 0x21, paso.grande ? 0x11 : 0);
          for (const r of paso.renglones) salida.push(...codificar(r), 0x0a);
          break;
        case 'qr':
          salida.push(ESC, 0x61, 1, ...bytesQR(paso), 0x0a);
          break;
        case 'cortar':
          salida.push(GS, 0x56, 66, 0);
          break;
        case 'cajon':
          salida.push(ESC, 0x70, 0, 25, 250);
          break;
      }
    }
    return Uint8Array.from(salida);
  }

  /** Cómo va a quedar, en texto: para la terminal, las pruebas o la pantalla. */
  vistaPrevia() {
    const n = this.#columnas;
    const poner = (t, alinear) =>
      alinear === 'centro' ? ' '.repeat(Math.floor((n - t.length) / 2)) + t : alinear === 'derecha' ? t.padStart(n) : t;
    const renglones = this.#pasos.flatMap((p) => {
      if (p.tipo === 'texto') return p.renglones.map((r) => poner(p.grande ? [...r].join(' ') : r, p.alinear));
      if (p.tipo === 'qr') return partir(limpiar(`[QR: ${p.contenido}]`), n).map((r) => poner(r, 'centro'));
      return p.tipo === 'cortar' ? ['- '.repeat(n / 2)] : [];
    });
    return renglones.map((r) => r.trimEnd()).join('\n') + '\n';
  }
}

export function tirilla(opciones) {
  return new Tirilla(opciones);
}

function bytesQR({ datos, tamano, correccion }) {
  const largo = datos.length + 3;
  const orden = (...b) => [GS, 0x28, 0x6b, ...b];
  return [
    ...orden(4, 0, 49, 65, 50, 0), // modelo 2, el que leen los celulares
    ...orden(3, 0, 49, 67, tamano),
    ...orden(3, 0, 49, 69, CORRECCION[correccion]),
    ...orden(largo & 0xff, largo >> 8, 49, 80, 48),
    ...datos,
    ...orden(3, 0, 49, 81, 48),
  ];
}

/** Pesos sin decimales y con punto de miles: 12500 → «$12.500». */
export function pesos(valor) {
  if (!Number.isFinite(valor)) throw new TypeError('`pesos` espera un número');
  const entero = Math.round(Math.abs(valor));
  const signo = valor < 0 && entero > 0 ? '-' : '';
  return `${signo}$${String(entero).replace(/\B(?=(\d{3})+$)/g, '.')}`;
}
