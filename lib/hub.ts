/** URL base del hub para llamadas servidor a servidor. */
export const HUB_SERVIDOR = (
  process.env.NEXT_PUBLIC_HUB_URL || 'https://one-page-to-rule-them-all.vercel.app'
).replace(/\/+$/, '');

/** Slug del ajedrez en la tabla `games` del hub. */
export const SLUG_JUEGO = 'ajedrez';
