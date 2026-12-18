import type { Coord, Modo } from './types';

const RAIO_TERRA_KM = 6371;
const rad = (g: number) => (g * Math.PI) / 180;
const graus = (r: number) => (r * 180) / Math.PI;

/** Distância em linha reta (km) entre dois pontos. */
export function distanciaKm(a: Coord, b: Coord): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * RAIO_TERRA_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Centro geográfico de vários pontos (média em coordenadas 3D, correto perto da linha de data). */
export function centro(pontos: Coord[]): Coord {
  if (pontos.length === 0) throw new Error('centro() precisa de pelo menos um ponto');
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of pontos) {
    const la = rad(p.lat);
    const lo = rad(p.lng);
    x += Math.cos(la) * Math.cos(lo);
    y += Math.cos(la) * Math.sin(lo);
    z += Math.sin(la);
  }
  x /= pontos.length;
  y /= pontos.length;
  z /= pontos.length;
  return { lat: graus(Math.atan2(z, Math.hypot(x, y))), lng: graus(Math.atan2(y, x)) };
}

/**
 * Raio de busca (metros) em volta do centro: metade da maior distância de um
 * participante até o centro, entre 1,5 km e 8 km.
 */
export function raioBuscaMetros(centroGrupo: Coord, origens: Coord[]): number {
  const maior = Math.max(0, ...origens.map((o) => distanciaKm(centroGrupo, o)));
  const km = Math.min(8, Math.max(1.5, maior * 0.5));
  return Math.round(km * 1000);
}

/** Velocidade média urbana aproximada (km/h) e fator de desvio das ruas. */
const VELOCIDADE_KMH: Record<Modo, number> = { carro: 28, transporte: 17, pe: 4.8, bike: 14 };
const FATOR_DESVIO = 1.35;
/** Minutos fixos somados: estacionar, esperar o ônibus etc. */
const MINUTOS_FIXOS: Record<Modo, number> = { carro: 4, transporte: 8, pe: 0, bike: 1 };

/** Estimativa de tempo (min) sem serviço de rotas, usada como reserva. */
export function estimarMinutos(a: Coord, b: Coord, modo: Modo): number {
  const km = distanciaKm(a, b) * FATOR_DESVIO;
  return Math.round((km / VELOCIDADE_KMH[modo]) * 60 + MINUTOS_FIXOS[modo]);
}

/** Arredonda uma coordenada (2 casas ≈ 1 km) para não expor o endereço exato. */
export function aproximar(c: Coord, casas = 2): Coord {
  const f = 10 ** casas;
  return { lat: Math.round(c.lat * f) / f, lng: Math.round(c.lng * f) / f };
}
