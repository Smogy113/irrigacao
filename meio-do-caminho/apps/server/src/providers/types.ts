import type { Coord, Lugar, Modo, Rota } from '@mdc/core';

export interface ResultadoGeocode {
  nome: string;
  coord: Coord;
}

export interface MatrizResultado {
  /** Minutos: minutos[i][j] da origem i ao destino j (null = sem rota). */
  minutos: (number | null)[][];
  /** true onde o tempo foi estimado sem serviço de rotas. */
  estimado: boolean[][];
}

/** Um serviço de mapas: endereços, lugares e tempos de viagem. */
export interface Provedor {
  nome: string;
  geocodificar(texto: string, perto?: Coord): Promise<ResultadoGeocode[]>;
  buscarLugares(termo: string, centro: Coord, raioMetros: number): Promise<Lugar[]>;
  matriz(origens: Coord[], destinos: Coord[], modo: Modo): Promise<MatrizResultado>;
  /** Trajeto pelas ruas de uma origem até um destino. */
  rota(origem: Coord, destino: Coord, modo: Modo): Promise<Rota>;
}
