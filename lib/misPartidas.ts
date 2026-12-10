'use client';

import type { Analisis, DetallePartida, ResumenPartida } from './analisis';
import { ruta } from './rutas';

export class ErrorPartidas extends Error {
  constructor(
    mensaje: string,
    readonly sinSesion: boolean,
  ) {
    super(mensaje);
  }
}

async function pedir<T>(camino: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ruta(camino), { cache: 'no-store', ...init });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ErrorPartidas(data.error || `Error ${res.status}`, res.status === 401);
  return data as T;
}

export async function listarMisPartidas(): Promise<ResumenPartida[]> {
  return (await pedir<{ partidas: ResumenPartida[] }>('/api/mis-partidas')).partidas;
}

export async function leerMiPartida(id: string): Promise<DetallePartida> {
  return (await pedir<{ partida: DetallePartida }>(`/api/mis-partidas/${id}`)).partida;
}

export async function guardarMiAnalisis(id: string, analisis: Analisis): Promise<void> {
  await pedir(`/api/mis-partidas/${id}/analisis`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(analisis),
  });
}
