#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { tirilla } from '../src/index.js';
import { leerPNG } from '../src/png.js';
import { imprimirEnRed } from '../src/red.js';

const AYUDA = `Uso: tirilla <recibo.json | -> [opciones]

  Sin opciones muestra la vista previa.
  --imprimir <host[:puerto]>  manda el recibo a una impresora de red
  --svg                       escribe la vista previa como imagen SVG
  --bytes                     escribe los bytes ESC/POS en la salida
  --papel <58|80>             ancho del rollo (por defecto, el del archivo u 80)`;

try {
  const { values: v, positionals: [archivo] } = parseArgs({
    allowPositionals: true,
    options: { imprimir: { type: 'string' }, bytes: { type: 'boolean' }, svg: { type: 'boolean' }, papel: { type: 'string' }, ayuda: { type: 'boolean', short: 'h' } },
  });
  if (v.ayuda || !archivo) {
    console.log(AYUDA);
    process.exit(v.ayuda ? 0 : 1);
  }
  const { pasos, ...opciones } = JSON.parse(readFileSync(archivo === '-' ? 0 : archivo, 'utf8'));
  if (!Array.isArray(pasos)) throw new TypeError('El archivo necesita una lista `pasos`');
  if (v.papel) opciones.papel = Number(v.papel);

  const permitidos = ['texto', 'titulo', 'centro', 'fila', 'separador', 'espacio', 'qr', 'barras', 'logo', 'cortar', 'abrirCajon'];
  const t = tirilla(opciones);
  for (const [paso, ...datos] of pasos) {
    if (!permitidos.includes(paso)) throw new TypeError(`Paso desconocido: ${paso}. Hay: ${permitidos.join(', ')}`);
    // El logo se escribe como la ruta de un PNG, al lado del recibo.
    if (paso === 'logo') datos[0] = leerPNG(readFileSync(resolve(archivo === '-' ? '.' : dirname(archivo), String(datos[0]))));
    t[paso](...datos);
  }

  if (v.imprimir) {
    const [host, puerto] = v.imprimir.split(':');
    await imprimirEnRed(t.bytes(), { host, ...(puerto && { puerto: Number(puerto) }) });
    console.log(`Enviado a ${v.imprimir}`);
  } else if (v.svg) process.stdout.write(t.svg());
  else if (v.bytes) process.stdout.write(t.bytes());
  else process.stdout.write(t.vistaPrevia());
} catch (e) {
  console.error(`tirilla: ${e.message}`);
  process.exit(1);
}
