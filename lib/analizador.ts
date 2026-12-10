// Analiza una partida entera con Stockfish en el navegador, posición a posición.
import { Chess } from 'chess.js';
import type { Analisis, Paso, Valoracion } from './analisis';
import { crearMotor } from './motor';

export const PROFUNDIDAD = 14;

/** Posiciones terminales: no hay nada que preguntar al motor. */
function final(fen: string, ultima: boolean): Valoracion | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { ganador: chess.turn() === 'w' ? 'b' : 'w' };
  if (chess.isStalemate() || (ultima && chess.isDraw())) return { ganador: 'tablas' };
  return null;
}

export async function analizar(
  pasos: Paso[],
  alAvanzar: (hechas: number) => void,
  cancelado: () => boolean,
  porRepeticion: boolean, // la posición final sola no lo revela
): Promise<Analisis | null> {
  const motor = crearMotor();
  try {
    const posiciones: Valoracion[] = [];
    for (const [i, paso] of pasos.entries()) {
      if (cancelado()) return null;
      const ultima = i === pasos.length - 1;
      posiciones.push(
        ultima && porRepeticion
          ? { ganador: 'tablas' }
          : (final(paso.fen, ultima) ?? (await motor.evaluar(paso.fen, PROFUNDIDAD))),
      );
      alAvanzar(i + 1);
    }
    return { profundidad: PROFUNDIDAD, posiciones };
  } finally {
    motor.cerrar();
  }
}
