import { Link, Route, Routes } from 'react-router-dom';
import { Criar } from './pages/Criar';
import { EncontroPage } from './pages/Encontro';
import { Inicio } from './pages/Inicio';

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/novo" element={<Criar />} />
      <Route path="/e/:id" element={<EncontroPage />} />
      <Route
        path="*"
        element={
          <main className="pagina estreita">
            <h1>Página não encontrada</h1>
            <Link to="/">Voltar ao início</Link>
          </main>
        }
      />
    </Routes>
  );
}
