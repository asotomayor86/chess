'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Boton } from '@/components/ui/Boton';
import { Partida } from '@/components/Partida';
import { turno, type Color } from '@/lib/ajedrez';
import { crearPartidaBot, enviarResultadoBot, ErrorBot } from '@/lib/bot';
import { crearMotor, type Motor } from '@/lib/motor';
import { NIVELES, type Nivel } from '@/lib/niveles';
import { ruta } from '@/lib/rutas';
import { miColor, useStore } from '@/lib/store';

const FUENTE_MOTOR = 'https://github.com/nmrugg/stockfish.js/tree/v19.0.2';
// El bot no contesta al instante, para que dé tiempo a seguir la partida.
const PAUSA_BOT_MS = 600;

type Registro =
  | { tipo: 'enviando' | 'hecho' }
  | { tipo: 'error'; mensaje: string; sinSesion: boolean; reintentable: boolean };

function falloDe(e: unknown): Extract<Registro, { tipo: 'error' }> {
  return {
    tipo: 'error',
    mensaje: e instanceof Error ? e.message : String(e),
    sinSesion: e instanceof ErrorBot && e.sinSesion,
    reintentable: !(e instanceof ErrorBot) || e.reintentable,
  };
}

function AvisoMotor() {
  return (
    <p className="text-center text-xs text-crema/40">
      Motor: Stockfish.js 19, software libre (
      <a className="underline" href={ruta('/stockfish/Copying.txt')} target="_blank" rel="noreferrer">
        GPL-3.0
      </a>
      ,{' '}
      <a className="underline" href={FUENTE_MOTOR} target="_blank" rel="noreferrer">
        código fuente
      </a>
      ).
    </p>
  );
}

