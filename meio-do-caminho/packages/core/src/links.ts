import type { Coord, Modo } from './types';

const MODO_GOOGLE: Record<Modo, string> = {
  carro: 'driving',
  transporte: 'transit',
  pe: 'walking',
  bike: 'bicycling',
};

/** Link para abrir a rota no Google Maps (app ou site). */
export function linkGoogleMaps(destino: Coord, modo: Modo = 'carro', origem?: Coord): string {
  const p = new URLSearchParams({
    api: '1',
    destination: `${destino.lat},${destino.lng}`,
    travelmode: MODO_GOOGLE[modo],
  });
  if (origem) p.set('origin', `${origem.lat},${origem.lng}`);
  return `https://www.google.com/maps/dir/?${p.toString()}`;
}

/** Link para navegar até o destino no Waze. */
export function linkWaze(destino: Coord): string {
  return `https://waze.com/ul?ll=${destino.lat},${destino.lng}&navigate=yes`;
}

/** Link para pedir um Uber até o destino. */
export function linkUber(destino: Coord, nome?: string): string {
  const p = new URLSearchParams({
    action: 'setPickup',
    pickup: 'my_location',
    'dropoff[latitude]': String(destino.lat),
    'dropoff[longitude]': String(destino.lng),
  });
  if (nome) p.set('dropoff[nickname]', nome);
  return `https://m.uber.com/ul/?${p.toString()}`;
}
