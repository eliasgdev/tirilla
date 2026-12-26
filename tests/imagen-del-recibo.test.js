import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { tirilla } from '../src/index.js';
import { dibujarBarras, prepararBarras } from '../src/barras.js';
import { dibujarQR, versionQR } from '../src/qr.js';

const bytes = (t) => new TextEncoder().encode(t);

test('la imagen del ejemplo está al día', () => {
  const svg = execFileSync('node', ['bin/tirilla.js', 'ejemplos/cafeteria.json', '--svg'], { encoding: 'utf8' });
  assert.equal(svg, readFileSync('ejemplos/cafeteria.svg', 'utf8'));
});

test('el texto no puede meter etiquetas en el SVG', () => {
  const svg = tirilla().texto('<script>alert(1)</script> & "x"').barras('<b>&').svg();
  assert.doesNotMatch(svg, /<script|<b>/);
  assert.match(svg, /&lt;script&gt;/);
  assert.match(svg, /&amp;/);
});

test('cada palabra queda en su columna y el ancho es el del papel', () => {
  const svg = tirilla({ papel: 58 }).fila('Té', '$900').svg();
  assert.match(svg, /<svg [^>]*width="448"/); // 384 puntos y 32 de margen a cada lado
  assert.match(svg, /<text x="32" [^>]*>Té</);
  assert.match(svg, /<text x="368" [^>]*textLength="48"[^>]*>\$900</);
});

test('el QR tiene la capacidad del estándar', () => {
  for (const [nivel, pequeno, grande] of [['L', 17, 2953], ['M', 14, 2331], ['Q', 11, 1663], ['H', 7, 1273]]) {
    assert.equal(versionQR(pequeno, nivel), 1);
    assert.equal(versionQR(pequeno + 1, nivel), 2);
    assert.equal(versionQR(grande, nivel), 40);
    assert.equal(versionQR(grande + 1, nivel), null);
  }
});

test('los QR son los mismos que se revisaron con un lector', () => {
  const h = createHash('sha256');
  for (const nivel of 'LMQH') {
    for (const n of [5, 90, 500, 1200]) h.update(dibujarQR(bytes('tirilla '.repeat(200).slice(0, n)), nivel).flat().join(''));
  }
  assert.equal(h.digest('hex'), 'cc103cdfe46adde0d92c4cc80b76ba8bfd8bf7b418ded6013fcd330067f9ff14');
});

test('un QR largo se achica hasta caber y avisa cuando no puede', () => {
  const tamano = (t) => t.bytes()[Buffer.from(t.bytes()).indexOf(Buffer.from([49, 67])) + 2];
  assert.equal(tamano(tirilla({ papel: 58 }).qr('corto')), 6);
  assert.equal(tamano(tirilla({ papel: 58 }).qr('x'.repeat(400))), 4);
  assert.throws(() => tirilla({ papel: 58 }).qr('x'.repeat(400), { tamano: 6 }), /de 4 o menos/);
  assert.throws(() => tirilla().qr('x'.repeat(1300), { correccion: 'H' }), /demasiado largo/);
});

test('las barras dibujadas miden lo que se calculó para el papel', () => {
  for (const [texto, tipo, margen] of [['FAC-00123', 'code128', 20], ['00123456', 'code128', 20], ['A{1', 'code128', 20], ['4006381333931', 'ean13', 18], ['96385074', 'ean8', 14]]) {
    const codigo = prepararBarras(texto, tipo);
    const barras = dibujarBarras(codigo);
    assert.equal(barras.length, codigo.modulos - margen, texto);
    assert.deepEqual([barras[0], barras.at(-1)], [1, 1]);
  }
});
