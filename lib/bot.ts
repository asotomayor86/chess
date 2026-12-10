'use client';

// Llamadas del navegador al backend para las partidas contra bot.
import type { Color } from './ajedrez';
import { ruta } from './rutas';

export class ErrorBot extends Error {
  constructor(
    mensaje: string,
    readonly sinSesion: boolean,
    readonly reintentable: boolean,
  ) {
    super(mensaje);
  }
}

async function enviar<T>(camino: string, cuerpo: unknown): Promise<T> {
  const res = await fetch(ruta(camino), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    reintentable?: boolean;
  };
  if (!res.ok) {
    throw new ErrorBot(
      data.error || `Error ${res.status}`,
      res.status === 401,
      data.reintentable !== false,
    );
  }
  return data as T;
}

export async function crearPartidaBot(botId: string, color: Color): Promise<string> {
  return (await enviar<{ id: string }>('/api/bot/partida', { botId, color })).id;
}

export async function enviarResultadoBot(
  id: string,
  historial: string[],
  abandono: boolean,
): Promise<void> {
  await enviar(`/api/bot/partida/${id}/resultado`, { historial, abandono });
}
