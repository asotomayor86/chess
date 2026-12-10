import { NextResponse } from 'next/server';
import type { Analisis, Valoracion } from '@/lib/analisis';
import { HUB_SERVIDOR } from '@/lib/hub';
import { guardarAnalisis, leerPartida } from '@/lib/partidasGuardadas';
import { usuarioDeSesionHub } from '@/lib/sesionHub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Copia solo los campos esperados; null si algo no cuadra. */
function limpiar(v: Valoracion): Valoracion | null {
  const limpia: Valoracion = {};
  if (Number.isFinite(v?.cp)) limpia.cp = v.cp;
  if (Number.isFinite(v?.mate)) limpia.mate = v.mate;
  if (v?.ganador === 'w' || v?.ganador === 'b' || v?.ganador === 'tablas') limpia.ganador = v.ganador;
  if (Object.keys(limpia).length === 0) return null;
  if (typeof v.mejor === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(v.mejor)) {
    limpia.mejor = v.mejor;
  }
  return limpia;
}

export async function PUT(req: Request, { params }: { params: { id: string } }) {
  try {
    const usuario = await usuarioDeSesionHub(req.headers.get('cookie'), HUB_SERVIDOR);
    if (!usuario) {
      return NextResponse.json({ error: 'Entra con tu cuenta del hub.' }, { status: 401 });
    }
    const partida = await leerPartida(params.id, usuario.id);
    if (!partida) {
      return NextResponse.json({ error: 'Esta partida no es tuya o no existe.' }, { status: 404 });
    }
    const body = (await req.json()) as Partial<Analisis>;
    const posiciones = Array.isArray(body.posiciones) ? body.posiciones.map(limpiar) : [];
    if (
      !Number.isInteger(body.profundidad) ||
      posiciones.length !== partida.jugadas.length + 1 ||
      posiciones.some((p) => p === null)
    ) {
      return NextResponse.json({ error: 'Análisis inválido.' }, { status: 400 });
    }
    await guardarAnalisis(params.id, {
      profundidad: body.profundidad!,
      posiciones: posiciones as Valoracion[],
    });
    return NextResponse.json({ ok: true });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
