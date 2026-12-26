import { connect } from 'node:net';

/** Manda los bytes a una impresora de red (puerto 9100, el habitual). */
export function imprimirEnRed(bytes, { host, puerto = 9100, espera = 5000 }) {
  return new Promise((resolver, rechazar) => {
    const s = connect({ host, port: puerto });
    s.setTimeout(espera, () => s.destroy(new Error(`La impresora ${host}:${puerto} no respondió en ${espera} ms`)));
    s.once('error', rechazar);
    s.once('connect', () => s.end(bytes));
    s.once('close', (conError) => conError || resolver());
    s.resume();
  });
}
