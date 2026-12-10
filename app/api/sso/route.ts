import { NextResponse } from 'next/server';
import { COOKIE_USER, MAX_AGE_USER, firmarUsuario } from '@/lib/hubUser';
import { HUB_SERVIDOR } from '@/lib/hub';
import { usuarioDeSesionHub } from '@/lib/sesionHub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Fija la cookie de identidad del juego. Quién eres lo dice el HUB a partir de sus
// cookies de sesión (llegan aquí porque el juego se sirve bajo su dominio): no se
// acepta ningún dato de identidad que mande el navegador.
export async function POST(req: Request) {
  try {
    const usuario = await usuarioDeSesionHub(req.headers.get('cookie'), HUB_SERVIDOR);
    if (!usuario) {
      return NextResponse.json({ error: 'Inicia sesión con tu cuenta del hub.' }, { status: 401 });
    }
    const token = await firmarUsuario({ id: usuario.id, name: usuario.name.slice(0, 40) });
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE_USER, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: MAX_AGE_USER,
    });
    return res;
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}

/** Cierra sesión: caduca la cookie de identidad. */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_USER, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
