import { useState, type FormEvent } from 'react';
import { ROTULO_CRITERIO, type Criterio } from '@mdc/core';
import { api, type Credencial, type EncontroPublico } from '../api';

const ATALHOS = ['Lanchonete', 'Restaurante', 'Pizzaria', 'Bar', 'Café', 'Sorveteria', 'Cinema', 'Shopping'];

export function Busca({
  encontro,
  credencial,
  aoMudar,
}: {
  encontro: EncontroPublico;
  credencial: Credencial;
  aoMudar: (e: EncontroPublico) => void;
}) {
  const [termo, setTermo] = useState(encontro.busca?.termo ?? '');
  const [criterio, setCriterio] = useState<Criterio>(encontro.busca?.criterio ?? 'equilibrado');
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function buscar(t = termo, c = criterio) {
    if (t.trim().length < 2) return;
    setTermo(t);
    setBuscando(true);
    setErro(null);
    try {
      aoMudar(await api.buscar(encontro.id, credencial, t.trim(), c));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBuscando(false);
    }
  }

  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    void buscar();
  };

  return (
    <section className="cartao busca">
      <h2>O que vocês querem?</h2>
      <div className="chips rolagem">
        {ATALHOS.map((a) => (
          <button
            key={a}
            type="button"
            className={`chip ${termo.toLowerCase() === a.toLowerCase() ? 'ativo' : ''}`}
            onClick={() => void buscar(a)}
            disabled={buscando}
          >
            {a}
          </button>
        ))}
      </div>
      <form className="linha" onSubmit={enviar}>
        <input
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Ou digite: hamburgueria, açaí, boliche…"
          aria-label="Tipo de lugar"
        />
        <button className="botao primario" disabled={buscando || termo.trim().length < 2}>
          {buscando ? 'Calculando…' : 'Buscar'}
        </button>
      </form>
      <label className="criterio">
        Prioridade
        <select
          value={criterio}
          onChange={(e) => {
            const c = e.target.value as Criterio;
            setCriterio(c);
            if (encontro.busca) void buscar(termo || encontro.busca.termo, c);
          }}
        >
          {(Object.keys(ROTULO_CRITERIO) as Criterio[]).map((c) => (
            <option key={c} value={c}>
              {ROTULO_CRITERIO[c]}
            </option>
          ))}
        </select>
      </label>
      {encontro.participantes.length < 2 && (
        <p className="aviso">Convide pelo menos mais uma pessoa para o ranking fazer sentido.</p>
      )}
      {encontro.busca?.desatualizada && !buscando && (
        <p className="aviso">
          O grupo mudou desde a última busca.{' '}
          <button type="button" className="link" onClick={() => void buscar(encontro.busca!.termo)}>
            Recalcular
          </button>
        </p>
      )}
      {erro && <p className="erro">{erro}</p>}
    </section>
  );
}
