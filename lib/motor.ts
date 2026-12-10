// Cliente de Stockfish: el motor corre en un Web Worker del navegador y habla el
// protocolo UCI por postMessage. No toca servidor, base de datos ni hub.
import { movimientoAleatorio, type Promocion, type Square } from './ajedrez';
import type { Nivel } from './niveles';
import { ruta } from './rutas';

export interface Jugada {
  from: Square;
  to: Square;
  promocion?: Promocion;
}

export interface Motor {
  jugada: (fen: string, nivel: Nivel) => Promise<Jugada>;
  cerrar: () => void;
}

const ESPERA_MAXIMA_MS = 30_000; // incluye la descarga inicial del motor

function deUci(uci: string): Jugada {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promocion: (uci[4] as Promocion | undefined) || undefined,
  };
}

export function crearMotor(): Motor {
  const worker = new Worker(ruta('/stockfish/stockfish-19-lite-single.js'));
  // Las búsquedas van en fila: UCI no admite dos a la vez.
  let cola: Promise<unknown> = Promise.resolve();

  const buscar = (fen: string, nivel: Nivel) =>
    new Promise<Jugada>((resolve, reject) => {
      const limpiar = () => {
        clearTimeout(reloj);
        worker.removeEventListener('message', alRecibir);
        worker.removeEventListener('error', alFallar);
      };
      const alFallar = () => {
        limpiar();
        reject(new Error('No se pudo cargar el motor de ajedrez.'));
      };
      const alRecibir = (e: MessageEvent) => {
        const m = /^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(String(e.data));
        if (!m) return;
        limpiar();
        resolve(deUci(m[1]));
      };
      const reloj = setTimeout(alFallar, ESPERA_MAXIMA_MS);
      worker.addEventListener('message', alRecibir);
      worker.addEventListener('error', alFallar);
      worker.postMessage(`setoption name Skill Level value ${nivel.habilidad}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go ${nivel.busqueda}`);
    });

  worker.postMessage('uci');

  return {
    jugada(fen, nivel) {
      if (Math.random() < nivel.azar) {
        const azar = movimientoAleatorio(fen);
        if (azar) return Promise.resolve(azar);
      }
      const siguiente = cola.then(() => buscar(fen, nivel));
      cola = siguiente.catch(() => {});
      return siguiente;
    },
    cerrar: () => worker.terminate(),
  };
}
