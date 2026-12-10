// Tipos de las partidas guardadas e interpretación de las valoraciones de
// Stockfish. Código puro: lo usan el servidor y el navegador.
import { Chess } from 'chess.js';
import type { Color, Square } from './ajedrez';

/** Valoración de una posición, siempre desde el punto de vista de las BLANCAS. */
export interface Valoracion {
  cp?: number; // ventaja en centipeones
  mate?: number; // mate en N: positivo lo dan las blancas, negativo las negras
  ganador?: Color | 'tablas'; // posición final
  mejor?: string; // mejor jugada en UCI para quien mueve
}

export interface Analisis {
  profundidad: number;
  posiciones: Valoracion[]; // una por posición: jugadas.length + 1
}

export interface ResumenPartida {
  id: string;
  tipo: 'bot' | 'online';
  miColor: Color;
  rival: string;
  resultado: 'victoria' | 'derrota' | 'tablas';
  jugadas: number;
  fecha: string;
  analizada: boolean;
}

export interface DetallePartida extends Omit<ResumenPartida, 'jugadas' | 'analizada'> {
  jugadas: string[]; // SAN en notación inglesa
  motivo: string;
  analisis: Analisis | null;
}

export interface Paso {
  fen: string;
  from: Square | null;
  to: Square | null;
}

/** Todas las posiciones de una partida, empezando por la inicial. */
export function posiciones(jugadas: string[]): Paso[] {
  const chess = new Chess();
  const pasos: Paso[] = [{ fen: chess.fen(), from: null, to: null }];
  for (const san of jugadas) {
    const m = chess.move(san);
    pasos.push({ fen: chess.fen(), from: m.from, to: m.to });
  }
  return pasos;
}

const LETRAS: Record<string, string> = { K: 'R', Q: 'D', R: 'T', B: 'A', N: 'C' };
const NOMBRES: Record<string, string> = {
  k: 'rey',
  q: 'dama',
  r: 'torre',
  b: 'alfil',
  n: 'caballo',
  p: 'peón',
};

/** SAN inglés → notación española (Nf3 → Cf3). */
export function sanEs(san: string): string {
  return san.replace(/[KQRBN]/g, (l) => LETRAS[l]);
}

/** Describe una jugada UCI sobre una posición: "Cf3 (caballo de g1 a f3)". */
export function describirUci(fen: string, uci: string): string {
  try {
    const m = new Chess(fen).move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci[4],
    });
    return `${sanEs(m.san)} (${NOMBRES[m.piece]} de ${m.from} a ${m.to})`;
  } catch {
    return uci;
  }
}

/** Probabilidad (0..100) de que ganen las blancas. Misma curva que usa Lichess. */
export function opcionesBlancas(v: Valoracion): number {
  if (v.ganador) return v.ganador === 'w' ? 100 : v.ganador === 'b' ? 0 : 50;
  if (v.mate !== undefined) return v.mate > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * (v.cp ?? 0)));
}

export function textoValoracion(v: Valoracion): string {
  if (v.ganador === 'tablas') return 'Tablas';
  if (v.ganador) return `Mate: ganan las ${v.ganador === 'w' ? 'blancas' : 'negras'}`;
  if (v.mate !== undefined) {
    return `Las ${v.mate > 0 ? 'blancas' : 'negras'} dan mate en ${Math.abs(v.mate)}`;
  }
  const peones = (v.cp ?? 0) / 100;
  const cifra = `${peones > 0 ? '+' : ''}${peones.toFixed(1).replace('.', ',')}`;
  const abs = Math.abs(peones);
  if (abs < 0.5) return `${cifra} · igualado`;
  const grado =
    abs < 1.5 ? 'algo mejor las' : abs < 3 ? 'ventaja clara de las' : 'ventaja decisiva de las';
  return `${cifra} · ${grado} ${peones > 0 ? 'blancas' : 'negras'}`;
}

export type Calidad = 'mejor' | 'buena' | 'imprecision' | 'error' | 'grave';

export const ETIQUETA: Record<Calidad, { texto: string; marca: string; clase: string }> = {
  mejor: { texto: 'La mejor jugada', marca: '', clase: 'text-acento' },
  buena: { texto: 'Buena jugada', marca: '', clase: 'text-crema/80' },
  imprecision: { texto: 'Imprecisión', marca: '?!', clase: 'text-[#e8c860]' },
  error: { texto: 'Error', marca: '?', clase: 'text-[#e89a50]' },
  grave: { texto: 'Error grave', marca: '??', clase: 'text-jaque' },
};

/** Califica la jugada i (0 = primera) por lo que empeoran las opciones de quien mueve. */
export function calidad(analisis: Analisis, pasos: Paso[], i: number): Calidad {
  const antes = analisis.posiciones[i];
  const despues = analisis.posiciones[i + 1];
  const paso = pasos[i + 1];
  if (antes.mejor?.startsWith(`${paso.from}${paso.to}`)) return 'mejor';
  const signo = i % 2 === 0 ? 1 : -1; // las jugadas pares son de blancas
  const perdida = signo * (opcionesBlancas(antes) - opcionesBlancas(despues));
  if (perdida >= 15) return 'grave';
  if (perdida >= 10) return 'error';
  if (perdida >= 5) return 'imprecision';
  return 'buena';
}
