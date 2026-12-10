import { NextResponse } from 'next/server';
import { HUB_SERVIDOR } from '@/lib/hub';
import { leerPartida } from '@/lib/partidasGuardadas';
import { usuarioDeSesionHub } from '@/lib/sesionHub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    const usuario = await usuarioDeSesionHub(req.headers.get('cookie'), HUB_SERVIDOR);
    if (!usuario) {
      return NextResponse.json({ error: 'Entra con tu cuenta del hub.' }, { status: 401 });
    }
    const partida = await leerPartida(params.id, usuario.id);
    if (!partida) {
      return NextResponse.json({ error: 'Esta partida no es tuya o no existe.' }, { status: 404 });
    }
    return NextResponse.json({ partida });
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
