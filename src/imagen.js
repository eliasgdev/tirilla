// Una térmica solo sabe quemar o no quemar un punto: la imagen se reduce al
// ancho pedido, pasa a grises y se reparte el error (Floyd-Steinberg) para que
// los tonos medios se vean como una trama y no como una mancha.

/** Revisa que tenga la forma de ImageData: { width, height, data } en RGBA. */
export function revisarImagen(imagen) {
  const { width, height, data } = imagen ?? {};
  const entero = (n) => Number.isInteger(n) && n > 0;
  if (!entero(width) || !entero(height) || data?.length !== width * height * 4) {
    throw new TypeError('La imagen debe ser { width, height, data } con 4 bytes por punto (RGBA)');
  }
}

/** Oscuridad de 0 a 255 en el tamaño final, promediando los puntos de origen. */
function reducir({ width, height, data }, ancho, alto) {
  const salida = new Float32Array(ancho * alto);
  for (let y = 0; y < alto; y++) {
    const y0 = Math.floor((y * height) / alto);
    const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * height) / alto));
    for (let x = 0; x < ancho; x++) {
      const x0 = Math.floor((x * width) / ancho);
      const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * width) / ancho));
      let suma = 0;
      for (let j = y0; j < y1; j++) {
        for (let i = x0; i < x1; i++) {
          const p = (j * width + i) * 4;
          const luz = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          // Lo transparente es papel: no se imprime.
          suma += ((255 - luz) * data[p + 3]) / 255;
        }
      }
      // Lo casi negro sale negro y lo casi blanco, blanco: sin esto, un logo gris
      // muy oscuro queda salpicado de puntos blancos.
      const oscuridad = suma / ((y1 - y0) * (x1 - x0));
      salida[y * ancho + x] = Math.min(255, Math.max(0, ((oscuridad - 32) * 255) / 191));
    }
  }
  return salida;
}

/** Imagen RGBA a puntos: 1 se quema, 0 queda en blanco. */
export function aPuntos(imagen, ancho) {
  const alto = Math.max(1, Math.round((imagen.height * ancho) / imagen.width));
  const gris = reducir(imagen, ancho, alto);
  const puntos = new Uint8Array(ancho * alto);
  const sumar = (x, y, v) => {
    if (x >= 0 && x < ancho && y < alto) gris[y * ancho + x] += v;
  };
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const i = y * ancho + x;
      puntos[i] = gris[i] >= 128 ? 1 : 0;
      const error = (gris[i] - puntos[i] * 255) / 16;
      sumar(x + 1, y, error * 7);
      sumar(x - 1, y + 1, error * 3);
      sumar(x, y + 1, error * 5);
      sumar(x + 1, y + 1, error);
    }
  }
  return { ancho, alto, puntos };
}

/** Filas por orden: las impresoras con poca memoria se tragan mal un bloque alto. */
const BANDA = 128;

/** Puntos a órdenes GS v 0, en bandas. */
export function* bytesImagen({ ancho, alto, puntos }) {
  const porFila = Math.ceil(ancho / 8);
  for (let y0 = 0; y0 < alto; y0 += BANDA) {
    const filas = Math.min(BANDA, alto - y0);
    yield* [0x1d, 0x76, 0x30, 0, porFila & 0xff, porFila >> 8, filas & 0xff, filas >> 8];
    for (let y = y0; y < y0 + filas; y++) {
      for (let b = 0; b < porFila; b++) {
        let byte = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = b * 8 + bit;
          if (x < ancho && puntos[y * ancho + x]) byte |= 0x80 >> bit;
        }
        yield byte;
      }
    }
  }
}

/** Los puntos como bloques de texto: cada letra del papel mide 12 × 24. */
export function dibujar({ ancho, alto, puntos }) {
  const lleno = (cx, cy) => {
    let quemados = 0;
    let total = 0;
    for (let y = cy * 12; y < Math.min(alto, cy * 12 + 12); y++) {
      for (let x = cx * 12; x < Math.min(ancho, cx * 12 + 12); x++) {
        quemados += puntos[y * ancho + x];
        total++;
      }
    }
    return total > 0 && quemados * 2 >= total;
  };
  const renglones = [];
  for (let cy = 0; cy * 12 < alto; cy += 2) {
    let r = '';
    for (let cx = 0; cx * 12 < ancho; cx++) r += ' ▀▄█'[+lleno(cx, cy) + 2 * lleno(cx, cy + 1)];
    renglones.push(r);
  }
  return renglones;
}
