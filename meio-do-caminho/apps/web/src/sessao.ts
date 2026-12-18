import type { Coord, Modo } from '@mdc/core';
import type { Credencial } from './api';

/** O que o aparelho guarda sobre a participação em um encontro. */
export interface Sessao extends Credencial {
  nomeEncontro: string;
  nome: string;
  modo: Modo;
  /** Localização exata: só fica neste aparelho. */
  origem: Coord;
  expiraEm: number;
}

const PREFIXO = 'mdc:encontro:';

export function lerSessao(id: string): Sessao | null {
  try {
    const s = JSON.parse(localStorage.getItem(PREFIXO + id) ?? 'null') as Sessao | null;
    if (s && s.expiraEm < Date.now()) {
      localStorage.removeItem(PREFIXO + id);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function salvarSessao(id: string, s: Sessao) {
  localStorage.setItem(PREFIXO + id, JSON.stringify(s));
  localStorage.setItem('mdc:nome', s.nome);
}

export function apagarSessao(id: string) {
  localStorage.removeItem(PREFIXO + id);
}

export function ultimoNome(): string {
  return localStorage.getItem('mdc:nome') ?? '';
}

export function encontrosRecentes(): { id: string; nome: string; expiraEm: number }[] {
  const lista: { id: string; nome: string; expiraEm: number }[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith(PREFIXO)) continue;
    const id = k.slice(PREFIXO.length);
    const s = lerSessao(id);
    if (s) lista.push({ id, nome: s.nomeEncontro, expiraEm: s.expiraEm });
  }
  return lista.sort((a, b) => b.expiraEm - a.expiraEm);
}
