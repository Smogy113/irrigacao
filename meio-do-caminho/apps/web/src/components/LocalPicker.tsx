import { useState } from 'react';
import type { Coord } from '@mdc/core';
import { api } from '../api';

export interface LocalEscolhido {
  coord: Coord;
  rotulo: string;
}

/** Escolha da origem: GPS do aparelho ou endereço digitado. */
export function LocalPicker({
  valor,
  aoMudar,
  perto,
}: {
  valor: LocalEscolhido | null;
  aoMudar: (v: LocalEscolhido) => void;
  perto?: Coord | null;
}) {
  const [texto, setTexto] = useState('');
  const [opcoes, setOpcoes] = useState<{ nome: string; coord: Coord }[]>([]);
  const [estado, setEstado] = useState<'livre' | 'gps' | 'buscando'>('livre');
  const [erro, setErro] = useState<string | null>(null);

  function usarGps() {
    if (!navigator.geolocation) {
      setErro('Este aparelho não informa a localização. Digite um endereço.');
      return;
    }
    setEstado('gps');
    setErro(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setEstado('livre');
        aoMudar({ coord: { lat: pos.coords.latitude, lng: pos.coords.longitude }, rotulo: 'Minha localização atual' });
      },
      (e) => {
        setEstado('livre');
        setErro(
          e.code === e.PERMISSION_DENIED
            ? 'Permissão de localização negada. Digite um endereço, bairro ou estação.'
            : 'Não foi possível obter a localização. Digite um endereço.',
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }

  async function procurar() {
    if (texto.trim().length < 3) return;
    setEstado('buscando');
    setErro(null);
    try {
      const r = await api.geocodificar(texto, perto);
      setOpcoes(r);
      if (!r.length) setErro('Nenhum endereço encontrado. Tente incluir bairro e cidade.');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setEstado('livre');
    }
  }

  return (
    <div className="local-picker">
      <button type="button" className="botao" onClick={usarGps} disabled={estado === 'gps'}>
        {estado === 'gps' ? 'Localizando…' : '📍 Usar minha localização'}
      </button>
      <div className="ou">ou</div>
      <div className="linha">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void procurar();
            }
          }}
          placeholder="Endereço, bairro ou estação"
          aria-label="Endereço de saída"
        />
        <button type="button" className="botao" onClick={procurar} disabled={estado === 'buscando'}>
          {estado === 'buscando' ? '…' : 'Procurar'}
        </button>
      </div>
      {opcoes.length > 0 && (
        <ul className="opcoes">
          {opcoes.map((o) => (
            <li key={`${o.coord.lat},${o.coord.lng}`}>
              <button
                type="button"
                onClick={() => {
                  aoMudar({ coord: o.coord, rotulo: o.nome });
                  setOpcoes([]);
                }}
              >
                {o.nome}
              </button>
            </li>
          ))}
        </ul>
      )}
      {valor && <p className="escolhido">✓ {valor.rotulo}</p>}
      {erro && <p className="erro">{erro}</p>}
    </div>
  );
}
