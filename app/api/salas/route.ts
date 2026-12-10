import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { fenInicial } from '@/lib/ajedrez';
import { sql } from '@/lib/db';
import { HUB_SERVIDOR } from '@/lib/hub';
import { COOKIE_USER, verificarUsuario } from '@/lib/hubUser';
import { jugadoresDeSala } from '@/lib/salaHub';
import type { EstadoPartida } from '@/lib/tipos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Crea la fila de la partida (la hace el anfitrión al configurar). Del navegador
// solo se toma el sorteo de color; el resto lo construye el servidor con los
// jugadores que dice el hub. Si ya existe, 409 y el cliente se une.
export async function POST(req: Request) {
  try {
    const usuario = await verificarUsuario(cookies().get(COOKIE_USER)?.value);
    if (!usuario) {
      return NextResponse.json({ error: 'Inicia sesión con tu cuenta.' }, { status: 401 });
    }
    const body = (await req.json()) as { codigo?: unknown; estado?: Partial<EstadoPartida> };
    const codigo = typeof body.codigo === 'string' ? body.codigo.toUpperCase() : '';
    const blancas = body.estado?.colores?.w;
    if (!/^[A-Z0-9]{4,12}$/.test(codigo) || (blancas !== 0 && blancas !== 1)) {
      return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 });
    }
    const jugadores = await jugadoresDeSala(codigo, HUB_SERVIDOR);
    if (!jugadores || jugadores.length < 2 || jugadores[0].userId !== usuario.id) {
      return NextResponse.json({ error: 'No puedes crear esta partida.' }, { status: 403 });
    }
    const estado: EstadoPartida = {
      fen: fenInicial(),
      historial: [],
      ultimo: null,
      colores: { w: blancas, b: blancas === 0 ? 1 : 0 },
      jugador2Unido: false,
      ofertaTablas: null,
      fin: null,
      serie: {
        fase: 'en-curso',
        userIds: [jugadores[0].userId, jugadores[1].userId],
        ganadorSerie: null,
        empateSerie: false,
        resultadoEnviado: false,
      },
    };

    const filas = await sql()`
      insert into partidas (codigo, estado)
      values (${codigo}, ${JSON.stringify(estado)}::jsonb)
      on conflict (codigo) do nothing
      returning codigo
    `;
    if (filas.length === 0) {
      return NextResponse.json({ error: 'El código de sala ya existe.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true, codigo });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
