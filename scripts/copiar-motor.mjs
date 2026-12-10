// Copia Stockfish (build "lite" de un hilo) de node_modules a public/stockfish/
// para que el navegador lo cargue como Web Worker. Se ejecuta antes de `dev` y
// `build`; la carpeta de destino no se versiona. Junto al motor va su licencia
// (GPL-3.0), que hay que entregar con los binarios.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const origen = join(raiz, 'node_modules', 'stockfish');
const destino = join(raiz, 'public', 'stockfish');

mkdirSync(destino, { recursive: true });
for (const archivo of [
  'bin/stockfish-19-lite-single.js',
  'bin/stockfish-19-lite-single.wasm',
  'Copying.txt',
]) {
  copyFileSync(join(origen, archivo), join(destino, archivo.replace('bin/', '')));
}
