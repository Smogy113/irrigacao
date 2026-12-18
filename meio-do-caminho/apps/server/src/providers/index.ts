import { criarProvedorGoogle } from './google';
import { criarProvedorMock } from './mock';
import { criarProvedorOsm } from './osm';
import type { Provedor } from './types';

export type { Provedor, ResultadoGeocode, MatrizResultado } from './types';

/**
 * Escolhe o provedor pela variável PROVEDOR (osm | google | mock).
 * Sem PROVEDOR: google se houver GOOGLE_MAPS_API_KEY, senão osm.
 */
export function provedorDoAmbiente(env: NodeJS.ProcessEnv = process.env): Provedor {
  const chave = env.GOOGLE_MAPS_API_KEY;
  const escolha = env.PROVEDOR ?? (chave ? 'google' : 'osm');
  if (escolha === 'google') {
    if (!chave) throw new Error('PROVEDOR=google precisa de GOOGLE_MAPS_API_KEY');
    return criarProvedorGoogle(chave);
  }
  if (escolha === 'mock') return criarProvedorMock();
  if (escolha === 'osm') return criarProvedorOsm();
  throw new Error(`PROVEDOR desconhecido: ${escolha}`);
}

export { criarProvedorGoogle, criarProvedorMock, criarProvedorOsm };
