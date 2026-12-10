// Archivo de partidas terminadas (solo servidor). Va en su propia tabla: `partidas`
// es el estado en juego (se limpia y se reinicia); esto no se borra nunca.
import { createHash } from 'node:crypto';
import type { Analisis, DetallePartida, ResumenPartida } from './analisis';
import type { Color } from './ajedrez';
import { sql } from './db';

export interface NuevaPartida {
  origen: string; // identifica la partida de la que viene, para no duplicarla
  tipo: 'bot' | 'online';
  blancasId: string;
  blancasNombre: string;
  negrasId: string;
  negrasNombre: string;
  ganador: Color | null;
  motivo: string;
  jugadas: string[];
}

let tabla: Promise<unknown> | null = null;

/** Crea la tabla la primera vez que se usa: no hay que migrar nada a mano. */
function asegurarTabla() {
  tabla ??= (async () => {
    await sql()`
      create table if not exists partidas_guardadas (
        id             uuid primary key default gen_random_uuid(),
        origen         text not null unique,
        tipo           text not null,
        blancas_id     text not null,
        blancas_nombre text not null,
        negras_id      text not null,
        negras_nombre  text not null,
        ganador        text,
        motivo         text not null,
        jugadas        jsonb not null,
        analisis       jsonb,
        fecha          timestamptz not null default now()
      )
    `;
  })().catch((e) => {
    tabla = null;
    throw e;
  });
  return tabla;
}

export async function guardarPartida(p: NuevaPartida): Promise<void> {
  if (p.jugadas.length === 0) return;
  await asegurarTabla();
  await sql()`
    insert into partidas_guardadas
      (origen, tipo, blancas_id, blancas_nombre, negras_id, negras_nombre, ganador, motivo, jugadas)
    values
      (${p.origen}, ${p.tipo}, ${p.blancasId}, ${p.blancasNombre}, ${p.negrasId},
       ${p.negrasNombre}, ${p.ganador}, ${p.motivo}, ${JSON.stringify(p.jugadas)}::jsonb)
    on conflict (origen) do nothing
  `;
}

export function huella(texto: string): string {
  return createHash('sha256').update(texto).digest('hex').slice(0, 24);
}

interface Fila {
  id: string;
  tipo: 'bot' | 'online';
  blancas_id: string;
  blancas_nombre: string;
  negras_id: string;
  negras_nombre: string;
  ganador: Color | null;
  motivo: string;
  jugadas: string[];
  analisis: Analisis | null;
  analizada: boolean;
  total: number;
  fecha: string;
}

function vista(f: Fila, userId: string) {
  const miColor: Color = f.blancas_id === userId ? 'w' : 'b';
  const resultado: ResumenPartida['resultado'] =
    f.ganador === null ? 'tablas' : f.ganador === miColor ? 'victoria' : 'derrota';
  return {
    id: f.id,
    tipo: f.tipo,
    miColor,
    rival: miColor === 'w' ? f.negras_nombre : f.blancas_nombre,
    resultado,
    fecha: new Date(f.fecha).toISOString(),
  };
}

// Todas las lecturas filtran por jugador: cada persona ve solo sus partidas.
export async function listarPartidas(userId: string): Promise<ResumenPartida[]> {
  await asegurarTabla();
  const filas = (await sql()`
    select id, tipo, blancas_id, blancas_nombre, negras_id, negras_nombre, ganador, fecha,
           jsonb_array_length(jugadas) as total, analisis is not null as analizada
    from partidas_guardadas
    where blancas_id = ${userId} or negras_id = ${userId}
    order by fecha desc
    limit 200
  `) as Fila[];
  return filas.map((f) => ({
    ...vista(f, userId),
    jugadas: Number(f.total),
    analizada: f.analizada,
  }));
}

export async function leerPartida(id: string, userId: string): Promise<DetallePartida | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  await asegurarTabla();
  const filas = (await sql()`
    select * from partidas_guardadas
    where id = ${id} and (blancas_id = ${userId} or negras_id = ${userId})
  `) as Fila[];
  const f = filas[0];
  return f
    ? { ...vista(f, userId), motivo: f.motivo, jugadas: f.jugadas, analisis: f.analisis }
    : null;
}

/** Guarda el análisis si aún no había uno. */
export async function guardarAnalisis(id: string, analisis: Analisis): Promise<void> {
  await asegurarTabla();
  await sql()`
    update partidas_guardadas set analisis = ${JSON.stringify(analisis)}::jsonb
    where id = ${id} and analisis is null
  `;
}
