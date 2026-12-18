import { describe, expect, it } from 'vitest';
import {
  apurarVotos,
  aproximar,
  centro,
  distanciaKm,
  estimarMinutos,
  linkGoogleMaps,
  preselecionar,
  raioBuscaMetros,
  rankear,
  type Lugar,
  type Participante,
} from '../src';

const sp = { lat: -23.5505, lng: -46.6333 };

const pessoas: Participante[] = [
  { id: 'ana', nome: 'Ana', origem: { lat: -23.53, lng: -46.65 }, modo: 'carro' },
  { id: 'bruno', nome: 'Bruno', origem: { lat: -23.58, lng: -46.6 }, modo: 'carro' },
  { id: 'carla', nome: 'Carla', origem: { lat: -23.55, lng: -46.62 }, modo: 'pe' },
];

const lugar = (id: string, lat: number, lng: number, avaliacao?: number): Lugar => ({
  id,
  nome: id,
  coord: { lat, lng },
  fonte: 'teste',
  avaliacao,
});

describe('geo', () => {
  it('mede distância conhecida (Sé até Paulista ≈ 2,7 km)', () => {
    const d = distanciaKm(sp, { lat: -23.5614, lng: -46.6559 });
    expect(d).toBeGreaterThan(2.4);
    expect(d).toBeLessThan(2.9);
  });

  it('calcula o centro de pontos simétricos', () => {
    const c = centro([
      { lat: -10, lng: -40 },
      { lat: -12, lng: -42 },
    ]);
    expect(c.lat).toBeCloseTo(-11, 1);
    expect(c.lng).toBeCloseTo(-41, 1);
  });

  it('limita o raio de busca entre 1,5 e 8 km', () => {
    expect(raioBuscaMetros(sp, [sp])).toBe(1500);
    expect(raioBuscaMetros(sp, [{ lat: -22.9, lng: -43.2 }])).toBe(8000);
  });

  it('estima que andar demora mais que ir de carro', () => {
    const destino = { lat: -23.5614, lng: -46.6559 };
    expect(estimarMinutos(sp, destino, 'pe')).toBeGreaterThan(estimarMinutos(sp, destino, 'carro'));
  });

  it('aproxima coordenadas para ~1 km', () => {
    expect(aproximar({ lat: -23.55052, lng: -46.633308 })).toEqual({ lat: -23.55, lng: -46.63 });
  });
});

describe('ranking', () => {
  it('prefere o local onde ninguém fica muito longe (exemplo do roteiro)', () => {
    const tres = pessoas;
    const a = lugar('Lanchonete A', 0, 0);
    const b = lugar('Lanchonete B', 0, 0);
    // Ana, Bruno, Carla → A: 12, 35, 18 | B: 20, 22, 21
    const matriz = [
      [12, 20],
      [35, 22],
      [18, 21],
    ];
    const r = rankear([a, b], tres, matriz, 'equilibrado');
    expect(r.map((x) => x.lugar.id)).toEqual(['Lanchonete B', 'Lanchonete A']);
    expect(r[0]!.maior).toBe(22);
    expect(r[0]!.diferenca).toBe(2);
    expect(r[0]!.tempos).toEqual({ ana: 20, bruno: 22, carla: 21 });
  });

  it('com o critério "total" pode preferir quem tem menor média', () => {
    const a = lugar('A', 0, 0);
    const b = lugar('B', 0, 0);
    // A: média 10, maior 24 | B: média 18, maior 20
    const matriz = [
      [3, 16],
      [24, 20],
      [3, 18],
    ];
    expect(rankear([a, b], pessoas, matriz, 'total')[0]!.lugar.id).toBe('A');
    expect(rankear([a, b], pessoas, matriz, 'justo')[0]!.lugar.id).toBe('B');
  });

  it('descarta locais sem rota para alguém', () => {
    const r = rankear([lugar('A', 0, 0), lugar('B', 0, 0)], pessoas, [
      [10, 10],
      [null, 10],
      [10, 10],
    ]);
    expect(r.map((x) => x.lugar.id)).toEqual(['B']);
  });

  it('desempata pela avaliação', () => {
    const r = rankear([lugar('A', 0, 0, 4.1), lugar('B', 0, 0, 4.8)], pessoas, [
      [10, 10],
      [10, 10],
      [10, 10],
    ]);
    expect(r[0]!.lugar.id).toBe('B');
  });

  it('marca resultados estimados', () => {
    const r = rankear([lugar('A', 0, 0)], pessoas, [[10], [10], [10]], 'equilibrado', [
      [false],
      [true],
      [false],
    ]);
    expect(r[0]!.estimado).toBe(true);
  });

  it('pré-seleciona os candidatos mais centrais', () => {
    const central = lugar('central', -23.553, -46.625);
    const longe = lugar('longe', -23.4, -46.9);
    expect(preselecionar([longe, central], pessoas, 1)[0]!.id).toBe('central');
  });
});

describe('votos', () => {
  it('apura o mais votado e desempata pela ordem do ranking', () => {
    expect(apurarVotos({ ana: 'x', bruno: 'y', carla: 'y' }).vencedor).toBe('y');
    expect(apurarVotos({ ana: 'x', bruno: 'y' }, ['y', 'x']).vencedor).toBe('y');
    expect(apurarVotos({}).vencedor).toBeNull();
  });
});

describe('links', () => {
  it('monta link do Google Maps com modo de transporte', () => {
    const url = linkGoogleMaps({ lat: -23.5, lng: -46.6 }, 'transporte');
    expect(url).toContain('destination=-23.5%2C-46.6');
    expect(url).toContain('travelmode=transit');
  });
});
