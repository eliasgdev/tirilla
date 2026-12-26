import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { tirilla } from '../src/index.js';
import { digitoEAN } from '../src/barras.js';
import { aPuntos } from '../src/imagen.js';
import { leerPNG } from '../src/png.js';

const contiene = (bytes, ...parte) => Buffer.from(bytes).includes(Buffer.from(parte));
const lisa = (width, height, rgba) => ({
  width,
  height,
  data: Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => rgba[i % 4]),
});

function png({ ancho, alto, bits = 8, color, filas, extra = [], entrelazado = 0 }) {
  const parte = (tipo, datos) => {
    const b = Buffer.alloc(datos.length + 12);
    b.writeUInt32BE(datos.length, 0);
    b.write(tipo, 4, 'latin1');
    Buffer.from(datos).copy(b, 8);
    return b;
  };
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(ancho, 0);
  cabecera.writeUInt32BE(alto, 4);
  cabecera.set([bits, color, 0, 0, entrelazado], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    parte('IHDR', cabecera),
    ...extra.map(([t, d]) => parte(t, d)),
    parte('IDAT', deflateSync(Buffer.from(filas.flat()))),
    parte('IEND', []),
  ]);
}

test('una imagen negra quema todos los puntos y una transparente ninguno', () => {
  assert.ok(aPuntos(lisa(10, 10, [0, 0, 0, 255]), 16).puntos.every((p) => p === 1));
  assert.ok(aPuntos(lisa(10, 10, [0, 0, 0, 0]), 16).puntos.every((p) => p === 0));
  assert.ok(aPuntos(lisa(10, 10, [255, 255, 255, 255]), 16).puntos.every((p) => p === 0));
});

test('un logo casi negro sale sólido y un fondo casi blanco queda limpio', () => {
  assert.ok(aPuntos(lisa(32, 32, [30, 30, 30, 255]), 32).puntos.every((p) => p === 1));
  assert.ok(aPuntos(lisa(32, 32, [235, 235, 235, 255]), 32).puntos.every((p) => p === 0));
});

test('un gris medio queda como trama, con la mitad de los puntos', () => {
  const { puntos } = aPuntos(lisa(64, 64, [128, 128, 128, 255]), 64);
  const quemados = puntos.reduce((a, b) => a + b) / puntos.length;
  assert.ok(Math.abs(quemados - 0.5) < 0.03, String(quemados));
});

test('el logo guarda la proporción y rellena la fila hasta completar el byte', () => {
  const b = Buffer.from(tirilla().logo(lisa(20, 10, [0, 0, 0, 255]), { ancho: 20 }).bytes());
  const i = b.indexOf(Buffer.from([0x1d, 0x76, 0x30, 0]));
  assert.deepEqual([...b.subarray(i + 4, i + 11)], [3, 0, 10, 0, 0xff, 0xff, 0xf0]);
  assert.equal(b.length, i + 8 + 3 * 10);
});

test('un logo alto se manda en bandas de 128 filas', () => {
  const b = Buffer.from(tirilla().logo(lisa(8, 300, [0, 0, 0, 255]), { ancho: 8 }).bytes());
  const altos = [];
  for (let i = b.indexOf('\x1dv0'); i >= 0; i = b.indexOf('\x1dv0', i + 1)) altos.push(b.readUInt16LE(i + 6));
  assert.deepEqual(altos, [128, 128, 44]);
});

test('el logo no puede salirse del papel ni llegar con otra forma', () => {
  assert.throws(() => tirilla({ papel: 58 }).logo(lisa(8, 8, [0, 0, 0, 255]), { ancho: 400 }), /384/);
  assert.throws(() => tirilla().logo({ width: 2, height: 2, data: new Uint8Array(3) }), TypeError);
  assert.throws(() => tirilla().logo('logo.png'), TypeError);
});

