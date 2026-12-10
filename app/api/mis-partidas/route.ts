import { NextResponse } from 'next/server';
import { HUB_SERVIDOR } from '@/lib/hub';
import { listarPartidas } from '@/lib/partidasGuardadas';
import { usuarioDeSesionHub } from '@/lib/sesionHub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const usuario = await usuarioDeSesionHub(req.headers.get('cookie'), HUB_SERVIDOR);
    if (!usuario) {
      return NextResponse.json({ error: 'Entra con tu cuenta del hub.' }, { status: 401 });
    }
    return NextResponse.json({ partidas: await listarPartidas(usuario.id) });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
