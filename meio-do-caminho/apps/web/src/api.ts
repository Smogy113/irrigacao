import type { Coord, Criterio, Modo, ResultadoLugar, Rota } from '@mdc/core';

export interface ParticipantePublico {
  id: string;
  nome: string;
  modo: Modo;
  /** Aproximada (~1 km) para os outros. */
  origem: Coord;
}

export interface BuscaPublica {
  termo: string;
  criterio: Criterio;
  centro: Coord;
  raioMetros: number;
  resultados: ResultadoLugar[];
  em: number;
  por: string;
  desatualizada: boolean;
}

export interface EncontroPublico {
  id: string;
  codigo: string;
  nome: string;
  quando?: string;
  expiraEm: number;
  versao: number;
  participantes: ParticipantePublico[];
  centro: Coord | null;
  busca: BuscaPublica | null;
  votos: Record<string, string>;
  contagem: Record<string, number>;
  vencedor: string | null;
}

export interface RotaPublica extends Rota {
  participanteId: string;
  /** true quando o começo foi escondido para proteger o endereço. */
  inicioOculto: boolean;
}

export interface Credencial {
  id: string;
  token: string;
}

async function pedir<T>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...resto } = init;
  const r = await fetch(url, {
    ...resto,
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : undefined,
  });
  const corpo = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((corpo as { erro?: string }).erro ?? `Erro ${r.status}`);
  return corpo as T;
}

const comToken = (c: Credencial) => ({ 'x-participante-token': c.token });

export const api = {
  criar: (nome: string, quando?: string) =>
    pedir<EncontroPublico>('/api/encontros', { method: 'POST', json: { nome, quando } }),

  obter: (id: string) => pedir<EncontroPublico>(`/api/encontros/${id}`),

  idPorCodigo: (codigo: string) =>
    pedir<{ id: string }>(`/api/codigo/${encodeURIComponent(codigo.trim())}`).then((r) => r.id),

  entrar: (id: string, dados: { nome: string; origem: Coord; modo: Modo }) =>
    pedir<{ participante: Credencial; encontro: EncontroPublico }>(`/api/encontros/${id}/participantes`, {
      method: 'POST',
      json: dados,
    }),

  atualizar: (id: string, c: Credencial, dados: Partial<{ nome: string; origem: Coord; modo: Modo }>) =>
    pedir<EncontroPublico>(`/api/encontros/${id}/participantes/${c.id}`, {
      method: 'PATCH',
      headers: comToken(c),
      json: dados,
    }),

  sair: (id: string, c: Credencial) =>
    pedir<EncontroPublico>(`/api/encontros/${id}/participantes/${c.id}`, {
      method: 'DELETE',
      headers: comToken(c),
    }),

  buscar: (id: string, c: Credencial, termo: string, criterio: Criterio) =>
    pedir<EncontroPublico>(`/api/encontros/${id}/participantes/${c.id}/busca`, {
      method: 'POST',
      headers: comToken(c),
      json: { termo, criterio },
    }),

  votar: (id: string, c: Credencial, lugarId: string | null) =>
    pedir<EncontroPublico>(`/api/encontros/${id}/participantes/${c.id}/voto`, {
      method: 'PUT',
      headers: comToken(c),
      json: { lugarId },
    }),

  rotas: (id: string, lugarId: string) =>
    pedir<{ lugarId: string; rotas: RotaPublica[] }>(
      `/api/encontros/${id}/rotas?lugar=${encodeURIComponent(lugarId)}`,
    ).then((r) => r.rotas),

  minhaRota: (id: string, c: Credencial, lugarId: string) =>
    pedir<RotaPublica>(`/api/encontros/${id}/participantes/${c.id}/rota?lugar=${encodeURIComponent(lugarId)}`, {
      headers: comToken(c),
    }),

  geocodificar: (q: string, perto?: Coord | null) => {
    const p = new URLSearchParams({ q });
    if (perto) {
      p.set('lat', String(perto.lat));
      p.set('lng', String(perto.lng));
    }
    return pedir<{ nome: string; coord: Coord }[]>(`/api/geocode?${p}`);
  },
};
