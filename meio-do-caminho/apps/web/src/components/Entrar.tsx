import { useState, type FormEvent } from 'react';
import type { Modo } from '@mdc/core';
import { api, type EncontroPublico } from '../api';
import { salvarSessao, ultimoNome, type Sessao } from '../sessao';
import { LocalPicker, type LocalEscolhido } from './LocalPicker';
import { SeletorModo } from './SeletorModo';

export function Entrar({
  encontro,
  aoEntrar,
}: {
  encontro: EncontroPublico;
  aoEntrar: (s: Sessao, e: EncontroPublico) => void;
}) {
  const [nome, setNome] = useState(ultimoNome);
  const [local, setLocal] = useState<LocalEscolhido | null>(null);
  const [modo, setModo] = useState<Modo>('carro');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(ev: FormEvent) {
    ev.preventDefault();
    if (!local) return;
    setEnviando(true);
    setErro(null);
    try {
      const r = await api.entrar(encontro.id, { nome: nome.trim(), origem: local.coord, modo });
      const s: Sessao = {
        ...r.participante,
        nome: nome.trim(),
        nomeEncontro: encontro.nome,
        modo,
        origem: local.coord,
        expiraEm: encontro.expiraEm,
      };
      salvarSessao(encontro.id, s);
      aoEntrar(s, r.encontro);
    } catch (e) {
      setErro((e as Error).message);
      setEnviando(false);
    }
  }

  return (
    <form className="cartao formulario" onSubmit={enviar}>
      <h2>Participar do encontro</h2>
      <label htmlFor="seu-nome">Seu nome</label>
      <input id="seu-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} required />
      <label>De onde você sai?</label>
      <LocalPicker valor={local} aoMudar={setLocal} perto={encontro.centro} />
      <label>Como você vai?</label>
      <SeletorModo valor={modo} aoMudar={setModo} />
      {erro && <p className="erro">{erro}</p>}
      <button className="botao primario" disabled={!nome.trim() || !local || enviando}>
        {enviando ? 'Entrando…' : 'Entrar no encontro'}
      </button>
      <p className="nota">Os outros veem só sua região aproximada (~1 km), nunca o endereço exato.</p>
    </form>
  );
}
