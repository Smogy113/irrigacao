import { describe, expect, it } from 'vitest';
import { comprimentoKm, decodificarPolyline, ocultarInicio, simplificar } from '../src';

describe('rotas', () => {
  it('decodifica o exemplo oficial de polyline do Google', () => {
    const p = decodificarPolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(p).toEqual([
      { lat: 38.5, lng: -120.2 },
      { lat: 40.7, lng: -120.95 },
      { lat: 43.252, lng: -126.453 },
    ]);
  });

  it('esconde o começo do trajeto perto da origem', () => {
    const origem = { lat: -23.55, lng: -46.63 };
    const trajeto = [0, 0.002, 0.004, 0.008, 0.012, 0.02].map((d) => ({ lat: -23.55 + d, lng: -46.63 }));
    const visivel = ocultarInicio(trajeto, origem, 600);
    expect(visivel[0]!.lat).toBeCloseTo(-23.542, 3);
    expect(visivel.at(-1)).toEqual(trajeto.at(-1));
    expect(ocultarInicio(trajeto.slice(0, 2), origem, 600)).toHaveLength(1);
  });

  it('mede e simplifica trajetos sem perder as pontas', () => {
    const linha = Array.from({ length: 101 }, (_, i) => ({ lat: -23.55 + i * 0.00001, lng: -46.63 }));
    expect(comprimentoKm(linha)).toBeCloseTo(0.111, 2);
    const s = simplificar(linha, 20);
    expect(s.length).toBeLessThan(10);
    expect(s[0]).toEqual(linha[0]);
    expect(s.at(-1)).toEqual(linha.at(-1));
  });
});
