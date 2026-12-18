import { simplificar, type Coord, type Lugar, type Modo, type Rota } from '@mdc/core';
import type { MatrizResultado, Provedor, ResultadoGeocode } from './types';
import { buscarJson, matrizEstimada, rotaEstimada } from './util';

/**
 * Provedor gratuito baseado no OpenStreetMap:
 * - Nominatim para endereços;
 * - Overpass para lugares;
 * - OSRM para tempos de viagem (carro, a pé, bicicleta).
 * Transporte público não tem roteador aberto: o tempo de carro é ajustado.
 *
 * Os servidores públicos têm limites de uso; para produção, hospede os seus
 * e aponte as variáveis OSM_* para eles.
 */
export interface OpcoesOsm {
  nominatim: string;
  overpass: string;
  osrm: Record<'carro' | 'pe' | 'bike', string>;
  userAgent: string;
}

export const OPCOES_OSM_PADRAO: OpcoesOsm = {
  nominatim: process.env.OSM_NOMINATIM_URL ?? 'https://nominatim.openstreetmap.org',
  overpass: process.env.OSM_OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter',
  osrm: {
    carro: process.env.OSM_OSRM_CARRO_URL ?? 'https://router.project-osrm.org/table/v1/driving',
    pe: process.env.OSM_OSRM_PE_URL ?? 'https://routing.openstreetmap.de/routed-foot/table/v1/driving',
    bike: process.env.OSM_OSRM_BIKE_URL ?? 'https://routing.openstreetmap.de/routed-bike/table/v1/driving',
  },
  userAgent: process.env.OSM_USER_AGENT ?? 'MeioDoCaminho/0.1 (app de ponto de encontro)',
};

/** Palavra digitada → filtros de etiquetas do OpenStreetMap. */
const CATEGORIAS: Record<string, string[]> = {
  lanchonete: ['["amenity"="fast_food"]'],
  hamburgueria: ['["amenity"="fast_food"]["cuisine"~"burger",i]', '["amenity"="restaurant"]["cuisine"~"burger",i]'],
  restaurante: ['["amenity"="restaurant"]'],
  pizzaria: ['["amenity"~"restaurant|fast_food"]["cuisine"~"pizza",i]'],
  japones: ['["amenity"="restaurant"]["cuisine"~"japanese|sushi",i]'],
  bar: ['["amenity"~"^(bar|pub|biergarten)$"]'],
  cafe: ['["amenity"="cafe"]'],
  cafeteria: ['["amenity"="cafe"]'],
  padaria: ['["shop"="bakery"]'],
  sorveteria: ['["amenity"="ice_cream"]', '["shop"="ice_cream"]'],
  doceria: ['["shop"~"confectionery|pastry"]'],
  cinema: ['["amenity"="cinema"]'],
  shopping: ['["shop"="mall"]'],
  parque: ['["leisure"="park"]["name"]'],
  boliche: ['["leisure"="bowling_alley"]'],
  karaoke: ['["amenity"="karaoke_box"]'],
};

