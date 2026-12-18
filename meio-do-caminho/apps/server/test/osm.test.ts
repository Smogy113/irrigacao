import { afterEach, describe, expect, it, vi } from 'vitest';
import { consultaOverpass, criarProvedorOsm, OPCOES_OSM_PADRAO, rotuloCategoria } from '../src/providers/osm';

const c = { lat: -23.55, lng: -46.63 };

afterEach(() => vi.unstubAllGlobals());

describe('provedor OpenStreetMap', () => {
  it('traduz termos em etiquetas do OSM, com e sem acento', () => {
    expect(consultaOverpass('Lanchonete', c, 2000)).toContain('["amenity"="fast_food"](around:2000,-23.55,-46.63)');
    expect(consultaOverpass('Café', c, 2000)).toContain('["amenity"="cafe"]');
    expect(consultaOverpass('pizzarias', c, 2000)).toContain('pizza');
  });

  it('busca por nome quando o termo não é uma categoria e remove aspas', () => {
    const q = consultaOverpass('açaí "x"', c, 1500);
    expect(q).toContain('["name"~"açaí x",i]');
  });

  it('lê lugares do Overpass e ignora os sem nome', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          elements: [
            { type: 'node', id: 1, lat: -23.55, lon: -46.63, tags: { name: 'Lanche Bom', amenity: 'fast_food', 'addr:street': 'Rua A', 'addr:housenumber': '10' } },
            { type: 'way', id: 2, center: { lat: -23.56, lon: -46.64 }, tags: { name: 'Burger', amenity: 'fast_food' } },
            { type: 'node', id: 3, lat: -23.5, lon: -46.6, tags: { amenity: 'fast_food' } },
          ],
        }),
      ),
    );
    const lugares = await criarProvedorOsm().buscarLugares('lanchonete', c, 2000);
    expect(lugares.map((l) => l.nome)).toEqual(['Lanche Bom', 'Burger']);
    expect(lugares[0]!.endereco).toBe('Rua A, 10');
    expect(lugares[1]!.coord).toEqual({ lat: -23.56, lng: -46.64 });
  });

  it('converte a tabela do OSRM para minutos e usa estimativa se o serviço falhar', async () => {
    const fetchMock = vi.fn(async () => Response.json({ code: 'Ok', durations: [[600, 1200]] }));
    vi.stubGlobal('fetch', fetchMock);
    const p = criarProvedorOsm();
    const r = await p.matriz([c], [c, { lat: -23.6, lng: -46.7 }], 'carro');
    expect(r.minutos).toEqual([[10, 20]]);
    expect(r.estimado).toEqual([[false, false]]);

    const t = await p.matriz([c], [c], 'transporte');
    expect(t.minutos[0]![0]).toBeCloseTo(10 * 1.4 + 8);
    expect(t.estimado[0]![0]).toBe(true);

    vi.stubGlobal('fetch', vi.fn(async () => new Response('erro', { status: 503 })));
    const reserva = await p.matriz([c], [{ lat: -23.56, lng: -46.66 }], 'pe');
    expect(reserva.estimado[0]![0]).toBe(true);
    expect(reserva.minutos[0]![0]).toBeGreaterThan(20);
  });
});

describe('trajetos OSRM', () => {
  it('lê a geometria do trajeto e usa a rota de carro para transporte público', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url);
        return Response.json({
          code: 'Ok',
          routes: [{ duration: 900, distance: 5400, geometry: { coordinates: [[-46.63, -23.55], [-46.64, -23.555], [-46.65, -23.56]] } }],
        });
      }),
    );
    const p = criarProvedorOsm();
    const r = await p.rota(c, { lat: -23.56, lng: -46.65 }, 'pe');
    expect(urls[0]).toContain('/routed-foot/route/v1/driving/-46.630000,-23.550000;-46.650000,-23.560000');
    expect(r).toMatchObject({ minutos: 15, km: 5.4, estimado: false });
    expect(r.coords).toHaveLength(3);

    const t = await p.rota(c, { lat: -23.56, lng: -46.65 }, 'transporte');
    expect(urls[1]).toContain('router.project-osrm.org/route/');
    expect(t).toMatchObject({ minutos: 29, estimado: true });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('x', { status: 500 })));
    const reserva = await p.rota(c, { lat: -23.56, lng: -46.65 }, 'carro');
    expect(reserva.estimado).toBe(true);
    expect(reserva.coords).toHaveLength(2);
  });
});

describe('espelhos do Overpass', () => {
  it('tenta o próximo servidor quando um está lotado', async () => {
    const chamadas: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        chamadas.push(url);
        if (url.includes('lotado')) return new Response('at capacity', { status: 504 });
        if (url.includes('caiu')) throw new TypeError('fetch failed: read ECONNRESET');
        return Response.json({ elements: [{ type: 'node', id: 9, lat: -23.5, lon: -46.6, tags: { name: 'Lanche Ok' } }] });
      }),
    );
    const p = criarProvedorOsm({
      ...OPCOES_OSM_PADRAO,
      overpass: ['https://lotado.exemplo/api', 'https://caiu.exemplo/api', 'https://bom.exemplo/api'],
    });
    const lugares = await p.buscarLugares('lanchonete', c, 2000);
    expect(lugares.map((l) => l.nome)).toEqual(['Lanche Ok']);
    expect(chamadas).toHaveLength(3);
  });

  it('avisa o erro quando todos falham', async () => {
    const f = vi.fn(async () => new Response('x', { status: 502 }));
    vi.stubGlobal('fetch', f);
    const p = criarProvedorOsm({ ...OPCOES_OSM_PADRAO, overpass: ['https://a.exemplo', 'https://b.exemplo'], esperaOverpassMs: 0 });
    await expect(p.buscarLugares('bar', c, 2000)).rejects.toThrow(/502/);
    expect(f).toHaveBeenCalledTimes(4);
  });
});

describe('categorias', () => {
  it('traduz etiquetas do OpenStreetMap para português', () => {
    expect(rotuloCategoria({ cuisine: 'middle_eastern', amenity: 'fast_food' })).toBe('Árabe');
    expect(rotuloCategoria({ cuisine: 'burger;pizza;sandwich' })).toBe('Hamburgueria, Pizzaria');
    expect(rotuloCategoria({ amenity: 'fast_food' })).toBe('Lanchonete');
    expect(rotuloCategoria({ cuisine: 'food_truck' })).toBe('Food truck');
    expect(rotuloCategoria({})).toBeUndefined();
  });
});
