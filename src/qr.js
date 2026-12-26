// El QR del papel lo dibuja la impresora. Este sirve para saber cuánto va a
// medir y para la vista en imagen; por eso usa siempre la misma máscara y el
// modo de bytes, que admite cualquier texto.

const NIVELES = {
  L: {
    formato: 1,
    control: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    bloques: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  },
  M: {
    formato: 0,
    control: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    bloques: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  },
  Q: {
    formato: 3,
    control: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    bloques: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  },
  H: {
    formato: 2,
    control: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    bloques: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  },
};

const lado = (version) => version * 4 + 17;

/** Bytes que caben en total, contando los de corrección. */
function bytesTotales(version) {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const guias = Math.floor(version / 7) + 2;
    bits -= (25 * guias - 10) * guias - 55;
    if (version >= 7) bits -= 36;
  }
  return bits >> 3;
}

const bytesDatos = (version, { control, bloques }) => bytesTotales(version) - control[version - 1] * bloques[version - 1];

/** La versión más pequeña donde caben `largo` bytes, o `null`. */
export function versionQR(largo, correccion) {
  for (let v = 1; v <= 40; v++) {
    if (4 + (v < 10 ? 8 : 16) + largo * 8 <= bytesDatos(v, NIVELES[correccion]) * 8) return v;
  }
  return null;
}

/** Cuadros por lado del QR. */
export const ladoQR = lado;

// Aritmética del campo GF(256) que usa Reed-Solomon.
function multiplicar(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) z = ((z << 1) ^ ((z >>> 7) * 0x11d)) ^ (((y >>> i) & 1) * x);
  return z;
}

function divisor(grado) {
  const r = new Array(grado).fill(0);
  r[grado - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grado; i++) {
    for (let j = 0; j < grado; j++) r[j] = multiplicar(r[j], raiz) ^ (r[j + 1] ?? 0);
    raiz = multiplicar(raiz, 2);
  }
  return r;
}

function resto(datos, div) {
  const r = new Array(div.length).fill(0);
  for (const b of datos) {
    const factor = b ^ r.shift();
    r.push(0);
    div.forEach((c, i) => (r[i] ^= multiplicar(c, factor)));
  }
  return r;
}

function empaquetar(datos, version, nivel) {
  const capacidad = bytesDatos(version, nivel);
  let bits = '0100' + datos.length.toString(2).padStart(version < 10 ? 8 : 16, '0');
  for (const b of datos) bits += b.toString(2).padStart(8, '0');
  bits += '0'.repeat(Math.min(4, capacidad * 8 - bits.length));
  const bytes = bits.match(/.{1,8}/g).map((b) => parseInt(b.padEnd(8, '0'), 2));
  for (let relleno = 0xec; bytes.length < capacidad; relleno ^= 0xec ^ 0x11) bytes.push(relleno);

  // Los datos se reparten en bloques y se intercalan: así una mancha daña un
  // poco de cada uno y no un bloque entero.
  const cuantos = nivel.bloques[version - 1];
  const control = nivel.control[version - 1];
  const cortos = cuantos - (capacidad % cuantos);
  const largo = Math.floor(capacidad / cuantos);
  const div = divisor(control);
  const bloques = [];
  for (let i = 0, p = 0; i < cuantos; i++) {
    const parte = bytes.slice(p, (p += largo + (i < cortos ? 0 : 1)));
    bloques.push({ parte, control: resto(parte, div) });
  }
  const salida = [];
  for (let i = 0; i <= largo; i++) for (const b of bloques) if (i < b.parte.length) salida.push(b.parte[i]);
  for (let i = 0; i < control; i++) for (const b of bloques) salida.push(b.control[i]);
  return salida;
}

function guias(version) {
  if (version === 1) return [];
  const cuantas = Math.floor(version / 7) + 2;
  const paso = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (cuantas * 2 - 2)) * 2;
  const r = [6];
  for (let p = lado(version) - 7; r.length < cuantas; p -= paso) r.splice(1, 0, p);
  return r;
}

/** Dibuja el QR: filas de 1 (negro) y 0 (blanco). */
export function dibujarQR(datos, correccion) {
  const version = versionQR(datos.length, correccion);
  const nivel = NIVELES[correccion];
  const n = lado(version);
  const m = Array.from({ length: n }, () => new Array(n).fill(null));
  const poner = (x, y, v) => {
    if (x >= 0 && y >= 0 && x < n && y < n) m[y][x] = +v;
  };

  for (let i = 0; i < n; i++) {
    poner(6, i, i % 2 === 0);
    poner(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        poner(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    }
  }
  const pos = guias(version);
  const ultima = pos.length - 1;
  pos.forEach((cx, i) =>
    pos.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === ultima) || (i === ultima && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) poner(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }),
  );

  // Nivel de corrección y máscara 0, por duplicado.
  const base = nivel.formato << 3;
  let r = base;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
  const formato = ((base << 10) | r) ^ 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = (formato >>> i) & 1;
    if (i < 6) poner(8, i, bit);
    else if (i < 8) poner(8, i + 1, bit);
    else if (i === 8) poner(7, 8, bit);
    else poner(14 - i, 8, bit);
    if (i < 8) poner(n - 1 - i, 8, bit);
    else poner(8, n - 15 + i, bit);
  }
  poner(8, n - 8, 1);

  if (version >= 7) {
    let v = version;
    for (let i = 0; i < 12; i++) v = (v << 1) ^ ((v >>> 11) * 0x1f25);
    const bits = (version << 12) | v;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      poner(a, b, (bits >>> i) & 1);
      poner(b, a, (bits >>> i) & 1);
    }
  }

  // Los datos suben y bajan en zigzag, de a dos columnas, desde la derecha.
  const bytes = empaquetar(datos, version, nivel);
  let i = 0;
  for (let derecha = n - 1; derecha >= 1; derecha -= 2) {
    if (derecha === 6) derecha = 5;
    const sube = ((derecha + 1) & 2) === 0;
    for (let k = 0; k < n; k++) {
      const y = sube ? n - 1 - k : k;
      for (const x of [derecha, derecha - 1]) {
        if (m[y][x] !== null) continue;
        const bit = i < bytes.length * 8 ? (bytes[i >> 3] >>> (7 - (i & 7))) & 1 : 0;
        m[y][x] = bit ^ +((x + y) % 2 === 0);
        i++;
      }
    }
  }
  return m;
}
