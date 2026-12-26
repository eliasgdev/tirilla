import { inflateSync } from 'node:zlib';

const FIRMA = [137, 80, 78, 71, 13, 10, 26, 10];
const CANALES = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const MAXIMO = 4096;

/**
 * Lee un PNG y lo entrega como ImageData. Cubre los que salen de un programa
 * de diseño: gris, color o paleta, con o sin transparencia, hasta 8 bits.
 */
export function leerPNG(archivo) {
  const b = Buffer.from(archivo.buffer ?? archivo, archivo.byteOffset, archivo.byteLength);
  if (!FIRMA.every((v, i) => b[i] === v)) throw new TypeError('El archivo no es un PNG');

  let cabecera;
  let paleta;
  let alfa;
  const partes = [];
  for (let p = 8; p + 12 <= b.length; ) {
    const largo = b.readUInt32BE(p);
    const tipo = b.toString('latin1', p + 4, p + 8);
    const datos = b.subarray(p + 8, p + 8 + largo);
    if (tipo === 'IHDR') cabecera = datos;
    else if (tipo === 'PLTE') paleta = datos;
    else if (tipo === 'tRNS') alfa = datos;
    else if (tipo === 'IDAT') partes.push(datos);
    else if (tipo === 'IEND') break;
    p += largo + 12;
  }
  if (cabecera?.length !== 13 || !partes.length) throw new TypeError('El PNG está incompleto');

  const width = cabecera.readUInt32BE(0);
  const height = cabecera.readUInt32BE(4);
  const bits = cabecera[8];
  const color = cabecera[9];
  if (!width || !height || width > MAXIMO || height > MAXIMO) throw new RangeError(`El PNG mide más de ${MAXIMO} puntos por lado`);
  if (!(color in CANALES) || bits > 8) throw new TypeError('PNG de 16 bits: guárdalo en 8 bits');
  if (cabecera[12]) throw new TypeError('PNG entrelazado: guárdalo sin entrelazar');
  if (color === 3 && !paleta) throw new TypeError('El PNG está incompleto');

  const canales = CANALES[color];
  const porFila = Math.ceil((width * canales * bits) / 8);
  let crudo;
  try {
    crudo = inflateSync(Buffer.concat(partes), { maxOutputLength: (porFila + 1) * height });
  } catch (causa) {
    throw new TypeError('El PNG está incompleto o dañado', { cause: causa });
  }
  if (crudo.length < (porFila + 1) * height) throw new TypeError('El PNG está incompleto');
  const filas = quitarFiltros(crudo, porFila, height, Math.max(1, (canales * bits) >> 3));

  const data = new Uint8ClampedArray(width * height * 4);
  const tope = (1 << bits) - 1;
  // Un solo color puede estar marcado como transparente.
  const clave = alfa && color !== 3 ? Array.from({ length: canales }, (_, i) => alfa.readUInt16BE(i * 2)) : null;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const valor = (c) => {
        const n = x * canales + c;
        if (bits === 8) return filas[y * porFila + n];
        return (filas[y * porFila + ((n * bits) >> 3)] >> (8 - bits - ((n * bits) & 7))) & tope;
      };
      const v = Array.from({ length: canales }, (_, c) => valor(c));
      let rgba;
      if (color === 3) rgba = [...paleta.subarray(v[0] * 3, v[0] * 3 + 3), alfa?.[v[0]] ?? 255];
      else {
        const e = v.map((n) => (n * 255) / tope);
        const a = clave?.every((k, i) => k === v[i]) ? 0 : 255;
        rgba = canales <= 2 ? [e[0], e[0], e[0], e[1] ?? a] : [e[0], e[1], e[2], e[3] ?? a];
      }
      data.set(rgba, (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

function quitarFiltros(crudo, porFila, alto, paso) {
  const salida = new Uint8Array(porFila * alto);
  for (let y = 0; y < alto; y++) {
    const filtro = crudo[y * (porFila + 1)];
    if (filtro > 4) throw new TypeError('El PNG está dañado');
    for (let i = 0; i < porFila; i++) {
      const o = y * porFila + i;
      const izq = i >= paso ? salida[o - paso] : 0;
      const arr = y ? salida[o - porFila] : 0;
      const esq = y && i >= paso ? salida[o - porFila - paso] : 0;
      const suma = [0, izq, arr, (izq + arr) >> 1, paeth(izq, arr, esq)][filtro];
      salida[o] = crudo[y * (porFila + 1) + 1 + i] + suma;
    }
  }
  return salida;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}
