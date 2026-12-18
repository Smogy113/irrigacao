import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { encontrosRecentes } from '../sessao';

export function Inicio() {
  const navegar = useNavigate();
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const recentes = encontrosRecentes();

  async function entrar(ev: FormEvent) {
    ev.preventDefault();
    setErro(null);
    setIndo(true);
    try {
      navegar(`/e/${await api.idPorCodigo(codigo)}`);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setIndo(false);
    }
  }

  return (
    <main className="pagina estreita inicio">
      <div className="marca">
        <img src="/icone.svg" alt="" width={56} height={56} />
        <h1>Meio do Caminho</h1>
      </div>
      <p className="lead">
        Cada amigo diz de onde sai. O app acha o centro do grupo e mostra lanchonetes, restaurantes e bares
        que ficam perto <strong>para todos</strong>, com o tempo de viagem de cada um.
      </p>

      <Link to="/novo" className="botao primario grande">
        Criar encontro
      </Link>

      <form className="cartao" onSubmit={entrar}>
        <label htmlFor="codigo">Recebeu um código?</label>
        <div className="linha">
          <input
            id="codigo"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase())}
            placeholder="Ex.: K7QX2P"
            maxLength={6}
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button className="botao" disabled={codigo.trim().length < 6 || indo}>
            Entrar
          </button>
        </div>
        {erro && <p className="erro">{erro}</p>}
      </form>

      {recentes.length > 0 && (
        <section>
          <h2>Seus encontros</h2>
          <ul className="lista-simples">
            {recentes.map((r) => (
              <li key={r.id}>
                <Link to={`/e/${r.id}`}>{r.nome}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="passos">
        <li>Crie o encontro e mande o link no grupo.</li>
        <li>Cada pessoa informa de onde sai e como vai.</li>
        <li>Busquem "lanchonete", "bar", "pizzaria"… e vejam o ranking justo.</li>
        <li>Votem. O mais votado vira o local, com rota para cada um.</li>
      </ol>
    </main>
  );
}
