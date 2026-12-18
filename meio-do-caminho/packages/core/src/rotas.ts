import { distanciaKm } from './geo';
import type { Coord } from './types';

/** Trajeto de uma pessoa até um lugar, seguindo as ruas. */
export interface Rota {
  /** Pontos do trajeto, da origem ao destino. */
  coords: Coord[];
  minutos: number;
  km: number;
  /** true quando não veio de um serviço de rotas (linha reta estimada). */
  estimado: boolean;
}

/** Decodifica o formato "encoded polyline" do Google (precisão 5). */
export function decodificarPolyline(texto: string, precisao = 5): Coord[] {
  const fator = 10 ** precisao;
  const pontos: Coord[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const lerNumero = () => {
    let resultado = 0;
    let deslocamento = 0;
    let byte: number;
    do {
      byte = texto.charCodeAt(i++) - 63;
      resultado |= (byte & 0x1f) << deslocamento;
      deslocamento += 5;
    } while (byte >= 0x20);
    return resultado & 1 ? ~(resultado >> 1) : resultado >> 1;
  };
  while (i < texto.length) {
    lat += lerNumero();
    lng += lerNumero();
    pontos.push({ lat: lat / fator, lng: lng / fator });
  }
  return pontos;
}

/** Comprimento de um trajeto, em km. */
export function comprimentoKm(coords: Coord[]): number {
  let km = 0;
  for (let i = 1; i < coords.length; i++) km += distanciaKm(coords[i - 1]!, coords[i]!);
  return km;
}

/**
 * Remove o começo do trajeto até ele se afastar `metros` da origem, para os
 * outros participantes não descobrirem o endereço exato de quem sai dali.
 */
export function ocultarInicio(coords: Coord[], origem: Coord, metros = 600): Coord[] {
  const limite = metros / 1000;
  const i = coords.findIndex((c) => distanciaKm(c, origem) > limite);
  if (i === -1) return coords.slice(-1);
  return coords.slice(i);
}

/** Reduz pontos muito próximos (trajetos longos podem ter milhares). */
export function simplificar(coords: Coord[], minimoMetros = 15): Coord[] {
  if (coords.length <= 2) return coords;
  const limite = minimoMetros / 1000;
  const saida: Coord[] = [coords[0]!];
  for (let i = 1; i < coords.length - 1; i++) {
    if (distanciaKm(saida.at(-1)!, coords[i]!) >= limite) saida.push(coords[i]!);
  }
  saida.push(coords.at(-1)!);
  return saida;
}
