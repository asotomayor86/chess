'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { TableroVista } from '@/components/Tablero';
import { Boton } from '@/components/ui/Boton';
import type { Square } from '@/lib/ajedrez';
import {
  calidad,
  describirUci,
  ETIQUETA,
  posiciones,
  sanEs,
  textoValoracion,
  type DetallePartida,
} from '@/lib/analisis';
import { analizar } from '@/lib/analizador';
import { ErrorPartidas, guardarMiAnalisis, leerMiPartida } from '@/lib/misPartidas';

export default function PaginaRepeticion() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const [partida, setPartida] = useState<DetallePartida | null>(null);
  const [error, setError] = useState<{ mensaje: string; sinSesion: boolean } | null>(null);
  const [paso, setPaso] = useState(0);
  const [verMejor, setVerMejor] = useState(false);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const canceladoRef = useRef(false);

  useEffect(() => {
    canceladoRef.current = false;
    leerMiPartida(id)
      .then(setPartida)
      .catch((e: Error) =>
        setError({ mensaje: e.message, sinSesion: e instanceof ErrorPartidas && e.sinSesion }),
      );
    return () => {
      canceladoRef.current = true;
    };
  }, [id]);

  const pasos = useMemo(() => (partida ? posiciones(partida.jugadas) : []), [partida]);
  const total = partida?.jugadas.length ?? 0;

  const ir = (n: number) => {
    setVerMejor(false);
    setPaso(Math.max(0, Math.min(total, n)));
  };

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') ir(paso - 1);
      if (e.key === 'ArrowRight') ir(paso + 1);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  if (error || !partida) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 p-4">
        <p className={error ? 'text-jaque' : 'text-crema/60'}>{error?.mensaje ?? 'Cargando…'}</p>
        {error?.sinSesion && (
          <Boton
            variante="secundario"
            onClick={() => router.push(`/acceso?volver=/partidas/${id}`)}
          >
            Entrar
          </Boton>
        )}
        {error && (
          <Boton variante="fantasma" onClick={() => router.push('/partidas')}>
            Mis partidas
          </Boton>
        )}
      </main>
    );
  }

  const analisis = partida.analisis;

  const lanzarAnalisis = async () => {
    setAviso(null);
    setProgreso(0);
    try {
      const nuevo = await analizar(
        pasos,
        setProgreso,
        () => canceladoRef.current,
        partida.motivo === 'tablas-repeticion',
      );
      if (!nuevo) return;
      setPartida({ ...partida, analisis: nuevo });
      await guardarMiAnalisis(id, nuevo).catch((e: Error) =>
        setAviso(`El análisis no se ha podido guardar: ${e.message}`),
      );
    } catch (e: unknown) {
      setAviso(e instanceof Error ? e.message : String(e));
    } finally {
      setProgreso(null);
    }
  };

  const nota = analisis && paso > 0 ? calidad(analisis, pasos, paso - 1) : null;
  const antes = analisis && paso > 0 ? analisis.posiciones[paso - 1] : null;
  const mejor = nota && nota !== 'mejor' ? antes?.mejor : undefined;
  const mostrandoMejor = verMejor && !!mejor;
  const actual = pasos[mostrandoMejor ? paso - 1 : paso];
  const marcada = mostrandoMejor
    ? { from: mejor!.slice(0, 2) as Square, to: mejor!.slice(2, 4) as Square }
    : actual.from && actual.to
      ? { from: actual.from, to: actual.to }
      : null;

  const resumen = { grave: 0, error: 0, imprecision: 0 };
  if (analisis) {
    for (let i = partida.miColor === 'w' ? 0 : 1; i < total; i += 2) {
      const c = calidad(analisis, pasos, i);
      if (c === 'grave' || c === 'error' || c === 'imprecision') resumen[c] += 1;
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 p-3 md:flex-row md:items-start md:p-6">
      <div className="flex w-full flex-col gap-2 md:max-w-[640px]">
        <p className="text-sm text-crema/70">
          Contra <strong>{partida.rival}</strong> · {partida.resultado} ·{' '}
          {new Date(partida.fecha).toLocaleDateString('es-ES')}
        </p>
        <TableroVista fen={actual.fen} blancasAbajo={partida.miColor === 'w'} ultimo={marcada} />
        <div className="grid grid-cols-4 gap-2">
          <Boton variante="secundario" aria-label="Inicio" onClick={() => ir(0)}>
            ⏮
          </Boton>
          <Boton variante="secundario" aria-label="Anterior" onClick={() => ir(paso - 1)}>
            ◀
          </Boton>
          <Boton variante="secundario" aria-label="Siguiente" onClick={() => ir(paso + 1)}>
            ▶
          </Boton>
          <Boton variante="secundario" aria-label="Final" onClick={() => ir(total)}>
            ⏭
          </Boton>
        </div>
      </div>

      <div className="flex w-full flex-col gap-3 md:flex-1">
        {analisis ? (
          <div className="rounded-md border border-white/10 bg-tablaPanel p-3 text-sm">
            {nota ? (
              <>
                <p className={`font-semibold ${ETIQUETA[nota].clase}`}>
                  {sanEs(partida.jugadas[paso - 1])} · {ETIQUETA[nota].texto}
                </p>
                {mejor && (
                  <>
                    <p className="mt-1 text-crema/80">
                      La mejor era {describirUci(pasos[paso - 1].fen, mejor)}.
                    </p>
                    <Boton
                      variante="secundario"
                      className="mt-2"
                      onClick={() => setVerMejor(!verMejor)}
                    >
                      {mostrandoMejor ? 'Volver a la partida' : 'Ver en el tablero'}
                    </Boton>
                  </>
                )}
              </>
            ) : (
              <p className="text-crema/70">Avanza para revisar cada jugada.</p>
            )}
            <p className="mt-2 text-crema/60">
              Valoración: {textoValoracion(analisis.posiciones[paso])}
            </p>
            <p className="mt-2 text-xs text-crema/50">
              Tus fallos: {resumen.grave} graves · {resumen.error} errores · {resumen.imprecision}{' '}
              imprecisiones
            </p>
          </div>
        ) : (
          <Boton variante="primario" onClick={lanzarAnalisis} disabled={progreso !== null}>
            {progreso === null
              ? 'Analizar con Stockfish'
              : `Analizando… ${progreso} de ${pasos.length}`}
          </Boton>
        )}
        {aviso && <p className="text-sm text-jaque">{aviso}</p>}

        <ol className="max-h-80 overflow-y-auto rounded-md border border-white/10 bg-tablaPanel p-2 text-sm">
          {Array.from({ length: Math.ceil(total / 2) }, (_, n) => (
            <li key={n} className="grid grid-cols-[2.5rem_1fr_1fr] items-center">
              <span className="text-crema/40">{n + 1}.</span>
              {[2 * n, 2 * n + 1].map((i) => {
                if (i >= total) return <span key={i} />;
                const c = analisis ? calidad(analisis, pasos, i) : null;
                return (
                  <button
                    key={i}
                    onClick={() => ir(i + 1)}
                    className={`rounded px-2 py-0.5 text-left ${paso === i + 1 ? 'bg-acento/25' : ''} ${
                      c && ETIQUETA[c].marca ? ETIQUETA[c].clase : ''
                    }`}
                  >
                    {sanEs(partida.jugadas[i])}
                    {c && ETIQUETA[c].marca}
                  </button>
                );
              })}
            </li>
          ))}
        </ol>

        <Boton variante="fantasma" onClick={() => router.push('/partidas')}>
          Mis partidas
        </Boton>
      </div>
    </main>
  );
}
