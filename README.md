# tirilla

Recibos para impresora térmica (ESC/POS) desde JavaScript, pensados en español. Sin dependencias y con tipos para TypeScript.

```
               ▄ ▄
               ▀ ▀
           █████████▀▄
           █████████ ▄
           ▀███████▀▀

      C a f é   Ñ a n d ú
     Cra. 7 # 45-10, Bogotá
--------------------------------
2 Tinto                   $5.000
1 Pandebono con bocadillo $6.500
y queso campesino
--------------------------------
TOTAL                    $11.500

    ¡Gracias por tu visita!
```

## Por qué

- **Las tildes salen mal.** Las térmicas no entienden UTF-8. `tirilla` elige la tabla CP858 y traduce cada letra; lo que no existe en ella lo cambia por algo legible.
- **Las columnas no cuadran.** Un nombre largo baja de renglón y el precio nunca se parte ni se recorta.
- **Probar gasta papel.** `vistaPrevia()` devuelve el recibo en texto, útil también en las pruebas.
- **Un texto puede traer órdenes.** Los caracteres de control se quitan: el nombre de un producto no puede abrir el cajón de dinero.

## Instalación

```bash
npm install github:eliasgdev/tirilla
```

## Uso

```js
import { tirilla, pesos } from 'tirilla';
import { imprimirEnRed } from 'tirilla/red';
import { leerPNG } from 'tirilla/png';
import { readFileSync } from 'node:fs';

const recibo = tirilla({ papel: 80 })
  .logo(leerPNG(readFileSync('logo.png')))
  .titulo('Café Ñandú')
  .centro('Cra. 7 # 45-10, Bogotá')
  .separador()
  .fila('2 Tinto', pesos(5000))
  .fila('1 Pandebono', pesos(4500))
  .fila('TOTAL', pesos(9500), { negrita: true })
  .barras('FAC-00123')
  .qr('https://example.com/recibo/123')
  .cortar();

console.log(recibo.vistaPrevia());
await imprimirEnRed(recibo.bytes(), { host: '192.168.1.50' });
```

`bytes()` devuelve un `Uint8Array`, así que también sirve para USB, Bluetooth o WebUSB: solo hay que escribirlo en el puerto.

| Método | Qué hace |
|---|---|
| `texto(t, { alinear, negrita, grande })` | Párrafo; parte los renglones por palabras |
| `titulo(t)`, `centro(t)` | Atajos de `texto` |
| `fila(izquierda, derecha, { negrita })` | Descripción y valor |
| `separador(caracter)`, `espacio(n)` | Línea de lado a lado, renglones en blanco |
| `qr(t, { tamano, correccion })` | QR dibujado por la impresora |
| `logo(imagen, { ancho })` | Imagen centrada; `ancho` en puntos |
| `barras(t, { tipo, alto, grosor })` | `code128`, `ean13` o `ean8`, con el número debajo |
| `cortar()`, `abrirCajon()` | Corte de papel y cajón de dinero |

### Logo

`logo()` recibe `{ width, height, data }`, la forma de `ImageData`: en el navegador sirve lo que devuelve `getImageData()` y en Node, `leerPNG()`. Lo transparente queda en blanco y los tonos medios salen como trama. Un dibujo en negro sólido se imprime mejor que una foto.

`leerPNG` lee PNG de hasta 8 bits por canal, sin entrelazar.

### Códigos de barras

En EAN puedes pasar el código sin el último dígito y `tirilla` lo calcula; si lo pasas completo, lo revisa. Un código que no cabe en el papel lanza un error, porque la impresora no avisa: deja el espacio vacío. En la vista previa las barras son un dibujo, no se pueden escanear.

## Desde la terminal

```bash
tirilla ejemplos/cafeteria.json                           # vista previa
tirilla ejemplos/cafeteria.json --imprimir 192.168.1.50   # a la impresora
```

## Si las tildes salen cambiadas

El número de la tabla CP858 depende de la marca. El habitual es 19; si no es el tuyo, busca «code page» en el manual y pásalo: `tirilla({ paginaCodigos: 13 })`.

## Estado

Versión 0.2. Los bytes están probados contra la especificación, todavía no en una lista de impresoras reales. Si lo pruebas en la tuya, cuéntalo en un issue con la marca y el modelo.

Lo que sigue: vista previa en imagen.

## Licencia

MIT
