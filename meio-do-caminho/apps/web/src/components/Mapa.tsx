import { divIcon, latLngBounds, type LatLngExpression } from 'leaflet';
import { useEffect, useMemo } from 'react';
import { Circle, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { Coord, ResultadoLugar } from '@mdc/core';
import type { EncontroPublico } from '../api';
import { corDe, iniciais, minutos } from '../formato';

const TILES = import.meta.env.VITE_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATRIBUICAO =
  import.meta.env.VITE_TILE_ATTRIBUTION ?? '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const ll = (c: Coord): LatLngExpression => [c.lat, c.lng];

function iconePessoa(nome: string, cor: string, eu: boolean) {
  return divIcon({
    className: '',
    html: `<div class="pino-pessoa${eu ? ' eu' : ''}" style="--cor:${cor}">${iniciais(nome)}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function iconeLugar(n: number, ativo: boolean, vencedor: boolean) {
  return divIcon({
    className: '',
    html: `<div class="pino-lugar${ativo ? ' ativo' : ''}${vencedor ? ' vencedor' : ''}"><span>${vencedor ? '★' : n}</span></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
  });
}

const iconeCentro = divIcon({ className: '', html: '<div class="pino-centro"></div>', iconSize: [18, 18], iconAnchor: [9, 9] });

/** Enquadra todo mundo e os lugares sempre que a lista muda. */
function Enquadrar({ pontos }: { pontos: Coord[] }) {
  const mapa = useMap();
  const chave = pontos.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|');
  useEffect(() => {
    if (!pontos.length) return;
    if (pontos.length === 1) mapa.setView(ll(pontos[0]!), 14);
    else mapa.fitBounds(latLngBounds(pontos.map((p) => [p.lat, p.lng])), { padding: [36, 36], maxZoom: 15 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, mapa]);
  return null;
}

export function Mapa({
  encontro,
  meuId,
  minhaOrigem,
  destaque,
  aoEscolher,
}: {
  encontro: EncontroPublico;
  meuId: string | null;
  minhaOrigem: Coord | null;
  destaque: ResultadoLugar | null;
  aoEscolher: (lugarId: string) => void;
}) {
  const pessoas = useMemo(
    () =>
      encontro.participantes.map((p, i) => ({
        ...p,
        cor: corDe(i),
        eu: p.id === meuId,
        pos: p.id === meuId && minhaOrigem ? minhaOrigem : p.origem,
      })),
    [encontro.participantes, meuId, minhaOrigem],
  );
  const resultados = encontro.busca?.resultados ?? [];
  const pontos = [...pessoas.map((p) => p.pos), ...resultados.map((r) => r.lugar.coord)];
  const inicial = encontro.centro ?? { lat: -15.78, lng: -47.93 };

  return (
    <MapContainer center={ll(inicial)} zoom={encontro.centro ? 13 : 4} className="mapa" zoomControl={false}>
      <TileLayer url={TILES} attribution={ATRIBUICAO} maxZoom={19} />
      <Enquadrar pontos={pontos} />

      {encontro.busca && (
        <Circle
          center={ll(encontro.busca.centro)}
          radius={encontro.busca.raioMetros}
          pathOptions={{ color: '#0f766e', weight: 1, dashArray: '4 6', fillOpacity: 0.04 }}
        />
      )}
      {encontro.centro && (
        <Marker position={ll(encontro.centro)} icon={iconeCentro}>
          <Tooltip direction="top">Centro do grupo</Tooltip>
        </Marker>
      )}

      {destaque &&
        pessoas.map((p) => {
          const t = destaque.tempos[p.id];
          return (
            <Polyline
              key={`linha-${p.id}`}
              positions={[ll(p.pos), ll(destaque.lugar.coord)]}
              pathOptions={{ color: p.cor, weight: 3, dashArray: '6 8', opacity: 0.85 }}
            >
              {t !== undefined && (
                <Tooltip sticky>
                  {p.nome}: {minutos(t)}
                </Tooltip>
              )}
            </Polyline>
          );
        })}

      {resultados.map((r, i) => (
        <Marker
          key={r.lugar.id}
          position={ll(r.lugar.coord)}
          icon={iconeLugar(i + 1, r.lugar.id === destaque?.lugar.id, r.lugar.id === encontro.vencedor)}
          eventHandlers={{ click: () => aoEscolher(r.lugar.id) }}
          zIndexOffset={r.lugar.id === destaque?.lugar.id ? 500 : 0}
        >
          <Tooltip direction="top" offset={[0, -28]}>
            {r.lugar.nome} · até {minutos(r.maior)}
          </Tooltip>
        </Marker>
      ))}

      {pessoas.map((p) => (
        <Marker key={p.id} position={ll(p.pos)} icon={iconePessoa(p.nome, p.cor, p.eu)} zIndexOffset={1000}>
          <Tooltip direction="top" offset={[0, -16]}>
            {p.eu ? `${p.nome} (você)` : `${p.nome} · região aproximada`}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
