import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { sql } from '@/lib/db';
import { COOKIE_USER, verificarUsuario } from '@/lib/hubUser';
import { siguienteEstado } from '@/lib/reglasSala';
import type { Asiento, EstadoPartida } from '@/lib/tipos';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function normalizar(codigo: string): string | null {
  const c = (codigo ?? '').toUpperCase();
  return /^[A-Z0-9]{4,12}$/.test(c) ? c : null;
}

export async function GET(_req: Request, { params }: { params: { codigo: string } }) {
  try {
    const codigo = normalizar(params.codigo);
    if (!codigo) return NextResponse.json({ error: 'Código inválido.' }, { status: 400 });

    const filas = await sql()`
      select estado, version from partidas where codigo = ${codigo}
    `;
    if (filas.length === 0) {
      return NextResponse.json({ error: 'no-existe' }, { status: 404 });
    }
    const fila = filas[0] as { estado: unknown; version: number };
    return NextResponse.json({ estado: fila.estado, version: fila.version });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}

// Solo los dos jugadores de la partida pueden cambiarla, y solo con una acción
// permitida (ver lib/reglasSala).
export async function PUT(req: Request, { params }: { params: { codigo: string } }) {
  try {
    const codigo = normalizar(params.codigo);
    if (!codigo) return NextResponse.json({ error: 'Código inválido.' }, { status: 400 });

    const usuario = await verificarUsuario(cookies().get(COOKIE_USER)?.value);
    if (!usuario) {
      return NextResponse.json({ error: 'Inicia sesión con tu cuenta.' }, { status: 401 });
    }
    const body = (await req.json()) as { estado?: EstadoPartida };
    if (body.estado == null) {
      return NextResponse.json({ error: 'Falta el estado.' }, { status: 400 });
    }

    const filas = await sql()`select estado, version from partidas where codigo = ${codigo}`;
    if (filas.length === 0) {
      return NextResponse.json({ error: 'no-existe' }, { status: 404 });
    }
    const { estado: actual, version } = filas[0] as { estado: EstadoPartida; version: number };
    const asiento = actual.serie.userIds.indexOf(usuario.id);
    if (asiento !== 0 && asiento !== 1) {
      return NextResponse.json({ error: 'No juegas esta partida.' }, { status: 403 });
    }
    const nuevo = siguienteEstado(actual, body.estado, asiento as Asiento);
    if (!nuevo) {
      return NextResponse.json({ error: 'Cambio no permitido.' }, { status: 409 });
    }

    // Con la versión leída: si el rival ha cambiado algo entretanto, no se pisa.
    const hechas = await sql()`
      update partidas
      set estado = ${JSON.stringify(nuevo)}::jsonb,
          version = version + 1,
          updated_at = now()
      where codigo = ${codigo} and version = ${version}
      returning version
    `;
    if (hechas.length === 0) {
      return NextResponse.json({ error: 'La partida ha cambiado.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true, version: (hechas[0] as { version: number }).version });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
