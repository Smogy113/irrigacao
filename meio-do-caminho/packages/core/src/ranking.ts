import { distanciaKm } from './geo';
import type { Criterio, Lugar, MatrizTempos, Participante, ResultadoLugar } from './types';
import { PESOS } from './types';

/** Nota de um local (menor é melhor) a partir do maior tempo e da média. */
export function nota(maior: number, media: number, criterio: Criterio = 'equilibrado'): number {
  const p = PESOS[criterio];
  return Math.round((p.maior * maior + p.media * media) * 10) / 10;
}

/**
 * Pré-filtra candidatos pela distância em linha reta, antes de pedir a matriz
 * de tempos (que custa uma consulta por par pessoa × local).
 */
export function preselecionar(
  lugares: Lugar[],
  participantes: Participante[],
  limite = 15,
  criterio: Criterio = 'equilibrado',
): Lugar[] {
  if (participantes.length === 0) return lugares.slice(0, limite);
  return lugares
    .map((lugar) => {
      const d = participantes.map((p) => distanciaKm(p.origem, lugar.coord));
      const maior = Math.max(...d);
      const media = d.reduce((s, v) => s + v, 0) / d.length;
      return { lugar, n: nota(maior, media, criterio) };
    })
    .sort((a, b) => a.n - b.n)
    .slice(0, limite)
    .map((x) => x.lugar);
}

/**
 * Ordena os locais pela nota de justiça. Locais onde alguém não tem rota são
 * descartados. Empate: melhor avaliação primeiro.
 */
export function rankear(
  lugares: Lugar[],
  participantes: Participante[],
  matriz: MatrizTempos,
  criterio: Criterio = 'equilibrado',
  estimados: boolean[][] = [],
): ResultadoLugar[] {
  const resultados: ResultadoLugar[] = [];
  lugares.forEach((lugar, j) => {
    const tempos: Record<string, number> = {};
    const lista: number[] = [];
    let estimado = false;
    for (let i = 0; i < participantes.length; i++) {
      const t = matriz[i]?.[j];
      if (t === null || t === undefined || !Number.isFinite(t)) return;
      const minutos = Math.max(1, Math.round(t));
      tempos[participantes[i]!.id] = minutos;
      lista.push(minutos);
      if (estimados[i]?.[j]) estimado = true;
    }
    if (lista.length === 0) return;
    const maior = Math.max(...lista);
    const menor = Math.min(...lista);
    const media = Math.round((lista.reduce((s, v) => s + v, 0) / lista.length) * 10) / 10;
    resultados.push({
      lugar,
      tempos,
      maior,
      media,
      diferenca: maior - menor,
      nota: nota(maior, media, criterio),
      estimado,
    });
  });
  return resultados.sort(
    (a, b) => a.nota - b.nota || (b.lugar.avaliacao ?? 0) - (a.lugar.avaliacao ?? 0),
  );
}

/** Conta votos e devolve o id mais votado (empate: o que aparece primeiro na ordem dada). */
export function apurarVotos(
  votos: Record<string, string>,
  ordem: string[] = [],
): { contagem: Record<string, number>; vencedor: string | null } {
  const contagem: Record<string, number> = {};
  for (const lugarId of Object.values(votos)) contagem[lugarId] = (contagem[lugarId] ?? 0) + 1;
  let vencedor: string | null = null;
  let max = 0;
  const candidatos = [...ordem, ...Object.keys(contagem).filter((k) => !ordem.includes(k))];
  for (const id of candidatos) {
    const n = contagem[id] ?? 0;
    if (n > max) {
      max = n;
      vencedor = id;
    }
  }
  return { contagem, vencedor };
}
