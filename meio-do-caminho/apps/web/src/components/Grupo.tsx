import { useState } from 'react';
import { ROTULO_MODO, type Modo } from '@mdc/core';
import { api, type EncontroPublico } from '../api';
import { corDe, iniciais } from '../formato';
import { apagarSessao, salvarSessao, type Sessao } from '../sessao';
import { Compartilhar } from './Compartilhar';
import { LocalPicker, type LocalEscolhido } from './LocalPicker';
import { ICONE_MODO, SeletorModo } from './SeletorModo';

export function Grupo({
  encontro,
  sessao,
  aoMudar,
  aoAtualizarSessao,
  aoSair,
}: {
  encontro: EncontroPublico;
  sessao: Sessao;
  aoMudar: (e: EncontroPublico) => void;
  aoAtualizarSessao: (s: Sessao) => void;
  aoSair: () => void;
}) {
  const [editando, setEditando] = useState(false);
  const [local, setLocal] = useState<LocalEscolhido | null>(null);
  const [modo, setModo] = useState<Modo>(sessao.modo);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar() {
    setErro(null);
    try {
      const dados = { modo, ...(local ? { origem: local.coord } : {}) };
      aoMudar(await api.atualizar(encontro.id, sessao, dados));
      const nova = { ...sessao, ...dados };
      salvarSessao(encontro.id, nova);
      aoAtualizarSessao(nova);
      setEditando(false);
      setLocal(null);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function sair() {
    if (!confirm('Sair do encontro? Sua localização será apagada.')) return;
    try {
      aoMudar(await api.sair(encontro.id, sessao));
    } catch {
      /* já saiu */
    }
    apagarSessao(encontro.id);
    aoSair();
  }

  return (
    <section className="cartao grupo">
      <h2>Quem vai</h2>
      <ul className="pessoas">
        {encontro.participantes.map((p, i) => (
          <li key={p.id}>
            <span className="avatar" style={{ background: corDe(i) }}>
              {iniciais(p.nome)}
            </span>
            <span className="nome">
              {p.nome}
              {p.id === sessao.id && <em> (você)</em>}
            </span>
            <span className="modo">
              {ICONE_MODO[p.modo]} {ROTULO_MODO[p.modo]}
            </span>
          </li>
        ))}
      </ul>

      {editando ? (
        <div className="formulario">
          <label>Novo ponto de saída (opcional)</label>
          <LocalPicker valor={local} aoMudar={setLocal} perto={encontro.centro} />
          <label>Como você vai?</label>
          <SeletorModo valor={modo} aoMudar={setModo} />
          {erro && <p className="erro">{erro}</p>}
          <div className="acoes">
            <button type="button" className="botao primario" onClick={salvar}>
              Salvar
            </button>
            <button type="button" className="botao" onClick={() => setEditando(false)}>
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <div className="acoes">
          <button type="button" className="botao" onClick={() => setEditando(true)}>
            Mudar meu local ou transporte
          </button>
          <button type="button" className="botao perigo" onClick={sair}>
            Sair
          </button>
        </div>
      )}

      <Compartilhar encontro={encontro} />
    </section>
  );
}
