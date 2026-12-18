import { distanciaKm, estimarMinutos, type Coord, type Modo, type Rota } from '@mdc/core';
import type { MatrizResultado } from './types';

export class ErroProvedor extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** fetch com tempo-limite e erro claro quando o serviço responde mal. */
export async function buscarJson<T>(url: string, init: RequestInit = {}, ms = 15000): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(ms) });
  if (!res.ok) {
    const corpo = await res.text().catch(() => '');
    throw new ErroProvedor(`${new URL(url).host} respondeu ${res.status}: ${corpo.slice(0, 200)}`, res.status);
  }
  return (await res.json()) as T;
}

/** Matriz inteira estimada pela distância (reserva quando não há serviço de rotas). */
export function matrizEstimada(origens: Coord[], destinos: Coord[], modo: Modo): MatrizResultado {
  return {
    minutos: origens.map((o) => destinos.map((d) => estimarMinutos(o, d, modo))),
    estimado: origens.map(() => destinos.map(() => true)),
  };
}

/** Trajeto de reserva: linha reta com tempo estimado. */
export function rotaEstimada(origem: Coord, destino: Coord, modo: Modo): Rota {
  return {
    coords: [origem, destino],
    minutos: estimarMinutos(origem, destino, modo),
    km: Math.round(distanciaKm(origem, destino) * 1.35 * 10) / 10,
    estimado: true,
  };
}
