// Verificación EN SERVIDOR de la sesión del hub. La cookie propia (aj_user) firma
// el id que manda el navegador en /api/sso, así que no sirve para atribuir
// resultados. Como el juego se sirve bajo el dominio del hub, las cookies de sesión
// de Neon Auth llegan también aquí: se las reenviamos al hub y es él quien dice
// quién es. Solo para código de servidor.
export async function usuarioDeSesionHub(
  cabeceraCookie: string | null,
  hub: string,
): Promise<{ id: string; name: string } | null> {
  const cookies = (cabeceraCookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c.split('=')[0].includes('neon-auth'))
    .join('; ');
  if (!cookies) return null;
  const r = await fetch(`${hub}/api/auth/get-session`, {
    headers: { Cookie: cookies, Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (r.status === 401) return null;
  if (!r.ok) throw new Error(`El hub no pudo comprobar la sesión (${r.status}).`);
  const data = (await r.json().catch(() => null)) as {
    user?: { id?: string; name?: string };
  } | null;
  return data?.user?.id ? { id: data.user.id, name: data.user.name || 'Jugador' } : null;
}
