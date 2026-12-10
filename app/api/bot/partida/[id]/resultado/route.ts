import { NextResponse } from 'next/server';
import { finDeHistorial } from '@/lib/ajedrez';
import { posiciones } from '@/lib/analisis';
import { sql } from '@/lib/db';
import { HUB_SERVIDOR, SLUG_JUEGO } from '@/lib/hub';
import { NIVELES } from '@/lib/niveles';
import { guardarPartida } from '@/lib/partidasGuardadas';
import { usuarioDeSesionHub } from '@/lib/sesionHub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Resultado = 'win' | 'loss' | 'draw';
const CONTRARIO: Record<Resultado, Resultado> = { win: 'loss', loss: 'win', draw: 'draw' };

interface PartidaBot {
  userId: string;
  nombre?: string;
  botId: string;
  color: 'w' | 'b';
  enviado: boolean;
}

// Envía al hub el resultado de una partida contra un bot, una sola vez. El
// navegador manda las jugadas (o que abandona) y el servidor deduce el resultado.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!/^[0-9a-f-]{36}$/.test(params.id)) {
      return NextResponse.json({ error: 'Partida inválida.' }, { status: 400 });
    }
    const clave = `bot-${params.id}`;
    const secret = process.env.HUB_RESULT_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: 'HUB_RESULT_SECRET no está configurado en el juego.' },
        { status: 500 },
      );
    }
    const usuario = await usuarioDeSesionHub(req.headers.get('cookie'), HUB_SERVIDOR);
    if (!usuario) {
      return NextResponse.json({ error: 'Entra con tu cuenta del hub.' }, { status: 401 });
    }

    const userId = usuario.id;

    const filas = await sql()`select estado from partidas where codigo = ${clave}`;
    const partida = (filas[0] as { estado: PartidaBot } | undefined)?.estado;
    if (!partida || partida.userId !== userId) {
      return NextResponse.json({ error: 'Esta partida no es tuya o no existe.' }, { status: 404 });
    }

    const body = (await req.json()) as { historial?: unknown; abandono?: unknown };
    const jugadas = Array.isArray(body.historial) ? body.historial.map(String) : [];
    const fin = body.abandono === true ? null : finDeHistorial(jugadas);
    if (body.abandono !== true && !fin) {
      return NextResponse.json({ error: 'La partida no ha terminado.' }, { status: 400 });
    }
    const miColor = partida.color;
    const ganador = fin ? fin.ganador : miColor === 'w' ? 'b' : 'w'; // abandono
    const result: Resultado = ganador === null ? 'draw' : ganador === miColor ? 'win' : 'loss';

    // Se archiva antes de avisar al hub; si fallara, el resultado se envía igual.
    try {
      posiciones(jugadas); // lanza si alguna jugada es ilegal
      const yo = { id: userId, nombre: partida.nombre || usuario.name };
      const bot = {
        id: partida.botId,
        nombre: NIVELES.find((n) => n.id === partida.botId)?.nombre ?? partida.botId,
      };
      const [blancas, negras] = miColor === 'w' ? [yo, bot] : [bot, yo];
      await guardarPartida({
        origen: clave,
        tipo: 'bot',
        blancasId: blancas.id,
        blancasNombre: blancas.nombre,
        negrasId: negras.id,
        negrasNombre: negras.nombre,
        ganador,
        motivo: fin?.tipo ?? 'abandono',
        jugadas,
      });
    } catch (e) {
      console.error('No se pudo archivar la partida contra bot:', e);
    }

    // Reclamo atómico, como en las salas: solo una petición envía.
    const reclamo = await sql()`
      update partidas
      set estado = jsonb_set(estado, '{enviado}', 'true'::jsonb), updated_at = now()
      where codigo = ${clave} and estado->>'enviado' = 'false'
      returning codigo
    `;
    if (reclamo.length === 0) return NextResponse.json({ ok: true, omitido: 'ya-enviado' });

    let r: Response;
    try {
      r = await fetch(`${HUB_SERVIDOR}/api/games/${SLUG_JUEGO}/result`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
        body: JSON.stringify({
          kind: 'ranked',
          results: [
            { userId, result },
            { userId: partida.botId, result: CONTRARIO[result] },
          ],
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      // Sin respuesta no sabemos si el hub la guardó. Este endpoint del hub no
      // deduplica: mantenemos el reclamo para no contarla dos veces.
      return NextResponse.json(
        { error: 'No se pudo confirmar que el hub guardara el resultado.', reintentable: false },
        { status: 502 },
      );
    }

    if (!r.ok) {
      await sql()`
        update partidas set estado = jsonb_set(estado, '{enviado}', 'false'::jsonb)
        where codigo = ${clave}
      `;
      const detalle = await r.text().catch(() => '');
      return NextResponse.json(
        { error: `El hub rechazó el resultado (${r.status}). ${detalle}`.trim() },
        { status: 502 },
      );
    }
    return NextResponse.json({ ok: true, enviado: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
