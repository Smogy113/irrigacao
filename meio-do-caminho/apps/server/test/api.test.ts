import { afterEach, describe, expect, it } from 'vitest';
import { criarApp } from '../src/app';
import { criarProvedorMock } from '../src/providers';
import { MAX_PARTICIPANTES, Store } from '../src/store';

const apps: ReturnType<typeof criarApp>[] = [];
function novoApp(store = new Store()) {
  const app = criarApp({ provedor: criarProvedorMock(), store, pastaWeb: '/nao-existe' });
  apps.push(app);
  return app;
}
afterEach(async () => {
  await Promise.all(apps.splice(0).map((a) => a.close()));
});

async function encontroComTres(app: ReturnType<typeof criarApp>) {
  const e = (await app.inject({ method: 'POST', url: '/api/encontros', payload: { nome: 'Lanche de sexta' } })).json();
  const entrar = async (nome: string, lat: number, lng: number, modo = 'carro') =>
    (
      await app.inject({
        method: 'POST',
        url: `/api/encontros/${e.id}/participantes`,
        payload: { nome, origem: { lat, lng }, modo },
      })
    ).json().participante as { id: string; token: string };
  const ana = await entrar('Ana', -23.5614, -46.6559);
  const bruno = await entrar('Bruno', -23.5587, -46.5996, 'transporte');
  const carla = await entrar('Carla', -23.5022, -46.6252, 'bike');
  return { e, ana, bruno, carla };
}

describe('API de encontros', () => {
  it('cria um encontro, entra por código e calcula o ranking', async () => {
    const app = novoApp();
    const { e, ana } = await encontroComTres(app);

    const porCodigo = await app.inject({ url: `/api/codigo/${e.codigo.toLowerCase()}` });
    expect(porCodigo.json().id).toBe(e.id);

    const busca = await app.inject({
      method: 'POST',
      url: `/api/encontros/${e.id}/participantes/${ana.id}/busca`,
      headers: { 'x-participante-token': ana.token },
      payload: { termo: 'lanchonete', criterio: 'justo' },
    });
    expect(busca.statusCode).toBe(200);
    const pub = busca.json();
    expect(pub.busca.resultados.length).toBeGreaterThan(0);
    expect(pub.busca.por).toBe('Ana');
    const primeiro = pub.busca.resultados[0];
    expect(Object.keys(primeiro.tempos)).toHaveLength(3);
    const notas = pub.busca.resultados.map((r: { nota: number }) => r.nota);
    expect(notas).toEqual([...notas].sort((a, b) => a - b));
  });

  it('não expõe tokens nem a localização exata', async () => {
    const app = novoApp();
    const { e } = await encontroComTres(app);
    const pub = (await app.inject({ url: `/api/encontros/${e.id}` })).json();
    expect(JSON.stringify(pub)).not.toContain('token');
    expect(pub.participantes[0].origem).toEqual({ lat: -23.56, lng: -46.66 });
  });

  it('exige o token do participante para buscar e votar', async () => {
    const app = novoApp();
    const { e, ana } = await encontroComTres(app);
    const r = await app.inject({
      method: 'POST',
      url: `/api/encontros/${e.id}/participantes/${ana.id}/busca`,
      headers: { 'x-participante-token': 'errado' },
      payload: { termo: 'bar' },
    });
    expect(r.statusCode).toBe(403);
  });

  it('conta votos e aponta o vencedor', async () => {
    const app = novoApp();
    const { e, ana, bruno, carla } = await encontroComTres(app);
    const pub = (
      await app.inject({
        method: 'POST',
        url: `/api/encontros/${e.id}/participantes/${ana.id}/busca`,
        headers: { 'x-participante-token': ana.token },
        payload: { termo: 'pizzaria' },
      })
    ).json();
    const [l1, l2] = pub.busca.resultados.map((r: { lugar: { id: string } }) => r.lugar.id);
    const votar = (p: { id: string; token: string }, lugarId: string) =>
      app.inject({
        method: 'PUT',
        url: `/api/encontros/${e.id}/participantes/${p.id}/voto`,
        headers: { 'x-participante-token': p.token },
        payload: { lugarId },
      });
    await votar(ana, l2);
    await votar(bruno, l2);
    const fim = (await votar(carla, l1)).json();
    expect(fim.contagem[l2]).toBe(2);
    expect(fim.vencedor).toBe(l2);

    const invalido = await votar(ana, 'mock:nao-existe');
    expect(invalido.statusCode).toBe(400);
  });

  it('marca a busca como desatualizada quando alguém entra depois', async () => {
    const app = novoApp();
    const { e, ana } = await encontroComTres(app);
    await app.inject({
      method: 'POST',
      url: `/api/encontros/${e.id}/participantes/${ana.id}/busca`,
      headers: { 'x-participante-token': ana.token },
      payload: { termo: 'cafe' },
    });
    const depois = (
      await app.inject({
        method: 'POST',
        url: `/api/encontros/${e.id}/participantes`,
        payload: { nome: 'Davi', origem: { lat: -23.6, lng: -46.7 }, modo: 'pe' },
      })
    ).json();
    expect(depois.encontro.busca.desatualizada).toBe(true);
  });

  it('rejeita dados inválidos e limita o tamanho do grupo', async () => {
    const app = novoApp();
    const e = (await app.inject({ method: 'POST', url: '/api/encontros', payload: { nome: 'Grande' } })).json();
    const ruim = await app.inject({
      method: 'POST',
      url: `/api/encontros/${e.id}/participantes`,
      payload: { nome: '', origem: { lat: 200, lng: 0 }, modo: 'jato' },
    });
    expect(ruim.statusCode).toBe(400);
    for (let i = 0; i < MAX_PARTICIPANTES; i++) {
      await app.inject({
        method: 'POST',
        url: `/api/encontros/${e.id}/participantes`,
        payload: { nome: `P${i}`, origem: { lat: -23.5, lng: -46.6 }, modo: 'carro' },
      });
    }
    const cheio = await app.inject({
      method: 'POST',
      url: `/api/encontros/${e.id}/participantes`,
      payload: { nome: 'Mais um', origem: { lat: -23.5, lng: -46.6 }, modo: 'carro' },
    });
    expect(cheio.statusCode).toBe(409);
  });

  it('apaga encontros vencidos', async () => {
    let agora = Date.now();
    const store = new Store(() => agora);
    const app = novoApp(store);
    const e = (await app.inject({ method: 'POST', url: '/api/encontros', payload: { nome: 'Velho' } })).json();
    agora += 49 * 3600_000;
    expect(store.limpar()).toBe(1);
    expect((await app.inject({ url: `/api/encontros/${e.id}` })).statusCode).toBe(404);
  });
});

