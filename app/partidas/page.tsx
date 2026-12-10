'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Boton } from '@/components/ui/Boton';
import type { ResumenPartida } from '@/lib/analisis';
import { ErrorPartidas, listarMisPartidas } from '@/lib/misPartidas';

const COLOR_RESULTADO = { victoria: 'text-acento', derrota: 'text-jaque', tablas: 'text-crema/70' };

export default function PaginaPartidas() {
  const router = useRouter();
  const [partidas, setPartidas] = useState<ResumenPartida[] | null>(null);
  const [error, setError] = useState<{ mensaje: string; sinSesion: boolean } | null>(null);

  useEffect(() => {
    listarMisPartidas()
      .then(setPartidas)
      .catch((e: Error) =>
        setError({ mensaje: e.message, sinSesion: e instanceof ErrorPartidas && e.sinSesion }),
      );
  }, []);

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-3 px-4 py-8">
      <h1 className="text-center font-title text-3xl text-crema">Mis partidas</h1>

      {error && (
        <div className="rounded-md border border-jaque/50 bg-jaque/15 p-3 text-center text-sm">
          <p>{error.mensaje}</p>
          {error.sinSesion && (
            <Boton
              variante="secundario"
              className="mt-2"
              onClick={() => router.push('/acceso?volver=/partidas')}
            >
              Entrar
            </Boton>
          )}
        </div>
      )}
      {!partidas && !error && <p className="text-center text-crema/60">Cargando…</p>}
      {partidas?.length === 0 && (
        <p className="text-center text-crema/60">Aún no hay partidas guardadas.</p>
      )}

      {partidas?.map((p) => (
        <Link
          key={p.id}
          href={`/partidas/${p.id}`}
          className="flex items-center justify-between rounded-lg border border-white/10 bg-tablaPanel px-4 py-3 transition hover:bg-black/30"
        >
          <span>
            <span className="block text-crema">
              {p.miColor === 'w' ? '♔' : '♚'} contra {p.rival}
            </span>
            <span className="block text-xs text-crema/50">
              {new Date(p.fecha).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}
              {' · '}
              {Math.ceil(p.jugadas / 2)} jugadas
              {p.analizada && ' · analizada'}
            </span>
          </span>
          <span className={`text-sm font-medium capitalize ${COLOR_RESULTADO[p.resultado]}`}>
            {p.resultado}
          </span>
        </Link>
      ))}

      <Boton variante="fantasma" onClick={() => router.push('/')}>
        Volver
      </Boton>
    </main>
  );
}
