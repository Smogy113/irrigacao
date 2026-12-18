import { linkGoogleMaps, linkUber, linkWaze } from '@mdc/core';
import type { EncontroPublico } from '../api';
import { minutos } from '../formato';
import type { Sessao } from '../sessao';

/** Local mais votado, com a rota de quem está vendo. */
export function Vencedor({ encontro, sessao }: { encontro: EncontroPublico; sessao: Sessao }) {
  const r = encontro.busca?.resultados.find((x) => x.lugar.id === encontro.vencedor);
  if (!r) return null;
  const votos = encontro.contagem[r.lugar.id] ?? 0;
  const total = encontro.participantes.length;
  const meu = r.tempos[sessao.id];
  return (
    <section className="cartao vencedor-banner">
      <p className="rotulo">Local escolhido · {votos} de {total} votos</p>
      <h2>{r.lugar.nome}</h2>
      {r.lugar.endereco && <p className="meta">{r.lugar.endereco}</p>}
      {meu !== undefined && <p>Você chega em cerca de {minutos(meu)}.</p>}
      <div className="acoes">
        <a className="botao primario" href={linkGoogleMaps(r.lugar.coord, sessao.modo, sessao.origem)} target="_blank" rel="noreferrer">
          Google Maps
        </a>
        <a className="botao" href={linkWaze(r.lugar.coord)} target="_blank" rel="noreferrer">
          Waze
        </a>
        <a className="botao" href={linkUber(r.lugar.coord, r.lugar.nome)} target="_blank" rel="noreferrer">
          Uber
        </a>
      </div>
    </section>
  );
}
