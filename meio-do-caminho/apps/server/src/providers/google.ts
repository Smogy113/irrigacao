import { decodificarPolyline, simplificar, type Lugar, type Modo, type Rota } from '@mdc/core';
import type { MatrizResultado, Provedor, ResultadoGeocode } from './types';
import { buscarJson, matrizEstimada, rotaEstimada } from './util';

/**
 * Provedor Google Maps Platform (pago, com cota gratuita mensal):
 * Geocoding API, Places API (New) e Routes API (matriz de rotas).
 * Ative as três APIs no Google Cloud e defina GOOGLE_MAPS_API_KEY.
 */
const MODO_GOOGLE: Record<Modo, string> = {
  carro: 'DRIVE',
  transporte: 'TRANSIT',
  pe: 'WALK',
  bike: 'BICYCLE',
};

export function criarProvedorGoogle(chave: string): Provedor {
  return {
    nome: 'google',

    async geocodificar(texto, perto): Promise<ResultadoGeocode[]> {
      const p = new URLSearchParams({ address: texto, key: chave, language: 'pt-BR', region: 'br' });
      if (perto) {
        const d = 0.5;
        p.set('bounds', `${perto.lat - d},${perto.lng - d}|${perto.lat + d},${perto.lng + d}`);
      }
      const r = await buscarJson<{
        status: string;
        results: { formatted_address: string; geometry: { location: { lat: number; lng: number } } }[];
      }>(`https://maps.googleapis.com/maps/api/geocode/json?${p}`);
      if (r.status !== 'OK' && r.status !== 'ZERO_RESULTS') throw new Error(`Geocoding: ${r.status}`);
      return r.results.slice(0, 5).map((x) => ({ nome: x.formatted_address, coord: x.geometry.location }));
    },

    async buscarLugares(termo, centro, raio): Promise<Lugar[]> {
      const r = await buscarJson<{
        places?: {
          id: string;
          displayName?: { text: string };
          formattedAddress?: string;
          location: { latitude: number; longitude: number };
          rating?: number;
          userRatingCount?: number;
          googleMapsUri?: string;
          primaryTypeDisplayName?: { text: string };
        }[];
      }>('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': chave,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.googleMapsUri,places.primaryTypeDisplayName',
        },
        body: JSON.stringify({
          textQuery: termo,
          languageCode: 'pt-BR',
          maxResultCount: 20,
          locationBias: {
            circle: { center: { latitude: centro.lat, longitude: centro.lng }, radius: Math.min(raio, 50000) },
          },
        }),
      });
      return (r.places ?? []).map((p) => ({
        id: `google:${p.id}`,
        nome: p.displayName?.text ?? 'Sem nome',
        coord: { lat: p.location.latitude, lng: p.location.longitude },
        endereco: p.formattedAddress,
        categoria: p.primaryTypeDisplayName?.text,
        avaliacao: p.rating,
        totalAvaliacoes: p.userRatingCount,
        link: p.googleMapsUri,
        fonte: 'google',
      }));
    },

    async matriz(origens, destinos, modo): Promise<MatrizResultado> {
      const ponto = (c: { lat: number; lng: number }) => ({
        waypoint: { location: { latLng: { latitude: c.lat, longitude: c.lng } } },
      });
      try {
        const corpo: Record<string, unknown> = {
          origins: origens.map(ponto),
          destinations: destinos.map(ponto),
          travelMode: MODO_GOOGLE[modo],
        };
        if (modo === 'carro') corpo.routingPreference = 'TRAFFIC_AWARE';
        const r = await buscarJson<
          { originIndex: number; destinationIndex: number; duration?: string; condition?: string }[]
        >('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': chave,
            'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,condition',
          },
          body: JSON.stringify(corpo),
        });
        const minutos: (number | null)[][] = origens.map(() => destinos.map(() => null));
        for (const e of r) {
          if (e.condition !== 'ROUTE_EXISTS' || !e.duration) continue;
          minutos[e.originIndex]![e.destinationIndex] = Number.parseInt(e.duration, 10) / 60;
        }
        return { minutos, estimado: minutos.map((l) => l.map(() => false)) };
      } catch {
        return matrizEstimada(origens, destinos, modo);
      }
    },

    async rota(origem, destino, modo): Promise<Rota> {
      const ponto = (c: { lat: number; lng: number }) => ({
        location: { latLng: { latitude: c.lat, longitude: c.lng } },
      });
      try {
        const corpo: Record<string, unknown> = {
          origin: ponto(origem),
          destination: ponto(destino),
          travelMode: MODO_GOOGLE[modo],
          languageCode: 'pt-BR',
        };
        if (modo === 'carro') corpo.routingPreference = 'TRAFFIC_AWARE';
        const r = await buscarJson<{
          routes?: { duration?: string; distanceMeters?: number; polyline?: { encodedPolyline?: string } }[];
        }>('https://routes.googleapis.com/directions/v2:computeRoutes', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': chave,
            'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline',
          },
          body: JSON.stringify(corpo),
        });
        const rota = r.routes?.[0];
        if (!rota?.polyline?.encodedPolyline || !rota.duration) throw new Error('Sem rota');
        return {
          coords: simplificar(decodificarPolyline(rota.polyline.encodedPolyline)),
          minutos: Math.round(Number.parseInt(rota.duration, 10) / 60),
          km: Math.round((rota.distanceMeters ?? 0) / 100) / 10,
          estimado: false,
        };
      } catch {
        return rotaEstimada(origem, destino, modo);
      }
    },
  };
}
