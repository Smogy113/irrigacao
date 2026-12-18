import { randomBytes, randomUUID } from 'node:crypto';
import {
  aproximar,
  apurarVotos,
  centro,
  type Coord,
  type Criterio,
  type Modo,
  type Participante,
  type ResultadoLugar,
} from '@mdc/core';

export const MAX_PARTICIPANTES = 12;
/** Um encontro e as localizações somem 48 h depois de criados (ou 12 h após o horário marcado). */
const VIDA_MS = 48 * 3600_000;
const APOS_HORARIO_MS = 12 * 3600_000;

interface ParticipanteInterno extends Participante {
  token: string;
  entrouEm: number;
}

export interface Busca {
  termo: string;
  criterio: Criterio;
  centro: Coord;
  raioMetros: number;
  resultados: ResultadoLugar[];
  /** Ids dos participantes considerados no cálculo. */
  participantes: string[];
  em: number;
  por: string;
}

export interface Encontro {
  id: string;
  codigo: string;
  nome: string;
  quando?: string;
  criadoEm: number;
  expiraEm: number;
  participantes: ParticipanteInterno[];
  busca?: Busca;
  /** participanteId → lugarId */
  votos: Record<string, string>;
  versao: number;
}

/** O que qualquer pessoa com o link vê: sem tokens e sem endereço exato. */
export interface EncontroPublico {
  id: string;
  codigo: string;
  nome: string;
  quando?: string;
  expiraEm: number;
  versao: number;
  participantes: { id: string; nome: string; modo: Modo; origem: Coord }[];
  centro: Coord | null;
  busca: (Omit<Busca, 'participantes'> & { desatualizada: boolean }) | null;
  votos: Record<string, string>;
  contagem: Record<string, number>;
  vencedor: string | null;
}

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function gerarCodigo(): string {
  const b = randomBytes(6);
  return Array.from(b, (x) => ALFABETO[x % ALFABETO.length]).join('');
}

export function publico(e: Encontro): EncontroPublico {
  const ordem = e.busca?.resultados.map((r) => r.lugar.id) ?? [];
  const { contagem, vencedor } = apurarVotos(e.votos, ordem);
  const ids = e.participantes.map((p) => p.id).sort().join(',');
  const busca = e.busca
    ? (({ participantes, ...resto }) => ({
        ...resto,
        desatualizada: [...participantes].sort().join(',') !== ids,
      }))(e.busca)
    : null;
  return {
    id: e.id,
    codigo: e.codigo,
    nome: e.nome,
    quando: e.quando,
    expiraEm: e.expiraEm,
    versao: e.versao,
    participantes: e.participantes.map((p) => ({
      id: p.id,
      nome: p.nome,
      modo: p.modo,
      origem: aproximar(p.origem),
    })),
    centro: e.participantes.length ? centro(e.participantes.map((p) => p.origem)) : null,
    busca,
    votos: e.votos,
    contagem,
    vencedor,
  };
}

type Ouvinte = (e: EncontroPublico) => void;

export class ErroRegra extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

/** Armazena os encontros em memória. Troque por Redis/Postgres para rodar em várias máquinas. */
export class Store {
  private encontros = new Map<string, Encontro>();
  private porCodigo = new Map<string, string>();
  private ouvintes = new Map<string, Set<Ouvinte>>();

  constructor(private agora: () => number = Date.now) {}

  criar(nome: string, quando?: string): Encontro {
    let codigo = gerarCodigo();
    while (this.porCodigo.has(codigo)) codigo = gerarCodigo();
    const criadoEm = this.agora();
    let expiraEm = criadoEm + VIDA_MS;
    const marcado = quando ? Date.parse(quando) : Number.NaN;
    if (Number.isFinite(marcado)) expiraEm = Math.max(expiraEm, marcado + APOS_HORARIO_MS);
    const e: Encontro = {
      id: randomUUID(),
      codigo,
      nome,
      quando,
      criadoEm,
      expiraEm,
      participantes: [],
      votos: {},
      versao: 1,
    };
    this.encontros.set(e.id, e);
    this.porCodigo.set(codigo, e.id);
    return e;
  }

  obter(id: string): Encontro {
    const e = this.encontros.get(id);
    if (!e || e.expiraEm < this.agora()) throw new ErroRegra('Encontro não encontrado ou expirado', 404);
    return e;
  }

  idPorCodigo(codigo: string): string {
    const id = this.porCodigo.get(codigo.toUpperCase().trim());
    if (!id) throw new ErroRegra('Código não encontrado', 404);
    this.obter(id);
    return id;
  }

  entrar(id: string, dados: { nome: string; origem: Coord; modo: Modo }) {
    const e = this.obter(id);
    if (e.participantes.length >= MAX_PARTICIPANTES) {
      throw new ErroRegra(`O encontro já tem ${MAX_PARTICIPANTES} pessoas`, 409);
    }
    const p: ParticipanteInterno = {
      id: randomUUID().slice(0, 8),
      token: randomBytes(18).toString('base64url'),
      entrouEm: this.agora(),
      ...dados,
    };
    e.participantes.push(p);
    this.mudou(e);
    return p;
  }

  autenticar(e: Encontro, participanteId: string, token: string | undefined): ParticipanteInterno {
    const p = e.participantes.find((x) => x.id === participanteId);
    if (!p || !token || p.token !== token) throw new ErroRegra('Participante não autorizado', 403);
    return p;
  }

  atualizar(e: Encontro, p: ParticipanteInterno, dados: Partial<Pick<Participante, 'nome' | 'origem' | 'modo'>>) {
    Object.assign(p, dados);
    this.mudou(e);
  }

  sair(e: Encontro, p: ParticipanteInterno) {
    e.participantes = e.participantes.filter((x) => x.id !== p.id);
    delete e.votos[p.id];
    this.mudou(e);
  }

  salvarBusca(e: Encontro, busca: Busca) {
    e.busca = busca;
    const validos = new Set(busca.resultados.map((r) => r.lugar.id));
    for (const [pid, lugarId] of Object.entries(e.votos)) if (!validos.has(lugarId)) delete e.votos[pid];
    this.mudou(e);
  }

  votar(e: Encontro, p: ParticipanteInterno, lugarId: string | null) {
    if (lugarId === null) delete e.votos[p.id];
    else {
      if (!e.busca?.resultados.some((r) => r.lugar.id === lugarId)) throw new ErroRegra('Lugar fora da lista');
      e.votos[p.id] = lugarId;
    }
    this.mudou(e);
  }

  ouvir(id: string, fn: Ouvinte): () => void {
    let set = this.ouvintes.get(id);
    if (!set) this.ouvintes.set(id, (set = new Set()));
    set.add(fn);
    return () => set!.delete(fn);
  }

  /** Remove encontros vencidos e as localizações que eles guardavam. */
  limpar(): number {
    let n = 0;
    for (const [id, e] of this.encontros) {
      if (e.expiraEm < this.agora()) {
        this.encontros.delete(id);
        this.porCodigo.delete(e.codigo);
        this.ouvintes.delete(id);
        n++;
      }
    }
    return n;
  }

  private mudou(e: Encontro) {
    e.versao++;
    const vista = publico(e);
    for (const fn of this.ouvintes.get(e.id) ?? []) fn(vista);
  }
}
