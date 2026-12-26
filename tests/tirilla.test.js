import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { execFileSync, spawnSync } from 'node:child_process';
import { tirilla, pesos } from '../src/index.js';
import { limpiar, codificar } from '../src/codificacion.js';
import { fila, partir } from '../src/columnas.js';
import { imprimirEnRed } from '../src/red.js';

const contiene = (bytes, ...parte) => Buffer.from(bytes).includes(Buffer.from(parte));

test('las letras del español salen con su byte de CP858', () => {
  assert.deepEqual([...codificar('áéíóúüñÑ¿¡€')], [0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0x81, 0xa4, 0xa5, 0xa8, 0xad, 0xd5]);
  assert.deepEqual([...codificar('ÁÉÍÓÚ')], [0xb5, 0x90, 0xd6, 0xe0, 0xe9]);
});

test('una tilde escrita como dos caracteres es la misma letra', () => {
  assert.equal(limpiar('Cafe\u0301'), 'Café');
});

test('lo que la impresora no conoce se cambia por algo legible', () => {
  assert.equal(limpiar('“Combo” – 2…'), '"Combo" - 2...');
  assert.equal(limpiar('Škoda 🍕'), 'Skoda ?');
});

test('el nombre de un producto no puede abrir el cajón ni cortar el papel', () => {
  const limpio = tirilla().fila('Café\x1bp\x00\x19\xfa', '$1').bytes();
  assert.equal(contiene(limpio, 0x1b, 0x70), false);
  assert.equal(contiene(tirilla().texto('a\x1dV\x42\x00').bytes(), 0x1d, 0x56), false);
});

test('las filas siempre miden el ancho del papel y no pierden el valor', () => {
  for (const ancho of [32, 42, 48]) {
    for (const nombre of ['Té', 'Pandebono con bocadillo y queso campesino', 'x'.repeat(100), '']) {
      const r = fila(nombre, '$1.250.000', ancho);
      assert.ok(r.every((l) => l.length <= ancho), nombre);
      assert.equal(r.filter((l) => l.endsWith('$1.250.000') && l.length === ancho).length, 1);
      assert.equal(r.join('').replace('$1.250.000', '').replace(/ /g, ''), nombre.replace(/ /g, ''));
    }
  }
});

test('un valor que casi llena el papel queda en su propio renglón', () => {
  assert.deepEqual(fila('Total general', '9'.repeat(28), 32), ['Total general', '9'.repeat(28).padStart(32)]);
  assert.throws(() => fila('a', '9'.repeat(33), 32), RangeError);
});

test('partir no corta palabras que caben', () => {
  assert.deepEqual(partir('uno dos tres', 7), ['uno dos', 'tres']);
  assert.deepEqual(partir('', 10), ['']);
});

test('empieza reiniciando la impresora y eligiendo CP858', () => {
  assert.deepEqual([...tirilla().bytes()], [0x1b, 0x40, 0x1b, 0x74, 19]);
  assert.equal(tirilla({ paginaCodigos: 2 }).bytes()[4], 2);
});

test('la negrita no se pasa al renglón siguiente', () => {
  const b = Buffer.from(tirilla().texto('A', { negrita: true }).texto('B').bytes());
  assert.deepEqual([b[b.indexOf('A') - 4], b[b.indexOf('B') - 4]], [1, 0]);
});

test('el QR declara bien su largo, incluso con más de 255 bytes', () => {
  const b = tirilla().qr('ñ'.repeat(200)).bytes(); // 400 bytes en UTF-8
  assert.ok(contiene(b, 0x1d, 0x28, 0x6b, 403 & 0xff, 403 >> 8, 49, 80, 48));
  assert.throws(() => tirilla().qr(''), RangeError);
});

test('la vista previa muestra el recibo como queda en el papel', () => {
  const v = tirilla({ papel: 58 }).titulo('Café').fila('2 Tinto', '$5.000').vistaPrevia();
  assert.equal(v, '            C a f é\n2 Tinto                   $5.000\n');
});

test('pesos con punto de miles', () => {
  assert.deepEqual([0, 950, 12500, 1250000, -3000, -0.2].map(pesos), ['$0', '$950', '$12.500', '$1.250.000', '-$3.000', '$0']);
  assert.throws(() => pesos('5000'), TypeError);
});

test('opciones que no existen se rechazan', () => {
  assert.throws(() => tirilla({ papel: 70 }), RangeError);
  assert.throws(() => tirilla().texto('a', { alinear: 'medio' }), TypeError);
});

test('imprime por red y avisa si no hay impresora', async () => {
  const recibido = [];
  const impresora = createServer((s) => s.on('data', (d) => recibido.push(d)));
  await new Promise((r) => impresora.listen(0, '127.0.0.1', r));
  const { port } = impresora.address();
  const bytes = tirilla().texto('Hola').cortar().bytes();
  await imprimirEnRed(bytes, { host: '127.0.0.1', puerto: port });
  await new Promise((r) => impresora.close(r));
  assert.deepEqual(Buffer.concat(recibido), Buffer.from(bytes));
  await assert.rejects(imprimirEnRed(bytes, { host: '127.0.0.1', puerto: port }), /ECONNREFUSED/);
});

test('la terminal muestra el ejemplo y explica los errores', () => {
  const salida = execFileSync('node', ['bin/tirilla.js', 'ejemplos/cafeteria.json'], { encoding: 'utf8' });
  assert.match(salida, /TOTAL +\$11\.500/);
  const mal = spawnSync('node', ['bin/tirilla.js', '-'], { input: '{"pasos":[["constructor"]]}', encoding: 'utf8' });
  assert.equal(mal.status, 1);
  assert.match(mal.stderr, /Paso desconocido/);
});
