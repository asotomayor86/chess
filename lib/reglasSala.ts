// Qué puede cambiar cada jugador en una partida online (solo servidor). El
// navegador propone un estado; aquí se reconoce la acción y se reconstruye el
// estado a partir del guardado. null = cambio no permitido.
import { aplicarMovimiento, turno, type Color, type Promocion } from './ajedrez';
import type { Asiento, EstadoPartida, FinPartida } from './tipos';

function conFin(estado: EstadoPartida, fin: FinPartida): EstadoPartida {
  return {
    ...estado,
    ofertaTablas: null,
    fin,
    serie: {
      ...estado.serie,
      fase: 'fin',
      ganadorSerie: fin.ganador === null ? null : estado.colores[fin.ganador],
      empateSerie: fin.ganador === null,
    },
  };
}

export function siguienteEstado(
  actual: EstadoPartida,
  propuesto: EstadoPartida,
  asiento: Asiento,
): EstadoPartida | null {
  if (actual.fin || !Array.isArray(propuesto?.historial)) return null;
  const miColor: Color = actual.colores.w === asiento ? 'w' : 'b';
  const nuevas = propuesto.historial.length - actual.historial.length;

  if (nuevas === 1) {
    // Jugada: en mi turno, con el rival dentro y legal sobre la partida guardada.
    const u = propuesto.ultimo;
    if (!actual.jugador2Unido || turno(actual.fen) !== miColor || !u) return null;
    if (!actual.historial.every((san, i) => san === propuesto.historial[i])) return null;
    const san = String(propuesto.historial[actual.historial.length]);
    const promo = /=([QRBN])/.exec(san)?.[1].toLowerCase() as Promocion | undefined;
    const res = aplicarMovimiento(actual.historial, u.from, u.to, promo);
    if (!res || res.san !== san) return null;
    const jugada: EstadoPartida = {
      ...actual,
      fen: res.fen,
      historial: [...actual.historial, res.san],
      ultimo: { from: u.from, to: u.to },
      ofertaTablas: null,
    };
    return res.fin ? conFin(jugada, res.fin) : jugada;
  }
  if (nuevas !== 0) return null;

  // El invitado entra.
  if (!actual.jugador2Unido) {
    return asiento === 1 && propuesto.jugador2Unido ? { ...actual, jugador2Unido: true } : null;
  }
  if (propuesto.fin?.tipo === 'abandono') {
    return conFin(actual, { tipo: 'abandono', ganador: miColor === 'w' ? 'b' : 'w' });
  }
  const ofertaDelRival = actual.ofertaTablas !== null && actual.ofertaTablas !== asiento;
  if (propuesto.fin?.tipo === 'tablas-acuerdo') {
    return ofertaDelRival ? conFin(actual, { tipo: 'tablas-acuerdo', ganador: null }) : null;
  }
  if (propuesto.fin) return null;
  if (actual.ofertaTablas === null && propuesto.ofertaTablas === asiento) {
    return { ...actual, ofertaTablas: asiento };
  }
  if (ofertaDelRival && propuesto.ofertaTablas === null) return { ...actual, ofertaTablas: null };
  return null;
}