describe('app web', () => {
  it('abre o index.html nas rotas do app e dá 404 para arquivos inexistentes', async () => {
    const { mkdtempSync, writeFileSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const pasta = mkdtempSync(join(tmpdir(), 'mdc-web-'));
    writeFileSync(join(pasta, 'index.html'), '<!doctype html><title>app</title>');
    const app = criarApp({ provedor: criarProvedorMock(), pastaWeb: pasta });
    apps.push(app);
    await app.ready();
    writeFileSync(join(pasta, 'novo.js'), 'console.log(1)');
    expect((await app.inject({ url: '/e/abc' })).body).toContain('<title>app</title>');
    expect((await app.inject({ url: '/novo.js' })).headers['content-type']).toContain('javascript');
    expect((await app.inject({ url: '/assets/sumiu.js' })).statusCode).toBe(404);
    expect((await app.inject({ url: '/api/nada' })).statusCode).toBe(404);
  });
});

describe('rotas pelas ruas', () => {
  it('devolve o trajeto de todos, sem revelar o começo de ninguém', async () => {
    const app = novoApp();
    const { e, ana } = await encontroComTres(app);
    const pub = (
      await app.inject({
        method: 'POST',
        url: `/api/encontros/${e.id}/participantes/${ana.id}/busca`,
        headers: { 'x-participante-token': ana.token },
        payload: { termo: 'bar' },
      })
    ).json();
    const lugar = pub.busca.resultados[0].lugar;

    const r = await app.inject({ url: `/api/encontros/${e.id}/rotas?lugar=${encodeURIComponent(lugar.id)}` });
    expect(r.statusCode).toBe(200);
    const { rotas } = r.json();
    expect(rotas).toHaveLength(3);
    const daAna = rotas.find((x: { participanteId: string }) => x.participanteId === ana.id);
    expect(daAna.inicioOculto).toBe(true);
    expect(daAna.coords.at(-1)).toEqual(lugar.coord);
    // A origem exata da Ana (-23.5614, -46.6559) não pode aparecer no trajeto público.
    for (const c of daAna.coords) {
      expect(Math.hypot(c.lat + 23.5614, c.lng + 46.6559)).toBeGreaterThan(0.004);
    }

    const completo = await app.inject({
      url: `/api/encontros/${e.id}/participantes/${ana.id}/rota?lugar=${encodeURIComponent(lugar.id)}`,
      headers: { 'x-participante-token': ana.token },
    });
    expect(completo.json().coords[0]).toEqual({ lat: -23.5614, lng: -46.6559 });
    expect(completo.json().coords.length).toBeGreaterThan(2);

    const semToken = await app.inject({
      url: `/api/encontros/${e.id}/participantes/${ana.id}/rota?lugar=${encodeURIComponent(lugar.id)}`,
    });
    expect(semToken.statusCode).toBe(403);
    const foraDaLista = await app.inject({ url: `/api/encontros/${e.id}/rotas?lugar=qualquer` });
    expect(foraDaLista.statusCode).toBe(404);
  });
});
