// Cliente de Stockfish: el motor corre en un Web Worker del navegador y habla el
// protocolo UCI por postMessage. No toca servidor, base de datos ni hub.
import { movimientoAleatorio, turno, type Promocion, type Square } from './ajedrez';
import type { Valoracion } from './analisis';
import type { Nivel } from './niveles';
import { ruta } from './rutas';

export interface Jugada {
  from: Square;
  to: Square;
  promocion?: Promocion;
}

export interface Motor {
  jugada: (fen: string, nivel: Nivel) => Promise<Jugada>;
  /** Valora una posición no terminal a la profundidad dada, con toda su fuerza. */
  evaluar: (fen: string, profundidad: number) => Promise<Valoracion>;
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

  const buscar = (fen: string, habilidad: number, busqueda: string) =>
    new Promise<{ uci: string; info: string }>((resolve, reject) => {
      let info = ''; // última línea con valoración exacta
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
        const linea = String(e.data);
        if (linea.startsWith('info') && / score /.test(linea) && !/bound/.test(linea)) {
          info = linea;
        }
        const m = /^bestmove ([a-h][1-8][a-h][1-8][qrbn]?)/.exec(linea);
        if (!m) return;
        limpiar();
        resolve({ uci: m[1], info });
      };
      const reloj = setTimeout(alFallar, ESPERA_MAXIMA_MS);
      worker.addEventListener('message', alRecibir);
      worker.addEventListener('error', alFallar);
      worker.postMessage(`setoption name Skill Level value ${habilidad}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go ${busqueda}`);
    });

  const enCola = (fen: string, habilidad: number, busqueda: string) => {
    const siguiente = cola.then(() => buscar(fen, habilidad, busqueda));
    cola = siguiente.catch(() => {});
    return siguiente;
  };

  worker.postMessage('uci');

  return {
    jugada(fen, nivel) {
      if (Math.random() < nivel.azar) {
        const azar = movimientoAleatorio(fen);
        if (azar) return Promise.resolve(azar);
      }
      return enCola(fen, nivel.habilidad, nivel.busqueda).then((r) => deUci(r.uci));
    },
    async evaluar(fen, profundidad) {
      const { uci, info } = await enCola(fen, 20, `depth ${profundidad}`);
      const m = / score (cp|mate) (-?\d+)/.exec(info);
      if (!m) throw new Error('El motor no ha valorado la posición.');
      // UCI valora para quien mueve; guardamos siempre para las blancas.
      const valor = Number(m[2]) * (turno(fen) === 'w' ? 1 : -1);
      return m[1] === 'cp' ? { cp: valor, mejor: uci } : { mate: valor, mejor: uci };
    },
    cerrar: () => worker.terminate(),
  };
}