export function semAcento(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Monta a consulta Overpass para um termo; termos desconhecidos viram busca por nome. */
export function consultaOverpass(termo: string, centro: Coord, raio: number): string {
  const chave = semAcento(termo).replace(/s$/, '');
  const filtros = CATEGORIAS[chave] ?? CATEGORIAS[`${chave}s`];
  const perto = `(around:${raio},${centro.lat},${centro.lng})`;
  let corpo: string;
  if (filtros) {
    corpo = filtros.map((f) => `nwr${f}${perto};`).join('');
  } else {
    const nome = termo.replace(/["\\]/g, '').trim();
    corpo = `nwr["name"~"${nome}",i]["amenity"]${perto};nwr["name"~"${nome}",i]["shop"]${perto};nwr["cuisine"~"${nome}",i]${perto};`;
  }
  return `[out:json][timeout:20];(${corpo});out center tags 80;`;
}

interface ElementoOverpass {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function endereco(t: Record<string, string>): string | undefined {
  const rua = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(', ');
  const partes = [rua, t['addr:suburb'] ?? t['addr:neighbourhood'], t['addr:city']].filter(Boolean);
  return partes.length ? partes.join(' - ') : undefined;
}

export function criarProvedorOsm(opcoes: OpcoesOsm = OPCOES_OSM_PADRAO): Provedor {
  const cabecalhos = { 'User-Agent': opcoes.userAgent, 'Accept-Language': 'pt-BR' };

  async function tabelaOsrm(base: string, origens: Coord[], destinos: Coord[]) {
    const pontos = [...origens, ...destinos].map((c) => `${c.lng.toFixed(6)},${c.lat.toFixed(6)}`).join(';');
    const fontes = origens.map((_, i) => i).join(';');
    const alvos = destinos.map((_, j) => origens.length + j).join(';');
    const url = `${base}/${pontos}?sources=${fontes}&destinations=${alvos}&annotations=duration`;
    const r = await buscarJson<{ code: string; durations?: (number | null)[][] }>(url, { headers: cabecalhos });
    if (r.code !== 'Ok' || !r.durations) throw new Error(`OSRM: ${r.code}`);
    return r.durations.map((linha) => linha.map((s) => (s === null ? null : s / 60)));
  }

  async function rotaOsrm(baseTabela: string, o: Coord, d: Coord) {
    const base = baseTabela.replace('/table/', '/route/');
    const url = `${base}/${o.lng.toFixed(6)},${o.lat.toFixed(6)};${d.lng.toFixed(6)},${d.lat.toFixed(6)}?overview=full&geometries=geojson`;
    const r = await buscarJson<{
      code: string;
      routes?: { duration: number; distance: number; geometry: { coordinates: [number, number][] } }[];
    }>(url, { headers: cabecalhos });
    const rota = r.routes?.[0];
    if (r.code !== 'Ok' || !rota) throw new Error(`OSRM: ${r.code}`);
    return {
      coords: simplificar(rota.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }))),
      minutos: rota.duration / 60,
      km: Math.round(rota.distance / 100) / 10,
    };
  }

  return {
    nome: 'osm',

    async geocodificar(texto, perto): Promise<ResultadoGeocode[]> {
      const p = new URLSearchParams({ q: texto, format: 'jsonv2', limit: '5', addressdetails: '0' });
      if (perto) {
        const d = 0.6;
        p.set('viewbox', `${perto.lng - d},${perto.lat + d},${perto.lng + d},${perto.lat - d}`);
      }
      const r = await buscarJson<{ display_name: string; lat: string; lon: string }[]>(
        `${opcoes.nominatim}/search?${p}`,
        { headers: cabecalhos },
      );
      return r.map((x) => ({ nome: x.display_name, coord: { lat: Number(x.lat), lng: Number(x.lon) } }));
    },

    async buscarLugares(termo, centro, raio): Promise<Lugar[]> {
      const r = await buscarJson<{ elements: ElementoOverpass[] }>(
        opcoes.overpass,
        {
          method: 'POST',
          headers: { ...cabecalhos, 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ data: consultaOverpass(termo, centro, raio) }),
        },
        25000,
      );
      const vistos = new Set<string>();
      const lugares: Lugar[] = [];
      for (const e of r.elements) {
        const t = e.tags ?? {};
        const lat = e.lat ?? e.center?.lat;
        const lng = e.lon ?? e.center?.lon;
        if (!t.name || lat === undefined || lng === undefined) continue;
        const chave = `${semAcento(t.name)}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        lugares.push({
          id: `osm:${e.type}/${e.id}`,
          nome: t.name,
          coord: { lat, lng },
          endereco: endereco(t),
          categoria: t.cuisine ?? t.amenity ?? t.shop ?? t.leisure,
          link: `https://www.openstreetmap.org/${e.type}/${e.id}`,
          fonte: 'osm',
        });
      }
      return lugares;
    },

    async matriz(origens, destinos, modo: Modo): Promise<MatrizResultado> {
      try {
        if (modo === 'transporte') {
          // Sem roteador aberto de ônibus/metrô: carro × 1,4 + 8 min de espera.
          const carro = await tabelaOsrm(opcoes.osrm.carro, origens, destinos);
          return {
            minutos: carro.map((l) => l.map((m) => (m === null ? null : m * 1.4 + 8))),
            estimado: carro.map((l) => l.map(() => true)),
          };
        }
        const minutos = await tabelaOsrm(opcoes.osrm[modo], origens, destinos);
        return { minutos, estimado: minutos.map((l) => l.map(() => false)) };
      } catch {
        return matrizEstimada(origens, destinos, modo);
      }
    },

    async rota(origem, destino, modo): Promise<Rota> {
      try {
        if (modo === 'transporte') {
          // Trajeto de carro como aproximação do caminho do ônibus.
          const r = await rotaOsrm(opcoes.osrm.carro, origem, destino);
          return { ...r, minutos: Math.round(r.minutos * 1.4 + 8), estimado: true };
        }
        const r = await rotaOsrm(opcoes.osrm[modo], origem, destino);
        return { ...r, minutos: Math.round(r.minutos), estimado: false };
      } catch {
        return rotaEstimada(origem, destino, modo);
      }
    },
  };
}
