import { useEffect, useState } from 'react';
import { api } from './api';

// Nomes como aparecem no menu, no lugar dos nomes internos gravados no histórico.
const nomesModulo: Record<string, string> = {
  alunos: 'Alunos',
  aulas: 'Agenda',
  planejamentos: 'Planejamento',
  modelos: 'Modelos de plano de aula',
  acompanhamentos: 'Acompanhamento',
  necessidades: 'Necessidades educacionais',
  pacotes: 'Pacotes de aulas',
  pagamentos: 'Financeiro',
  comunicacoes: 'Comunicação',
  solicitacoes: 'Solicitações (LGPD)',
  professores: 'Professores',
  areaProfessor: 'Minha área',
  disciplinas: 'Disciplinas',
  conteudos: 'Conteúdos',
  aprendizados: 'Aprendizado por aluno',
  materiais: 'Materiais',
  avaliacoes: 'Avaliações',
  presencas: 'Presença',
  relatorios: 'Relatórios',
  configuracoes: 'Configurações',
  seguranca: 'Segurança e acesso',
};
type Evento = {
  id: number;
  data: string;
  usuario: string;
  modulo: string;
  acao: string;
  registroId: string;
  detalhes: unknown;
};
export default function Historico() {
  const [lista, setLista] = useState<Evento[]>([]);
  const [modulo, setModulo] = useState('');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [pagina, setPagina] = useState(1);
  const [erro, setErro] = useState('');
  async function carregar(p = 1) {
    setErro('');
    try {
      setLista(
        await api(`/historico?${new URLSearchParams({ modulo, inicio, fim, pagina: String(p) })}`),
      );
      setPagina(p);
    } catch (e) {
      setErro((e as Error).message);
    }
  }
  useEffect(() => {
    void carregar();
  }, []);
  return (
    <div className="cadastro">
      <h2>Histórico e auditoria</h2>
      <div className="campos">
        <label>
          Módulo
          <select value={modulo} onChange={(e) => setModulo(e.target.value)}>
            <option value="">Todos</option>
            {Object.entries(nomesModulo).map(([valor, rotulo]) => (
              <option key={valor} value={valor}>
                {rotulo}
              </option>
            ))}
          </select>
        </label>
        <label>
          De
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
        </label>
        <label>
          Até
          <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} />
        </label>
      </div>
      <button onClick={() => carregar()}>Consultar</button>
      {erro && (
        <p role="alert" className="erro">
          {erro}
        </p>
      )}
      <div className="tabela">
        <table>
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Usuário</th>
              <th scope="col">Módulo</th>
              <th scope="col">Ação</th>
              <th scope="col">Detalhes</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((e) => (
              <tr key={e.id}>
                <td>{new Date(e.data).toLocaleString('pt-BR')}</td>
                <td>{e.usuario}</td>
                <td>{nomesModulo[e.modulo] ?? e.modulo}</td>
                <td>{e.acao}</td>
                <td>
                  <details>
                    <summary>Ver alteração</summary>
                    <pre>{JSON.stringify(e.detalhes, null, 2)}</pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!lista.length && <p>Nenhum evento encontrado.</p>}
      <div className="acoes">
        <button disabled={pagina === 1} onClick={() => carregar(pagina - 1)}>
          Anterior
        </button>
        <span>Página {pagina}</span>
        <button disabled={lista.length < 100} onClick={() => carregar(pagina + 1)}>
          Próxima
        </button>
      </div>
    </div>
  );
}
