import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { z } from 'zod';
import { calcularBusca } from './busca';
import { rotaComCache, rotasDoGrupo } from './rotas';
import type { Provedor } from './providers';
import { ErroRegra, publico, Store } from './store';

const coord = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
const modo = z.enum(['carro', 'transporte', 'pe', 'bike']);
const nome = z.string().trim().min(1).max(40);

const esquemas = {
  criar: z.object({ nome: z.string().trim().min(1).max(80), quando: z.string().max(40).optional() }),
  entrar: z.object({ nome, origem: coord, modo }),
  atualizar: z.object({ nome: nome.optional(), origem: coord.optional(), modo: modo.optional() }),
  busca: z.object({
    termo: z.string().trim().min(2).max(60),
    criterio: z.enum(['justo', 'equilibrado', 'total']).default('equilibrado'),
  }),
  voto: z.object({ lugarId: z.string().max(200).nullable() }),
  rota: z.object({ lugar: z.string().min(1).max(200) }),
  geocode: z.object({
    q: z.string().trim().min(3).max(200),
    lat: z.coerce.number().optional(),
    lng: z.coerce.number().optional(),
  }),
};

export interface OpcoesApp {
  provedor: Provedor;
  store?: Store;
  /** Pasta com o app web compilado (apps/web/dist). */
  pastaWeb?: string;
  logger?: boolean;
}