test('lee PNG de paleta de 1 bit, gris con transparencia y color con filtros', () => {
  const paleta = png({ ancho: 3, alto: 1, bits: 1, color: 3, filas: [[0, 0b01000000]], extra: [['PLTE', [255, 0, 0, 0, 0, 255]], ['tRNS', [128]]] });
  assert.deepEqual([...leerPNG(paleta).data], [255, 0, 0, 128, 0, 0, 255, 255, 255, 0, 0, 128]);
  const gris = png({ ancho: 1, alto: 1, color: 4, filas: [[0, 90, 40]] });
  assert.deepEqual([...leerPNG(gris).data], [90, 90, 90, 40]);
  const color = png({ ancho: 2, alto: 2, color: 2, filas: [[1, 10, 20, 30, 1, 1, 1], [2, 5, 5, 5, 5, 5, 5]] });
  assert.deepEqual([...leerPNG(color).data], [10, 20, 30, 255, 11, 21, 31, 255, 15, 25, 35, 255, 16, 26, 36, 255]);
});

test('un PNG que no se puede leer explica por qué', () => {
  assert.throws(() => leerPNG(Buffer.from('hola')), /no es un PNG/);
  assert.throws(() => leerPNG(png({ ancho: 1, alto: 1, color: 0, filas: [[0, 0]], entrelazado: 1 })), /entrelazado/);
  assert.throws(() => leerPNG(png({ ancho: 1, alto: 1, bits: 16, color: 0, filas: [[0, 0, 0]] })), /16 bits/);
  assert.throws(() => leerPNG(png({ ancho: 9999, alto: 1, color: 0, filas: [[0, 0]] })), /4096/);
  assert.throws(() => leerPNG(png({ ancho: 1, alto: 5, color: 0, filas: [[0, 0]] })), /incompleto/);
  assert.throws(() => leerPNG(readFileSync('ejemplos/logo.png').subarray(0, 60)), /incompleto/);
});

test('EAN calcula el dígito de control y rechaza uno equivocado', () => {
  assert.equal(digitoEAN('400638133393'), '1');
  assert.equal(digitoEAN('9638507'), '4');
  const b = tirilla().barras('400638133393', { tipo: 'ean13' }).bytes();
  assert.ok(contiene(b, 0x1d, 0x6b, 67, 13, ...Buffer.from('4006381333931')));
  assert.ok(contiene(tirilla().barras('96385074', { tipo: 'ean8' }).bytes(), 0x1d, 0x6b, 68, 8));
  assert.throws(() => tirilla().barras('4006381333932', { tipo: 'ean13' }), /debería terminar en 1/);
  assert.throws(() => tirilla().barras('12345', { tipo: 'ean13' }), RangeError);
});

test('code128 junta los números de a dos y escapa la llave', () => {
  assert.ok(contiene(tirilla().barras('00123456').bytes(), 0x1d, 0x6b, 73, 6, 0x7b, 0x43, 0, 12, 34, 56));
  assert.ok(contiene(tirilla().barras('A{1').bytes(), 0x1d, 0x6b, 73, 6, ...Buffer.from('{BA{{1')));
  assert.throws(() => tirilla().barras('Ñ-1'), RangeError);
  assert.throws(() => tirilla().barras('A\x1bp'), RangeError);
  assert.throws(() => tirilla().barras(''), RangeError);
});

test('un código que no cabe avisa en vez de salir en blanco', () => {
  const grosor = (t) => t.bytes()[Buffer.from(t.bytes()).indexOf('\x1dw') + 2];
  assert.equal(grosor(tirilla({ papel: 58 }).barras('FAC-1')), 3);
  assert.equal(grosor(tirilla({ papel: 58 }).barras('FAC-00123')), 2);
  assert.throws(() => tirilla({ papel: 58 }).barras('FACTURA-000123-BOGOTA'), /no cabe/);
  assert.throws(() => tirilla({ papel: 58 }).barras('FAC-00123', { grosor: 4 }), /no cabe/);
});

test('opciones de barras que no existen se rechazan', () => {
  assert.throws(() => tirilla().barras('1', { tipo: 'toString' }), TypeError);
  assert.throws(() => tirilla().barras('1', { alto: 300 }), RangeError);
  assert.throws(() => tirilla().barras('1', { grosor: 1 }), RangeError);
});
