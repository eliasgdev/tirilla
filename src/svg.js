import { dibujarBarras } from './barras.js';
import { dibujarQR } from './qr.js';

// Medidas de la letra normal de la impresora, en puntos.
const ANCHO_LETRA = 12;
const ALTO_LETRA = 24;
const RENGLON = 30;
const MARGEN = 32;

const escapar = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Una fila de puntos como tramos: menos texto que un cuadro por punto. */
function tramos(fila, x, y, lado, alto = lado) {
  let d = '';
  for (let i = 0; i < fila.length; i++) {
    if (!fila[i]) continue;
    const desde = i;
    while (fila[i + 1]) i++;
    d += `M${x + desde * lado} ${y}h${(i - desde + 1) * lado}v${alto}h${-(i - desde + 1) * lado}z`;
  }
  return d;
}

/**
 * Cada palabra va en su sitio exacto y con su ancho forzado: así las columnas
 * cuadran como en el papel aunque el equipo no tenga la misma letra.
 */
function palabras(texto, x, y, { grande = false, negrita = false } = {}) {
  const escala = grande ? 2 : 1;
  const ancho = ANCHO_LETRA * escala;
  return [...texto.matchAll(/[^ ]+/g)]
    .map(
      ({ 0: palabra, index }) =>
        `<text x="${x + index * ancho}" y="${y + 19 * escala}" textLength="${palabra.length * ancho}" lengthAdjust="spacingAndGlyphs"` +
        `${grande ? ' font-size="40"' : ''}${negrita ? ' font-weight="700"' : ''}>${escapar(palabra)}</text>`,
    )
    .join('');
}

/** Los pasos del recibo como SVG, a un punto de impresora por unidad. */
export function aSVG(pasos, puntos) {
  const total = puntos + MARGEN * 2;
  const centrar = (ancho) => MARGEN + Math.floor((puntos - ancho) / 2);
  const cuerpo = [];
  let y = MARGEN;
  const trazo = (d) => d && cuerpo.push(`<path d="${d}"/>`);

  for (const p of pasos) {
    if (p.tipo === 'texto') {
      const letra = ANCHO_LETRA * (p.grande ? 2 : 1);
      for (const r of p.renglones) {
        const sobra = puntos - r.length * letra;
        const x = MARGEN + { izquierda: 0, centro: Math.floor(sobra / 2), derecha: sobra }[p.alinear];
        const linea = palabras(r, x, y, p);
        if (linea) cuerpo.push(linea);
        y += Math.max(RENGLON, ALTO_LETRA * (p.grande ? 2 : 1));
      }
    } else if (p.tipo === 'logo') {
      let d = '';
      for (let f = 0; f < p.alto; f++) d += tramos(p.puntos.subarray(f * p.ancho, (f + 1) * p.ancho), centrar(p.ancho), y + f, 1);
      trazo(d);
      y += p.alto;
    } else if (p.tipo === 'qr') {
      const cuadros = dibujarQR(p.datos, p.correccion);
      const x = centrar(cuadros.length * p.tamano);
      trazo(cuadros.map((fila, f) => tramos(fila, x, y + f * p.tamano, p.tamano)).join(''));
      y += cuadros.length * p.tamano + RENGLON;
    } else if (p.tipo === 'barras') {
      const barras = dibujarBarras(p);
      trazo(tramos(barras, centrar(barras.length * p.grosor), y, p.grosor, p.alto));
      y += p.alto;
      cuerpo.push(palabras(p.texto, centrar(p.texto.length * ANCHO_LETRA), y));
      y += RENGLON;
    } else if (p.tipo === 'cortar') {
      y += MARGEN;
      cuerpo.push(`<path d="M0 ${y}H${total}" fill="none" stroke="#8a8a8a" stroke-width="2" stroke-dasharray="10 8"/>`);
      y += MARGEN;
    }
  }
  const alto = y + (pasos.at(-1)?.tipo === 'cortar' ? 0 : MARGEN);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${alto}" viewBox="0 0 ${total} ${alto}" role="img" aria-label="Vista previa del recibo">\n` +
    `<rect width="${total}" height="${alto}" fill="#fff"/>\n` +
    `<g fill="#111" font-family="'DejaVu Sans Mono','Liberation Mono',Menlo,Consolas,monospace" font-size="20" shape-rendering="crispEdges">\n` +
    `${cuerpo.join('\n')}\n</g>\n</svg>\n`
  );
}
