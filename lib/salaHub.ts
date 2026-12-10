// Jugadores de una sala según el hub (solo servidor). El asiento es la posición al
// ordenar por userId: el hub no garantiza un orden estable.
export interface JugadorSala {
  userId: string;
  name: string;
}

/** null si la sala no existe o ya está cerrada. */
export async function jugadoresDeSala(codigo: string, hub: string): Promise<JugadorSala[] | null> {
  const r = await fetch(`${hub}/api/rooms/${encodeURIComponent(codigo)}`, { cache: 'no-store' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`El hub no respondió (${r.status}).`);
  const sala = (await r.json()) as { players?: (JugadorSala & { role: string })[] };
  return (sala.players ?? [])
    .filter((p) => p.role === 'player')
    .sort((a, b) => (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0));
}
