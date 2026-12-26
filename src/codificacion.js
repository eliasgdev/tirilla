// Las impresoras térmicas no entienden UTF-8: cada letra es un byte de una
// tabla que hay que elegir antes. CP858 es la CP850 con el signo €, y trae
// todas las tildes, la ñ y los signos ¿ ¡ del español.
const ALTA =
  'ÇüéâäàåçêëèïîìÄÅ' +
  'ÉæÆôöòûùÿÖÜø£Ø×ƒ' +
  'áíóúñÑªº¿®¬½¼¡«»' +
  '░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐' +
  '└┴┬├─┼ãÃ╚╔╩╦╠═╬¤' +
  'ðÐÊËÈ€ÍÎÏ┘┌█▄¦Ì▀' +
  'ÓßÔÒõÕµþÞÚÛÙýÝ¯´' +
  '\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0';

const BYTES = new Map([...ALTA].map((letra, i) => [letra, 0x80 + i]));

// Lo que suelen meter los procesadores de texto y no existe en la tabla.
const PARECIDOS = { '“': '"', '”': '"', '‘': "'", '’': "'", '–': '-', '—': '-', '…': '...', '•': '·', '\u202f': ' ', '\u00a0': ' ' };

/**
 * Deja el texto listo para la impresora: una letra, un espacio del papel.
 * Quita los caracteres de control para que el nombre de un producto no pueda
 * colar órdenes (abrir el cajón, cortar el papel).
 */
export function limpiar(texto) {
  let salida = '';
  for (const letra of String(texto ?? '').normalize('NFC').replace(/\t/g, ' ')) {
    const cambio = PARECIDOS[letra] ?? letra;
    if (/^[\x20-\x7e]+$/.test(cambio) || BYTES.has(cambio)) salida += cambio;
    else if (/\p{Cc}|\p{Cf}|\p{Mn}/u.test(letra)) continue;
    else {
      const sinTilde = letra.normalize('NFD').replace(/\p{Mn}/gu, '');
      salida += /^[\x20-\x7e]+$/.test(sinTilde) ? sinTilde : '?';
    }
  }
  return salida;
}

/** Texto ya limpio a bytes CP858. */
export function codificar(texto) {
  return Uint8Array.from([...texto], (letra) => BYTES.get(letra) ?? letra.charCodeAt(0));
}
