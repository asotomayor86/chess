// Niveles del bot, de más fácil a más difícil. El `id` es el del jugador bot en el
// hub (src/lib/bots.ts de su repo). Stockfish, incluso en su ajuste más flojo, es demasiado fuerte
// para quien está aprendiendo: en los niveles fáciles el bot juega además una
// jugada legal al azar con probabilidad `azar`.
export interface Nivel {
  id: string;
  nombre: string;
  descripcion: string;
  azar: number; // 0..1
  habilidad: number; // opción UCI "Skill Level" (0..20)
  busqueda: string; // argumentos de "go"
}

export const NIVELES: Nivel[] = [
  {
    id: 'bot-mochibot',
    nombre: 'Mochibot',
    descripcion: 'Para empezar: se despista muy a menudo.',
    azar: 0.6,
    habilidad: 0,
    busqueda: 'depth 1',
  },
  {
    id: 'bot-ziggybot',
    nombre: 'Ziggybot',
    descripcion: 'Comete errores de vez en cuando.',
    azar: 0.25,
    habilidad: 0,
    busqueda: 'depth 3',
  },
  {
    id: 'bot-suribot',
    nombre: 'Suribot',
    descripcion: 'No regala piezas fácilmente.',
    azar: 0,
    habilidad: 4,
    busqueda: 'depth 6',
  },
  {
    id: 'bot-freyabot',
    nombre: 'Freyabot',
    descripcion: 'Exige jugar con cuidado.',
    azar: 0,
    habilidad: 11,
    busqueda: 'depth 10',
  },
  {
    id: 'bot-ragnarbot',
    nombre: 'Ragnarbot',
    descripcion: 'Stockfish sin frenos.',
    azar: 0,
    habilidad: 20,
    busqueda: 'movetime 1500',
  },
];