export function criarApp({ provedor, store = new Store(), pastaWeb, logger = false }: OpcoesApp) {
  const app = Fastify({ logger, trustProxy: true });
  const buscando = new Set<string>();
  const ultimaBusca = new Map<string, number>();

  app.setErrorHandler((erro, _req, reply) => {
    if (erro instanceof z.ZodError) {
      return reply.status(400).send({ erro: 'Dados inválidos', detalhes: erro.issues.map((i) => i.message) });
    }
    if (erro instanceof ErroRegra) return reply.status(erro.status).send({ erro: erro.message });
    app.log.error(erro);
    return reply.status(502).send({ erro: 'Falha ao consultar o serviço de mapas. Tente de novo.' });
  });

  const token = (req: FastifyRequest) => req.headers['x-participante-token'] as string | undefined;
  type P = { id: string; pid: string };

  app.get('/api/saude', async () => ({ ok: true, provedor: provedor.nome }));

  app.post('/api/encontros', async (req, reply) => {
    const d = esquemas.criar.parse(req.body);
    const e = store.criar(d.nome, d.quando);
    return reply.status(201).send(publico(e));
  });

  app.get<{ Params: { id: string } }>('/api/encontros/:id', async (req) => publico(store.obter(req.params.id)));

  app.get<{ Params: { codigo: string } }>('/api/codigo/:codigo', async (req) => ({
    id: store.idPorCodigo(req.params.codigo),
  }));

  app.post<{ Params: { id: string } }>('/api/encontros/:id/participantes', async (req, reply) => {
    const d = esquemas.entrar.parse(req.body);
    const p = store.entrar(req.params.id, d);
    return reply.status(201).send({
      participante: { id: p.id, token: p.token },
      encontro: publico(store.obter(req.params.id)),
    });
  });

  app.patch<{ Params: P }>('/api/encontros/:id/participantes/:pid', async (req) => {
    const e = store.obter(req.params.id);
    const p = store.autenticar(e, req.params.pid, token(req));
    store.atualizar(e, p, esquemas.atualizar.parse(req.body));
    return publico(e);
  });

  app.delete<{ Params: P }>('/api/encontros/:id/participantes/:pid', async (req) => {
    const e = store.obter(req.params.id);
    store.sair(e, store.autenticar(e, req.params.pid, token(req)));
    return publico(e);
  });

  app.post<{ Params: P }>('/api/encontros/:id/participantes/:pid/busca', async (req) => {
    const e = store.obter(req.params.id);
    const p = store.autenticar(e, req.params.pid, token(req));
    const d = esquemas.busca.parse(req.body);
    if (buscando.has(e.id)) throw new ErroRegra('Já existe uma busca em andamento', 429);
    if (Date.now() - (ultimaBusca.get(e.id) ?? 0) < 3000) throw new ErroRegra('Aguarde alguns segundos', 429);
    buscando.add(e.id);
    try {
      const busca = await calcularBusca(provedor, e.participantes, d.termo, d.criterio, p.nome);
      store.salvarBusca(e, busca);
      return publico(e);
    } finally {
      buscando.delete(e.id);
      ultimaBusca.set(e.id, Date.now());
    }
  });

  app.put<{ Params: P }>('/api/encontros/:id/participantes/:pid/voto', async (req) => {
    const e = store.obter(req.params.id);
    const p = store.autenticar(e, req.params.pid, token(req));
    store.votar(e, p, esquemas.voto.parse(req.body).lugarId);
    return publico(e);
  });

  function lugarDaBusca(e: ReturnType<Store['obter']>, lugarId: string) {
    const r = e.busca?.resultados.find((x) => x.lugar.id === lugarId);
    if (!r) throw new ErroRegra('Lugar fora da lista', 404);
    return r.lugar;
  }

  /** Trajetos pelas ruas de todos até um lugar (começo escondido, para não revelar endereços). */
  app.get<{ Params: { id: string } }>('/api/encontros/:id/rotas', async (req) => {
    const e = store.obter(req.params.id);
    const lugar = lugarDaBusca(e, esquemas.rota.parse(req.query).lugar);
    return { lugarId: lugar.id, rotas: await rotasDoGrupo(provedor, e.participantes, lugar.coord) };
  });

  /** O trajeto completo de quem pede, desde a porta de casa. */
  app.get<{ Params: P }>('/api/encontros/:id/participantes/:pid/rota', async (req) => {
    const e = store.obter(req.params.id);
    const p = store.autenticar(e, req.params.pid, token(req));
    const lugar = lugarDaBusca(e, esquemas.rota.parse(req.query).lugar);
    const rota = await rotaComCache(provedor, p.origem, lugar.coord, p.modo);
    return { ...rota, participanteId: p.id, inicioOculto: false };
  });

  app.get('/api/geocode', async (req) => {
    const d = esquemas.geocode.parse(req.query);
    const perto = d.lat !== undefined && d.lng !== undefined ? { lat: d.lat, lng: d.lng } : undefined;
    return provedor.geocodificar(d.q, perto);
  });

  /** Atualizações em tempo real (Server-Sent Events). */
  app.get<{ Params: { id: string } }>('/api/encontros/:id/eventos', (req, reply: FastifyReply) => {
    const e = store.obter(req.params.id);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    const enviar = (dados: unknown) => res.write(`data: ${JSON.stringify(dados)}\n\n`);
    enviar(publico(e));
    const parar = store.ouvir(e.id, enviar);
    const pulso = setInterval(() => res.write(': ping\n\n'), 25000);
    req.raw.on('close', () => {
      parar();
      clearInterval(pulso);
    });
  });

  const pasta =
    pastaWeb ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'dist');
  if (existsSync(pasta)) {
    app.register(fastifyStatic, { root: pasta });
    app.setNotFoundHandler((req, reply) => {
      const caminho = req.url.split('?')[0] ?? '';
      // Rotas do app (sem extensão) abrem o index.html; arquivos que não existem dão 404.
      if (req.method === 'GET' && !caminho.startsWith('/api/') && !/\.[a-z0-9]+$/i.test(caminho)) {
        return reply.sendFile('index.html');
      }
      return reply.status(404).send({ erro: 'Não encontrado' });
    });
  }

  const faxina = setInterval(() => store.limpar(), 10 * 60_000);
  faxina.unref();
  app.addHook('onClose', async () => clearInterval(faxina));

  return app;
}
