import { NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { HUB_SERVIDOR } from '@/lib/hub';
import { NIVELES } from '@/lib/niveles';
import { usuarioDeSesionHub } from '@/lib/sesionHub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Registra el comienzo de una partida contra un bot: quién juega (según la sesión
// del hub), contra quién y con qué color. Se guarda en `partidas` con la clave
// "bot-<uuid>", que las rutas de salas no admiten (llevan guion).
export async function POST(req: Request) {
  try {
    const usuario = await usuarioDeSesionHub(req.headers.get('cookie'), HUB_SERVIDOR);
    if (!usuario) {
      return NextResponse.json({ error: 'Entra con tu cuenta del hub.' }, { status: 401 });
    }
    const body = (await req.json()) as { botId?: unknown; color?: unknown };
    const bot = NIVELES.find((n) => n.id === body.botId);
    const color = body.color === 'w' || body.color === 'b' ? body.color : null;
    if (!bot || !color) {
      return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
    }

    // Las partidas dejadas a medias no cuentan: se limpian pasado un mes.
    await sql()`
      delete from partidas
      where codigo like 'bot-%' and updated_at < now() - interval '30 days'
    `;
    const id = crypto.randomUUID();
    const estado = {
      userId: usuario.id,
      nombre: usuario.name,
      botId: bot.id,
      color,
      enviado: false,
    };
    await sql()`
      insert into partidas (codigo, estado)
      values (${`bot-${id}`}, ${JSON.stringify(estado)}::jsonb)
    `;
    return NextResponse.json({ id });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
