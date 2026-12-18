import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';

export function Criar() {
  const navegar = useNavigate();
  const [nome, setNome] = useState('');
  const [quando, setQuando] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);

  async function criar(ev: FormEvent) {
    ev.preventDefault();
    setCriando(true);
    setErro(null);
    try {
      const iso = quando ? new Date(quando).toISOString() : undefined;
      const e = await api.criar(nome.trim(), iso);
      navegar(`/e/${e.id}`);
    } catch (e) {
      setErro((e as Error).message);
      setCriando(false);
    }
  }

  return (
    <main className="pagina estreita">
      <Link to="/" className="voltar">
        ← Início
      </Link>
      <h1>Novo encontro</h1>
      <form className="cartao formulario" onSubmit={criar}>
        <label htmlFor="nome">Nome do encontro</label>
        <input
          id="nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Ex.: Lanche de sexta"
          maxLength={80}
          required
          autoFocus
        />
        <label htmlFor="quando">Dia e hora (opcional)</label>
        <input id="quando" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} />
        {erro && <p className="erro">{erro}</p>}
        <button className="botao primario" disabled={!nome.trim() || criando}>
          {criando ? 'Criando…' : 'Criar e convidar'}
        </button>
      </form>
      <p className="nota">O encontro e as localizações são apagados 48 horas depois de criados.</p>
    </main>
  );
}
