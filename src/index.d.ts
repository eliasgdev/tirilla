export interface OpcionesTirilla {
  /** Ancho del rollo en milímetros. Por defecto, 80. */
  papel?: 58 | 80;
  /** Columnas de la letra normal, si tu impresora usa otro número. */
  columnas?: number;
  /** Número de la tabla CP858 en tu impresora. Por defecto, 19. */
  paginaCodigos?: number;
}

export interface OpcionesTexto {
  alinear?: 'izquierda' | 'centro' | 'derecha';
  negrita?: boolean;
  grande?: boolean;
}

/** La misma forma que ImageData del navegador: 4 bytes por punto (RGBA). */
export interface Imagen {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export const COLUMNAS: { 58: 32; 80: 48 };

export class Tirilla {
  constructor(opciones?: OpcionesTirilla);
  readonly columnas: number;
  /** Ancho imprimible en puntos. */
  readonly puntos: number;
  texto(contenido: string, opciones?: OpcionesTexto): this;
  titulo(contenido: string): this;
  centro(contenido: string): this;
  fila(izquierda: string, derecha: string, opciones?: { negrita?: boolean }): this;
  separador(caracter?: string): this;
  espacio(renglones?: number): this;
  qr(contenido: string, opciones?: { tamano?: number; correccion?: 'L' | 'M' | 'Q' | 'H' }): this;
  logo(imagen: Imagen, opciones?: { ancho?: number }): this;
  barras(
    contenido: string,
    opciones?: { tipo?: 'code128' | 'ean13' | 'ean8'; alto?: number; grosor?: number },
  ): this;
  cortar(): this;
  abrirCajon(): this;
  bytes(): Uint8Array;
  vistaPrevia(): string;
  /** El recibo como imagen SVG. */
  svg(): string;
}

export function tirilla(opciones?: OpcionesTirilla): Tirilla;
export function pesos(valor: number): string;
