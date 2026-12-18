/** Meio de transporte de um participante. */
export type Modo = 'carro' | 'transporte' | 'pe' | 'bike';

export const MODOS: readonly Modo[] = ['carro', 'transporte', 'pe', 'bike'];

export const ROTULO_MODO: Record<Modo, string> = {
  carro: 'Carro',
  transporte: 'Transporte público',
  pe: 'A pé',
  bike: 'Bicicleta',
};

export interface Coord {
  lat: number;
  lng: number;
}

export interface Participante {
  id: string;
  nome: string;
  origem: Coord;
  modo: Modo;
}

export interface Lugar {
  id: string;
  nome: string;
  coord: Coord;
  endereco?: string;
  categoria?: string;
  avaliacao?: number;
  totalAvaliacoes?: number;
  /** Link para abrir o lugar no serviço de mapas de origem. */
  link?: string;
  /** Provedor que devolveu o lugar: osm, google ou mock. */
  fonte: string;
}

/**
 * Como o grupo prefere equilibrar a escolha:
 * - justo: ninguém deve viajar muito mais que os outros (pesa o maior tempo);
 * - equilibrado: meio-termo (padrão);
 * - total: o grupo como um todo viaja menos (pesa a média).
 */
export type Criterio = 'justo' | 'equilibrado' | 'total';

export const PESOS: Record<Criterio, { maior: number; media: number }> = {
  justo: { maior: 0.8, media: 0.2 },
  equilibrado: { maior: 0.6, media: 0.4 },
  total: { maior: 0.2, media: 0.8 },
};

export const ROTULO_CRITERIO: Record<Criterio, string> = {
  justo: 'Mais justo para todos',
  equilibrado: 'Equilibrado',
  total: 'Menos viagem no total',
};

export interface ResultadoLugar {
  lugar: Lugar;
  /** Minutos de viagem por id de participante. */
  tempos: Record<string, number>;
  /** Maior tempo do grupo, em minutos. */
  maior: number;
  /** Tempo médio do grupo, em minutos. */
  media: number;
  /** Diferença entre o maior e o menor tempo, em minutos. */
  diferenca: number;
  /** Nota final: menor é melhor. */
  nota: number;
  /** true quando algum tempo foi estimado sem rota real. */
  estimado: boolean;
}

/** Matriz de tempos: tempos[i][j] = minutos do participante i até o lugar j (null = sem rota). */
export type MatrizTempos = (number | null)[][];
