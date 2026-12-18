import {
  centro,
  preselecionar,
  raioBuscaMetros,
  rankear,
  type Criterio,
  type Lugar,
  type Modo,
  type Participante,
} from '@mdc/core';
import type { Provedor } from './providers';
import type { Busca } from './store';

const CACHE_MS = 10 * 60_000;
const cache = new Map<string, { em: number; lugares: Lugar[] }>();

async function lugaresComCache(provedor: Provedor, termo: string, c: { lat: number; lng: number }, raio: number) {
  const chave = `${provedor.nome}|${termo.toLowerCase()}|${c.lat.toFixed(3)}|${c.lng.toFixed(3)}|${raio}`;
  const hit = cache.get(chave);
  if (hit && Date.now() - hit.em < CACHE_MS) return hit.lugares;
  const lugares = await provedor.buscarLugares(termo, c, raio);
  cache.set(chave, { em: Date.now(), lugares });
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
  return lugares;
}

/**
 * O cálculo do ponto de encontro:
 * 1. centro do grupo; 2. lugares em volta (amplia o raio se vierem poucos);
 * 3. pré-seleção pela distância; 4. matriz de tempos por meio de transporte;
 * 5. ranking pela nota de justiça.
 */
export async function calcularBusca(
  provedor: Provedor,
  participantes: Participante[],
  termo: string,
  criterio: Criterio,
  por: string,
): Promise<Busca> {
  if (participantes.length === 0) throw new Error('Ninguém informou a localização ainda');
  const origens = participantes.map((p) => p.origem);
  const c = centro(origens);
  let raio = raioBuscaMetros(c, origens);
  let lugares = await lugaresComCache(provedor, termo, c, raio);
  for (let tentativa = 0; lugares.length < 5 && tentativa < 2; tentativa++) {
    raio = Math.min(raio * 2, 20000);
    lugares = await lugaresComCache(provedor, termo, c, raio);
  }

  const candidatos = preselecionar(lugares, participantes, 15, criterio);
  const destinos = candidatos.map((l) => l.coord);
  const minutos: (number | null)[][] = participantes.map(() => destinos.map(() => null));
  const estimados: boolean[][] = participantes.map(() => destinos.map(() => false));

  if (destinos.length) {
    const porModo = new Map<Modo, number[]>();
    participantes.forEach((p, i) => porModo.set(p.modo, [...(porModo.get(p.modo) ?? []), i]));
    await Promise.all(
      [...porModo].map(async ([modo, indices]) => {
        const r = await provedor.matriz(
          indices.map((i) => origens[i]!),
          destinos,
          modo,
        );
        indices.forEach((i, k) => {
          minutos[i] = r.minutos[k]!;
          estimados[i] = r.estimado[k]!;
        });
      }),
    );
  }

  return {
    termo,
    criterio,
    centro: c,
    raioMetros: raio,
    resultados: rankear(candidatos, participantes, minutos, criterio, estimados).slice(0, 10),
    participantes: participantes.map((p) => p.id),
    em: Date.now(),
    por,
  };
}
