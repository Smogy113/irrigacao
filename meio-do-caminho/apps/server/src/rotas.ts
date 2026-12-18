import { ocultarInicio, type Coord, type Modo, type Participante, type Rota } from '@mdc/core';
import type { Provedor } from './providers';

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { em: number; rota: Promise<Rota> }>();

/** Trajeto com cache de 10 minutos (o mesmo par origem → destino não é pedido de novo). */
export function rotaComCache(provedor: Provedor, origem: Coord, destino: Coord, modo: Modo): Promise<Rota> {
  const chave = [provedor.nome, modo, origem.lat, origem.lng, destino.lat, destino.lng].map(String).join('|');
  const hit = cache.get(chave);
  if (hit && Date.now() - hit.em < CACHE_MS) return hit.rota;
  const rota = provedor.rota(origem, destino, modo);
  cache.set(chave, { em: Date.now(), rota });
  rota.catch(() => cache.delete(chave));
  if (cache.size > 2000) cache.delete(cache.keys().next().value!);
  return rota;
}

export interface RotaPublica extends Rota {
  participanteId: string;
  /** true quando o começo do trajeto foi escondido para proteger o endereço. */
  inicioOculto: boolean;
}

/** Trajetos de todo o grupo até um lugar, com o começo de cada um escondido. */
export async function rotasDoGrupo(
  provedor: Provedor,
  participantes: Participante[],
  destino: Coord,
): Promise<RotaPublica[]> {
  return Promise.all(
    participantes.map(async (p) => {
      const rota = await rotaComCache(provedor, p.origem, destino, p.modo);
      return {
        ...rota,
        coords: ocultarInicio(rota.coords, p.origem),
        participanteId: p.id,
        inicioOculto: true,
      };
    }),
  );
}
