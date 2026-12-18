import { useState } from 'react';
import { api, type Credencial, type EncontroPublico } from '../api';
import { corDe, minutos } from '../formato';

export function Ranking({
  encontro,
  credencial,
  destaque,
  aoDestacar,
  aoMudar,
}: {
  encontro: EncontroPublico;
  credencial: Credencial;
  destaque: string | null;
  aoDestacar: (id: string) => void;
  aoMudar: (e: EncontroPublico) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const busca = encontro.busca!;
  const meuVoto = encontro.votos[credencial.id] ?? null;
  const cores = new Map(encontro.participantes.map((p, i) => [p.id, corDe(i)]));
  const nomes = new Map(encontro.participantes.map((p) => [p.id, p.nome]));

  async function votar(lugarId: string) {
    setErro(null);
    try {
      aoMudar(await api.votar(encontro.id, credencial, meuVoto === lugarId ? null : lugarId));
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  if (!busca.resultados.length) {
    return (
      <section className="cartao">
        <p>Nenhum lugar de "{busca.termo}" encontrado perto do centro do grupo. Tente outro tipo de lugar.</p>
      </section>
    );
  }

  return (
    <section className="ranking">
      <h2>
        {busca.resultados.length} lugares de "{busca.termo}"
        <small> · busca de {busca.por}</small>
      </h2>
      <p className="nota dica">Toque em um lugar para ver no mapa a rota de cada pessoa pelas ruas.</p>
      {erro && <p className="erro">{erro}</p>}
      <ol>
        {busca.resultados.map((r, i) => {
          const votos = encontro.contagem[r.lugar.id] ?? 0;
          const quem = Object.entries(encontro.votos)
            .filter(([, l]) => l === r.lugar.id)
            .map(([pid]) => nomes.get(pid))
            .filter(Boolean);
          const ativo = destaque === r.lugar.id;
          return (
            <li
              key={r.lugar.id}
              className={`cartao lugar ${ativo ? 'ativo' : ''} ${encontro.vencedor === r.lugar.id ? 'vencedor' : ''}`}
              onClick={() => aoDestacar(r.lugar.id)}
            >
              <div className="lugar-topo">
                <span className="posicao">{i + 1}</span>
                <div className="lugar-info">
                  <h3>{r.lugar.nome}</h3>
                  <p className="meta">
                    {r.lugar.avaliacao !== undefined && <span>★ {r.lugar.avaliacao.toFixed(1)}</span>}
                    {r.lugar.categoria && <span>{r.lugar.categoria}</span>}
                    {r.lugar.endereco && <span>{r.lugar.endereco}</span>}
                  </p>
                </div>
              </div>

              <ul className="tempos">
                {encontro.participantes.map((p) =>
                  r.tempos[p.id] === undefined ? null : (
                    <li key={p.id} style={{ ['--cor' as string]: cores.get(p.id) }}>
                      <span className="bolinha" />
                      {p.id === credencial.id ? 'Você' : p.nome}
                      <strong>{minutos(r.tempos[p.id]!)}</strong>
                    </li>
                  ),
                )}
              </ul>

              <p className="resumo">
                Ninguém leva mais que <strong>{minutos(r.maior)}</strong> · média {minutos(Math.round(r.media))} ·
                diferença {minutos(r.diferenca)}
                {r.estimado && <span className="selo" title="Calculado pela distância, sem rota exata"> estimado</span>}
              </p>

              <div className="acoes">
                <button
                  type="button"
                  className={`botao ${meuVoto === r.lugar.id ? 'primario' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void votar(r.lugar.id);
                  }}
                >
                  {meuVoto === r.lugar.id ? '✓ Seu voto' : 'Votar'}
                </button>
                {votos > 0 && (
                  <span className="votos">
                    {votos} {votos === 1 ? 'voto' : 'votos'}: {quem.join(', ')}
                  </span>
                )}
                {r.lugar.link && (
                  <a href={r.lugar.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                    Ver lugar
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
