// Archiva una partida online terminada (solo servidor). Quién jugó lo dice el HUB
// (la lista de la sala), no el estado que escriben los navegadores.
import { posiciones } from './analisis';
import { sql } from './db';
import { guardarPartida, huella } from './partidasGuardadas';
import type { EstadoPartida } from './tipos';

export async function archivarSala(codigo: string, hub: string): Promise<void> {
  const filas = await sql()`select estado from partidas where codigo = ${codigo}`;
  const estado = (filas[0] as { estado: EstadoPartida } | undefined)?.estado;
  if (!estado?.fin) return;
  posiciones(estado.historial); // lanza si alguna jugada es ilegal

  const r = await fetch(`${hub}/api/rooms/${encodeURIComponent(codigo)}`, { cache: 'no-store' });
  if (r.status === 404) return; // sala ya cerrada: la archivó la primera petición
  if (!r.ok) throw new Error(`El hub no respondió (${r.status}).`);
  const sala = (await r.json()) as {
    players?: { userId: string; name: string; role: string }[];
  };
  // Mismo orden que en /api/sala-hub: el asiento es la posición por userId.
  const jugadores = (sala.players ?? [])
    .filter((p) => p.role === 'player')
    .sort((a, b) => (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
  const blancas = jugadores[estado.colores.w];
  const negras = jugadores[estado.colores.b];
  if (!blancas || !negras) return;

  await guardarPartida({
    // Con las jugadas en la clave, otra partida en la misma sala no pisa a esta.
    origen: `sala-${codigo}-${huella(`${estado.fin.tipo} ${estado.historial.join(' ')}`)}`,
    tipo: 'online',
    blancasId: blancas.userId,
    blancasNombre: blancas.name || 'Jugador',
    negrasId: negras.userId,
    negrasNombre: negras.name || 'Jugador',
    ganador: estado.fin.ganador,
    motivo: estado.fin.tipo,
    jugadas: estado.historial,
  });
}
