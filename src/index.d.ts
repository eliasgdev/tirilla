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

export const COLUMNAS: { 58: 32; 80: 48 };

export class Tirilla {
  constructor(opciones?: OpcionesTirilla);
  readonly columnas: number;
  texto(contenido: string, opciones?: OpcionesTexto): this;
  titulo(contenido: string): this;
  centro(contenido: string): this;
  fila(izquierda: string, derecha: string, opciones?: { negrita?: boolean }): this;
  separador(caracter?: string): this;
  espacio(renglones?: number): this;
  qr(contenido: string, opciones?: { tamano?: number; correccion?: 'L' | 'M' | 'Q' | 'H' }): this;
  cortar(): this;
  abrirCajon(): this;
  bytes(): Uint8Array;
  vistaPrevia(): string;
}

export function tirilla(opciones?: OpcionesTirilla): Tirilla;
export function pesos(valor: number): string;
