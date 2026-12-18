import { comprimentoKm, estimarMinutos, type Coord, type Lugar, type Rota } from '@mdc/core';
import type { Provedor } from './types';
import { matrizEstimada } from './util';

/**
 * Provedor de demonstração, sem internet: inventa lugares em volta do centro
 * (sempre os mesmos para o mesmo termo) e estima tempos pela distância.
 * Útil para desenvolver, testar e apresentar o app.
 */
const NOMES: Record<string, string[]> = {
  lanchonete: ['Lanche Bom', 'Cantinho do Lanche', 'X-Tudo da Praça', 'Burger da Esquina', 'Sanduba Express', 'Point do Pastel'],
  restaurante: ['Sabor Caseiro', 'Cozinha da Vila', 'Bistrô Central', 'Tempero Mineiro', 'Cantina Bella', 'Prato Feito & Cia'],
  bar: ['Bar do Zé', 'Boteco Central', 'Chopp & Cia', 'Esquina Bar', 'Bar da Praça', 'Varanda Bar'],
  pizzaria: ['Pizza Nostra', 'Forno a Lenha', 'Pizzaria Bella Napoli', 'Massa Fina', 'Pizza da Vila', 'Don Pepe'],
  cafe: ['Café do Ponto', 'Grão Torrado', 'Cafeteria Aroma', 'Pão & Café', 'Café Central', 'Xícara Cheia'],
  cinema: ['Cine Centro', 'Cinemark Praça', 'Cine Arte', 'Multiplex Shopping'],
};

function semente(texto: string): () => number {
  let h = 2166136261;
  for (const ch of texto) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export const ENDERECOS_DEMO: { nome: string; coord: Coord }[] = [
  { nome: 'Praça da Sé, São Paulo - SP', coord: { lat: -23.5503, lng: -46.6339 } },
  { nome: 'Avenida Paulista, 1578, São Paulo - SP', coord: { lat: -23.5614, lng: -46.6559 } },
  { nome: 'Pinheiros, São Paulo - SP', coord: { lat: -23.5667, lng: -46.6927 } },
  { nome: 'Mooca, São Paulo - SP', coord: { lat: -23.5587, lng: -46.5996 } },
  { nome: 'Santana, São Paulo - SP', coord: { lat: -23.5022, lng: -46.6252 } },
];

export function criarProvedorMock(): Provedor {
  return {
    nome: 'mock',
    async geocodificar(texto) {
      const t = texto.toLowerCase();
      const achados = ENDERECOS_DEMO.filter((e) => e.nome.toLowerCase().includes(t));
      return achados.length ? achados : ENDERECOS_DEMO.slice(0, 3);
    },
    async buscarLugares(termo, centro, raio): Promise<Lugar[]> {
      const chave = termo.toLowerCase().trim();
      const nomes = NOMES[chave] ?? NOMES[chave.replace(/s$/, '')] ?? [1, 2, 3, 4, 5, 6].map((n) => `${termo} ${n}`);
      const rnd = semente(`${chave}|${centro.lat.toFixed(2)}|${centro.lng.toFixed(2)}`);
      return nomes.map((nome, i) => {
        const ang = rnd() * 2 * Math.PI;
        const dist = (0.15 + rnd() * 0.85) * raio;
        const coord = {
          lat: centro.lat + (dist / 111320) * Math.cos(ang),
          lng: centro.lng + (dist / (111320 * Math.cos((centro.lat * Math.PI) / 180))) * Math.sin(ang),
        };
        return {
          id: `mock:${chave}:${i}`,
          nome,
          coord,
          endereco: `Rua Exemplo, ${100 + Math.floor(rnd() * 900)}`,
          categoria: chave,
          avaliacao: Math.round((3.6 + rnd() * 1.4) * 10) / 10,
          totalAvaliacoes: 20 + Math.floor(rnd() * 900),
          fonte: 'mock',
        };
      });
    },
    async matriz(origens, destinos, modo) {
      const m = matrizEstimada(origens, destinos, modo);
      // Demonstração: tempos "reais" fictícios, não marcados como estimados.
      return {
        minutos: origens.map((o) => destinos.map((d) => estimarMinutos(o, d, modo))),
        estimado: m.estimado.map((l) => l.map(() => false)),
      };
    },
    async rota(origem, destino, modo): Promise<Rota> {
      // Demonstração: trajeto em "escada", como ruas de um bairro em grade.
      const rnd = semente(`${origem.lat}|${origem.lng}|${destino.lat}|${destino.lng}`);
      const passos = 5 + Math.floor(rnd() * 4);
      const coords: Coord[] = [origem];
      let atual = origem;
      for (let i = 1; i <= passos; i++) {
        const f = i / passos;
        const alvoLat = origem.lat + (destino.lat - origem.lat) * Math.min(1, f + (rnd() - 0.5) * 0.15);
        const alvoLng = origem.lng + (destino.lng - origem.lng) * f;
        const meio = i % 2 ? { lat: alvoLat, lng: atual.lng } : { lat: atual.lat, lng: alvoLng };
        coords.push(meio);
        atual = i === passos ? destino : { lat: alvoLat, lng: alvoLng };
        coords.push(atual);
      }
      coords.push(destino);
      return {
        coords,
        minutos: estimarMinutos(origem, destino, modo),
        km: Math.round(comprimentoKm(coords) * 10) / 10,
        estimado: false,
      };
    },
  };
}