export default function PaginaBot() {
  const router = useRouter();
  const estado = useStore((s) => s.estado);
  const iniciarBot = useStore((s) => s.iniciarBot);
  const moverBot = useStore((s) => s.moverBot);
  const abandonar = useStore((s) => s.abandonar);

  const [nivel, setNivel] = useState<Nivel>(NIVELES[1]);
  const [color, setColor] = useState<Color | 'azar'>('w');
  // Id de la partida en el backend; null mientras se elige nivel.
  const [partidaId, setPartidaId] = useState<string | null>(null);
  const [empezando, setEmpezando] = useState(false);
  const [falloInicio, setFalloInicio] = useState<ReturnType<typeof falloDe> | null>(null);
  const [registro, setRegistro] = useState<Registro | null>(null);
  const jugando = partidaId !== null;
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const motorRef = useRef<Motor | null>(null);

  // El motor vive mientras se está en la página.
  useEffect(
    () => () => {
      motorRef.current?.cerrar();
      motorRef.current = null;
    },
    [],
  );

  // Turno del bot: pedimos jugada y la aplicamos si la posición no ha cambiado.
  const fen = estado?.fen;
  const leTocaAlBot =
    jugando && !!estado && !estado.fin && turno(estado.fen) !== miColor(estado, 0);

  useEffect(() => {
    if (!leTocaAlBot || !fen) return;
    let cancelado = false;
    setError(null);
    const motor = (motorRef.current ??= crearMotor());
    const pausa = new Promise((r) => setTimeout(r, PAUSA_BOT_MS));
    Promise.all([motor.jugada(fen, nivel), pausa])
      .then(([j]) => {
        if (!cancelado) moverBot(j.from, j.to, j.promocion);
      })
      .catch((e: unknown) => {
        // Descartamos el worker roto: "Reintentar" crea uno nuevo.
        motor.cerrar();
        if (motorRef.current === motor) motorRef.current = null;
        if (!cancelado) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelado = true;
    };
  }, [leTocaAlBot, fen, nivel, intento, moverBot]);

  // Envía el resultado al terminar. Si se cierra la página a medias, no se envía.
  const registrar = (id: string) => {
    const final = useStore.getState().estado;
    if (!final?.fin) return;
    setRegistro({ tipo: 'enviando' });
    enviarResultadoBot(id, final.historial, final.fin.tipo === 'abandono')
      .then(() => setRegistro({ tipo: 'hecho' }))
      .catch((e: unknown) => setRegistro(falloDe(e)));
  };
  const registradaRef = useRef<string | null>(null);
  const terminada = !!estado?.fin;
  useEffect(() => {
    if (!partidaId || !terminada || registradaRef.current === partidaId) return;
    registradaRef.current = partidaId;
    registrar(partidaId);
  }, [partidaId, terminada]);

  const empezar = async () => {
    const mio: Color = color === 'azar' ? (Math.random() < 0.5 ? 'w' : 'b') : color;
    setEmpezando(true);
    setFalloInicio(null);
    try {
      const id = await crearPartidaBot(nivel.id, mio);
      setError(null);
      setRegistro(null);
      iniciarBot(mio, nivel.nombre);
      setPartidaId(id);
    } catch (e: unknown) {
      setPartidaId(null);
      setFalloInicio(falloDe(e));
    } finally {
      setEmpezando(false);
    }
  };

  const entrar = () => router.push('/acceso?volver=/bot');

  if (!jugando || !estado) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-4 py-10">
        <div className="rounded-xl border border-white/10 bg-tablaPanel p-6 shadow-panel">
          <h1 className="text-center font-title text-2xl text-crema">Jugar contra el bot</h1>
          <p className="mt-1 text-center text-sm text-crema/60">
            El resultado cuenta en las estadísticas del hub. Abandonar es derrota; si
            sales sin acabar, no cuenta.
          </p>

          <p className="mt-5 text-sm text-crema/80">Nivel</p>
          <div className="mt-2 flex flex-col gap-2">
            {NIVELES.map((n, i) => (
              <Boton
                key={n.id}
                variante={n.id === nivel.id ? 'primario' : 'secundario'}
                aria-pressed={n.id === nivel.id}
                className="flex items-center gap-3 !px-2 text-left"
                onClick={() => setNivel(n)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ruta(`/bots/${n.id.replace('bot-', '')}.svg`)}
                  alt=""
                  width={56}
                  height={56}
                  className="shrink-0"
                />
                <span>
                  {i + 1} · {n.nombre}
                  <span className="block text-xs font-normal opacity-70">
                    {n.descripcion} <span className="whitespace-nowrap">Elo aprox.: {n.elo}</span>
                  </span>
                </span>
              </Boton>
            ))}
          </div>

          <p className="mt-5 text-sm text-crema/80">Tu color</p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(
              [
                ['w', '♔ Blancas'],
                ['b', '♚ Negras'],
                ['azar', '🎲 Sorteo'],
              ] as const
            ).map(([valor, texto]) => (
              <Boton
                key={valor}
                variante={color === valor ? 'primario' : 'secundario'}
                aria-pressed={color === valor}
                onClick={() => setColor(valor)}
              >
                {texto}
              </Boton>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-2">
            {falloInicio && (
              <div className="rounded-md border border-jaque/50 bg-jaque/15 p-2 text-center text-sm">
                <p className="text-crema">{falloInicio.mensaje}</p>
                {falloInicio.sinSesion && (
                  <Boton variante="secundario" className="mt-2" onClick={entrar}>
                    Entrar
                  </Boton>
                )}
              </div>
            )}
            <Boton variante="primario" onClick={empezar} disabled={empezando}>
              {empezando ? 'Preparando…' : 'Empezar'}
            </Boton>
            <Boton variante="fantasma" onClick={() => router.push('/')}>
              Volver
            </Boton>
          </div>
        </div>
        <AvisoMotor />
      </main>
    );
  }

  const cambiarNivel = () => setPartidaId(null);

  return (
    <main className="min-h-screen">
      <Partida
        controles={
          <>
            {error && (
              <div className="rounded-md border border-jaque/50 bg-jaque/15 p-2 text-center text-sm">
                <p className="mb-2 text-crema">{error}</p>
                <Boton variante="secundario" onClick={() => setIntento((i) => i + 1)}>
                  Reintentar
                </Boton>
              </div>
            )}
            {!estado.fin && (
              <div className="flex gap-2">
                <Boton variante="secundario" className="flex-1" onClick={cambiarNivel}>
                  Salir (no cuenta)
                </Boton>
                <Boton
                  variante="peligro"
                  className="flex-1"
                  onClick={() => {
                    if (window.confirm('Abandonar cuenta como derrota. ¿Seguro?')) abandonar();
                  }}
                >
                  Abandonar
                </Boton>
              </div>
            )}
          </>
        }
        finExtra={
          <>
            <p className="text-xs text-crema/60">
              {registro?.tipo === 'hecho'
                ? 'Resultado registrado en el hub.'
                : registro?.tipo === 'error'
                  ? registro.mensaje
                  : 'Registrando resultado…'}
            </p>
            {registro?.tipo === 'error' && registro.sinSesion && (
              // En otra pestaña, para no perder la partida pendiente de registrar.
              <a className="text-sm underline" href={ruta('/acceso')} target="_blank" rel="noreferrer">
                Entrar en otra pestaña
              </a>
            )}
            {registro?.tipo === 'error' && registro.reintentable && (
              <Boton variante="secundario" onClick={() => registrar(partidaId!)}>
                Reintentar registro
              </Boton>
            )}
            <Boton variante="primario" onClick={empezar} disabled={empezando}>
              Revancha
            </Boton>
            <Boton variante="secundario" onClick={cambiarNivel}>
              Cambiar nivel
            </Boton>
            <Boton variante="fantasma" onClick={() => router.push('/partidas')}>
              Mis partidas
            </Boton>
          </>
        }
      />
      <AvisoMotor />
    </main>
  );
}
