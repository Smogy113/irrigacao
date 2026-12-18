import { divIcon, latLngBounds, type LatLngExpression } from 'leaflet';
import { Fragment, useEffect, useMemo } from 'react';
import {
  Circle,
  LayersControl,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  ZoomControl,
} from 'react-leaflet';
import type { Coord, ResultadoLugar } from '@mdc/core';
import type { EncontroPublico, RotaPublica } from '../api';
import { corDe, iniciais, minutos } from '../formato';

const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

/** Camadas de fundo. VITE_TILE_URL troca a camada "Ruas" (ex.: um servidor próprio ou pago). */
const CAMADAS = [
  {
    nome: 'Ruas',
    url: import.meta.env.VITE_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    atribuicao: import.meta.env.VITE_TILE_ATTRIBUTION ?? OSM,
    maxZoom: 19,
  },
  {
    nome: 'Claro',
    url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
    atribuicao: `${OSM} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
    maxZoom: 20,
  },
  {
    nome: 'Satélite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    atribuicao: 'Imagens &copy; Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
  },
];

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

/** Enquadra todo mundo, os lugares e os trajetos sempre que eles mudam. */
function Enquadrar({ pontos }: { pontos: Coord[] }) {
  const mapa = useMap();
  const chave = `${pontos.length}|${pontos
    .filter((_, i) => i % 10 === 0)
    .map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)
    .join('|')}`;
  useEffect(() => {
    if (!pontos.length) return;
    if (pontos.length === 1) mapa.setView(ll(pontos[0]!), 14);
    else mapa.fitBounds(latLngBounds(pontos.map((p) => [p.lat, p.lng])), { padding: [36, 36], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, mapa]);
  return null;
}

export function Mapa({
  encontro,
  meuId,
  minhaOrigem,
  destaque,
  rotas,
  carregandoRotas,
  aoEscolher,
}: {
  encontro: EncontroPublico;
  meuId: string | null;
  minhaOrigem: Coord | null;
  destaque: ResultadoLugar | null;
  rotas: RotaPublica[] | null;
  carregandoRotas: boolean;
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
  const rotaDe = new Map((rotas ?? []).map((r) => [r.participanteId, r]));
  const pontos = rotas
    ? [...pessoas.map((p) => p.pos), ...rotas.flatMap((r) => r.coords)]
    : [...pessoas.map((p) => p.pos), ...resultados.map((r) => r.lugar.coord)];
  const inicial = encontro.centro ?? { lat: -15.78, lng: -47.93 };

  return (
    <div className="mapa-caixa">
      <MapContainer center={ll(inicial)} zoom={encontro.centro ? 13 : 4} className="mapa" zoomControl={false}>
        <ZoomControl position="bottomright" />
        <LayersControl position="topright">
          {CAMADAS.map((c, i) => (
            <LayersControl.BaseLayer key={c.nome} name={c.nome} checked={i === 0}>
              <TileLayer url={c.url} attribution={c.atribuicao} maxZoom={c.maxZoom} />
            </LayersControl.BaseLayer>
          ))}
        </LayersControl>
        <Enquadrar pontos={pontos} />

        {encontro.busca && !rotas && (
          <Circle
            center={ll(encontro.busca.centro)}
            radius={encontro.busca.raioMetros}
            pathOptions={{ color: '#0f766e', weight: 1, dashArray: '4 6', fillOpacity: 0.04 }}
          />
        )}
        {encontro.centro && !rotas && (
          <Marker position={ll(encontro.centro)} icon={iconeCentro}>
            <Tooltip direction="top">Centro do grupo</Tooltip>
          </Marker>
        )}

        {destaque &&
          pessoas.map((p) => {
            const rota = rotaDe.get(p.id);
            const t = rota?.minutos ?? destaque.tempos[p.id];
            const dica = (
              <Tooltip sticky>
                {p.eu ? 'Você' : p.nome}: {t !== undefined ? minutos(t) : '?'}
                {rota && !rota.estimado ? ` · ${rota.km.toLocaleString('pt-BR')} km` : ''}
              </Tooltip>
            );
            // Sem trajeto (carregando ou serviço fora do ar): linha reta tracejada.
            if (!rota || rota.coords.length < 2) {
              return (
                <Polyline
                  key={`reta-${p.id}`}
                  positions={[ll(p.pos), ll(destaque.lugar.coord)]}
                  pathOptions={{ color: p.cor, weight: 3, dashArray: '6 8', opacity: carregandoRotas ? 0.35 : 0.85 }}
                >
                  {dica}
                </Polyline>
              );
            }
            const linha = rota.coords.map(ll);
            return (
              <Fragment key={`rota-${p.id}`}>
                {rota.inicioOculto && (
                  <Polyline
                    positions={[ll(p.pos), linha[0]!]}
                    pathOptions={{ color: p.cor, weight: 2, dashArray: '2 6', opacity: 0.7 }}
                  />
                )}
                <Polyline positions={linha} pathOptions={{ color: '#ffffff', weight: 8, opacity: 0.9 }} />
                <Polyline
                  positions={linha}
                  pathOptions={{ color: p.cor, weight: 5, opacity: 0.95, dashArray: rota.estimado ? '8 8' : undefined }}
                >
                  {dica}
                </Polyline>
              </Fragment>
            );
          })}

        {resultados.map((r, i) => (
          <Marker
            key={r.lugar.id}
            position={ll(r.lugar.coord)}
            icon={iconeLugar(i + 1, r.lugar.id === destaque?.lugar.id, r.lugar.id === encontro.vencedor)}
            eventHandlers={{ click: () => aoEscolher(r.lugar.id) }}
            zIndexOffset={r.lugar.id === destaque?.lugar.id ? 500 : 0}
            opacity={rotas && r.lugar.id !== destaque?.lugar.id ? 0.6 : 1}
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

      {destaque && (
        <div className="legenda-rota" aria-live="polite">
          <strong>{destaque.lugar.nome}</strong>
          <span>
            {carregandoRotas && !rotas
              ? 'Traçando rotas…'
              : rotas?.some((r) => r.estimado)
                ? 'Rotas pelas ruas · tracejado = estimado'
                : 'Rotas pelas ruas'}
          </span>
        </div>
      )}
    </div>
  );
}
