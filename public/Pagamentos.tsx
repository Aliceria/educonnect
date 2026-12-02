import { useEffect, useMemo, useState } from 'react';
import Cadastro from './Cadastro';
import type { Referencia } from './Cadastro';
import { api } from './api';
import type { Registro } from '../src/banco';
import {
  dataDoMovimento, diasAteVencimento, diasAviso, filtrar, formasPagamento, moeda, numeroRecibo,
  situacao, situacaoPorAluno, situacoes, tipoDaCobranca, tiposCobranca, totais, valorPorExtenso,
} from '../src/financeiro';
import type { Filtro, Movimento } from '../src/financeiro';

type Saldo = Registro & { realizadas: number; cobradas: number; restantes: number; agendadas: number };

const dataBr = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d.split('-').reverse().join('/') : '—');

export default function Pagamentos() {
  const [saldos, setSaldos] = useState<Saldo[]>([]);
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [alunos, setAlunos] = useState<Referencia[]>([]);
  const [filtro, setFiltro] = useState<Filtro>({});
  const [recibo, setRecibo] = useState<Movimento | null>(null);
  const [erro, setErro] = useState('');
  const [atualizado, setAtualizado] = useState('');

  function carregar() {
    Promise.all([
      api<Saldo[]>('/saldos'),
      api<Registro[]>('/registros/pagamentos'),
      api<Record<string, Referencia[]>>('/referencias'),
    ])
      .then(([s, p, ref]) => {
        setSaldos(s);
        setRegistros(p);
        setAlunos(ref.alunos ?? []);
        setErro('');
        setAtualizado(new Date().toLocaleTimeString('pt-BR'));
      })
      .catch((e) => setErro((e as Error).message));
  }

  useEffect(() => {
    carregar();
    window.addEventListener('cadastro-atualizado', carregar);
    return () => window.removeEventListener('cadastro-atualizado', carregar);
  }, []);

  const movimentos = useMemo<Movimento[]>(
    () => registros.map((r) => ({ ...(r.dados as Omit<Movimento, 'id'>), id: r.id, valor: Number(r.dados.valor) })),
    [registros],
  );
  const nomeAluno = (id: string) => alunos.find((a) => a.id === id)?.nome ?? 'Aluno indisponível';
  const filtrados = filtrar(movimentos, filtro).sort((a, b) => dataDoMovimento(b).localeCompare(dataDoMovimento(a)));
  const resumo = totais(filtrados);
  const porAluno = situacaoPorAluno(movimentos).sort((a, b) => nomeAluno(a.alunoId).localeCompare(nomeAluno(b.alunoId)));
  const alterar = (campo: keyof Filtro, valor: string) => setFiltro((f) => ({ ...f, [campo]: valor || undefined }));
  const filtrando = Object.values(filtro).some(Boolean);

  return (
    <div className="financeiro">
      <h2>Financeiro</h2>
      {erro && <p role="alert" className="erro">{erro}</p>}

      <section className="cadastro" aria-labelledby="financeiro-resumo">
        <div className="cabecalho">
          <h3 id="financeiro-resumo">Resumo financeiro{filtrando ? ' (filtrado)' : ''}</h3>
          <button type="button" onClick={carregar}>Atualizar</button>
        </div>
        {atualizado && <p className="observacao" role="status">Atualizado às {atualizado}.</p>}
        <dl className="financeiro-indicadores">
          <div className="recebido"><dt>Total recebido</dt><dd>{moeda(resumo.recebido)}</dd></div>
          <div className="pendente"><dt>Total pendente</dt><dd>{moeda(resumo.pendente)}</dd></div>
          <div className="atrasado"><dt>Total em atraso</dt><dd>{moeda(resumo.atrasado)}</dd></div>
          <div><dt>Movimentações</dt><dd>{resumo.quantidade}</dd></div>
        </dl>
        {resumo.proximos.length > 0 && (
          <div className="financeiro-alerta" role="note">
            <strong>Vencem em até {diasAviso} dias:</strong>
            <ul>
              {resumo.proximos.map((m) => {
                const dias = diasAteVencimento(m.vencimento);
                return (
                  <li key={m.id}>
                    {nomeAluno(m.alunoId)} — {m.nome} ({tipoDaCobranca(m)}), {moeda(m.valor)},{' '}
                    {dias === 0 ? 'vence hoje' : `vence em ${dias} ${dias === 1 ? 'dia' : 'dias'} (${dataBr(m.vencimento)})`}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      <section className="cadastro" aria-labelledby="financeiro-movimentacoes">
        <h3 id="financeiro-movimentacoes">Movimentações financeiras</h3>
        <div className="filtros" role="search" aria-label="Filtrar movimentações">
          <label>
            Aluno
            <select value={filtro.alunoId ?? ''} onChange={(e) => alterar('alunoId', e.target.value)}>
              <option value="">Todos</option>
              {alunos.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </label>
          <label>
            De
            <input type="date" value={filtro.de ?? ''} max={filtro.ate} onChange={(e) => alterar('de', e.target.value)} />
          </label>
          <label>
            Até
            <input type="date" value={filtro.ate ?? ''} min={filtro.de} onChange={(e) => alterar('ate', e.target.value)} />
          </label>
          <label>
            Situação
            <select value={filtro.status ?? ''} onChange={(e) => alterar('status', e.target.value)}>
              <option value="">Todas</option>
              {situacoes.map((s) => <option key={s} value={s}>{s === 'Vencido' ? 'Em atraso' : s}</option>)}
            </select>
          </label>
          <label>
            Tipo
            <select value={filtro.tipo ?? ''} onChange={(e) => alterar('tipo', e.target.value)}>
              <option value="">Todos</option>
              {tiposCobranca.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <button type="button" disabled={!filtrando} onClick={() => setFiltro({})}>Limpar filtros</button>
        </div>
        <p className="observacao">
          O período considera a data de recebimento; para cobranças não recebidas, a data de vencimento.
        </p>
        {filtrados.length === 0 ? (
          <p className="relatorio-vazio">
            {movimentos.length === 0
              ? 'Nenhuma movimentação financeira cadastrada.'
              : 'Nenhuma movimentação encontrada com estes filtros.'}
          </p>
        ) : (
          <div className="tabela">
            <table>
              <caption>{filtrados.length} {filtrados.length === 1 ? 'movimentação' : 'movimentações'}</caption>
              <thead>
                <tr>
                  <th scope="col">Aluno</th><th scope="col">Descrição</th><th scope="col">Tipo</th>
                  <th scope="col">Vencimento</th><th scope="col">Recebido em</th><th scope="col">Forma</th>
                  <th scope="col">Valor</th><th scope="col">Situação</th><th scope="col">Recibo</th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map((m) => {
                  const s = situacao(m);
                  return (
                    <tr key={m.id}>
                      <th scope="row">
                        <button type="button" className="link" aria-label={`Ver histórico de ${nomeAluno(m.alunoId)}`}
                          onClick={() => alterar('alunoId', m.alunoId)}>{nomeAluno(m.alunoId)}</button>
                      </th>
                      <td>{m.nome}</td>
                      <td>{tipoDaCobranca(m)}</td>
                      <td>{dataBr(m.vencimento)}</td>
                      <td>{dataBr(m.recebidoEm)}</td>
                      <td>{m.forma || '—'}</td>
                      <td>{moeda(m.valor)}</td>
                      <td><span className={`financeiro-situacao ${s.toLowerCase()}`}>{s === 'Vencido' ? 'Em atraso' : s}</span></td>
                      <td>
                        {s === 'Recebido' ? (
                          <button type="button" aria-label={`Ver recibo de ${m.nome}, ${nomeAluno(m.alunoId)}`}
                            onClick={() => setRecibo(m)}>Recibo</button>
                        ) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {recibo && (
        <section className="cadastro recibo" aria-labelledby="recibo-titulo">
          <div className="cabecalho">
            <h3 id="recibo-titulo">Recibo nº {numeroRecibo(recibo.id, recibo.recebidoEm ?? '')}</h3>
            <div className="acoes">
              <button type="button" onClick={() => window.print()}>Imprimir ou salvar PDF</button>
              <button type="button" onClick={() => setRecibo(null)}>Fechar recibo</button>
            </div>
          </div>
          <p className="recibo-valor">{moeda(recibo.valor)}</p>
          <p>
            Recebemos de <strong>{nomeAluno(recibo.alunoId)}</strong> a importância de{' '}
            <strong>{moeda(recibo.valor)}</strong> ({valorPorExtenso(recibo.valor)}), referente a{' '}
            <strong>{recibo.nome}</strong> ({tipoDaCobranca(recibo).toLowerCase()}), paga via{' '}
            <strong>{recibo.forma || 'forma não informada'}</strong> em <strong>{dataBr(recibo.recebidoEm)}</strong>.
          </p>
          <dl className="recibo-detalhes">
            <div><dt>Vencimento</dt><dd>{dataBr(recibo.vencimento)}</dd></div>
            <div><dt>Data do recebimento</dt><dd>{dataBr(recibo.recebidoEm)}</dd></div>
            <div><dt>Forma de pagamento</dt><dd>{recibo.forma || '—'}</dd></div>
            <div><dt>Emitido em</dt><dd>{new Date().toLocaleString('pt-BR')}</dd></div>
          </dl>
          <p className="recibo-assinatura">EduConnect — Aulas particulares</p>
        </section>
      )}

      <section className="cadastro" aria-labelledby="financeiro-alunos">
        <h3 id="financeiro-alunos">Situação financeira por aluno</h3>
        {porAluno.length === 0 ? (
          <p className="relatorio-vazio">Nenhuma movimentação financeira cadastrada.</p>
        ) : (
          <div className="tabela">
            <table>
              <thead>
                <tr>
                  <th scope="col">Aluno</th><th scope="col">Situação</th><th scope="col">Recebido</th>
                  <th scope="col">Pendente</th><th scope="col">Em atraso</th><th scope="col">Histórico</th>
                </tr>
              </thead>
              <tbody>
                {porAluno.map((a) => (
                  <tr key={a.alunoId}>
                    <th scope="row">{nomeAluno(a.alunoId)}</th>
                    <td>{a.condicao}</td>
                    <td>{moeda(a.recebido)}</td>
                    <td>{moeda(a.pendente)}</td>
                    <td>{moeda(a.atrasado)}</td>
                    <td>
                      <button type="button" aria-label={`Ver histórico financeiro de ${nomeAluno(a.alunoId)}`}
                        onClick={() => {
                          setFiltro({ alunoId: a.alunoId });
                          document.getElementById('financeiro-movimentacoes')?.scrollIntoView();
                        }}>
                        Ver histórico
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Cadastro
        titulo="Cobranças e pagamentos"
        tipo="pagamentos"
        aviso="Cobranças não recebidas passam a constar como em atraso automaticamente após o vencimento."
        campos={[
          { nome: 'tipo', rotulo: 'Tipo de cobrança', opcoes: [...tiposCobranca] },
          { nome: 'nome', rotulo: 'Descrição', ajuda: 'Ex.: Mensalidade de março, Aula de 10/03, Pacote 8 aulas.' },
          { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos' },
          { nome: 'pacoteId', rotulo: 'Pacote', fonte: 'pacotes', depende: 'alunoId',
            obrigatorioQuando: { campo: 'tipo', valores: ['Pacote'] },
            ajuda: 'Somente para cobranças do tipo Pacote.' },
          { nome: 'aulaId', rotulo: 'Aula', fonte: 'aulas', depende: 'alunoId', opcional: true,
            ajuda: 'Opcional, somente para Aula avulsa.' },
          { nome: 'valor', rotulo: 'Valor (R$)', tipo: 'numero', minimo: 0.01, passo: 0.01 },
          { nome: 'vencimento', rotulo: 'Vencimento', tipo: 'data' },
          { nome: 'status', rotulo: 'Situação', opcoes: ['Pendente', 'Recebido'],
            ajuda: 'O atraso é identificado automaticamente pela data de vencimento.' },
          { nome: 'recebidoEm', rotulo: 'Recebido em', tipo: 'data',
            obrigatorioQuando: { campo: 'status', valores: ['Recebido'] } },
          { nome: 'forma', rotulo: 'Forma de pagamento', opcoes: [...formasPagamento],
            obrigatorioQuando: { campo: 'status', valores: ['Recebido'] } },
          { nome: 'comprovante', rotulo: 'Referência do comprovante', tipo: 'area', opcional: true },
        ]}
      />

      <Cadastro
        titulo="Pacotes de aulas"
        tipo="pacotes"
        campos={[
          { nome: 'nome', rotulo: 'Nome' },
          { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos' },
          { nome: 'quantidade', rotulo: 'Aulas contratadas', tipo: 'numero', minimo: 1, passo: 1, inicial: 4 },
          { nome: 'valor', rotulo: 'Valor do pacote (R$)', tipo: 'numero', minimo: 0, passo: 0.01 },
          { nome: 'politicaFalta', rotulo: 'Falta do aluno', opcoes: ['Não cobrar', 'Cobrar'] },
          { nome: 'politicaCancelamento', rotulo: 'Cancelamento pelo aluno', opcoes: ['Não cobrar', 'Cobrar'] },
        ]}
      />

      <section className="cadastro" aria-labelledby="financeiro-saldos">
        <h3 id="financeiro-saldos">Saldo de aulas dos pacotes</h3>
        {saldos.length ? (
          <ul className="financeiro-saldos">
            {saldos.map((p) => (
              <li key={p.id}>
                <strong>{String(p.dados.nome)}</strong> — {nomeAluno(String(p.dados.alunoId))}:{' '}
                {p.realizadas} realizadas, {p.cobradas} faltas/cancelamentos cobrados,{' '}
                <strong>{p.restantes} restantes</strong> de {String(p.dados.quantidade)} ({p.agendadas} agendadas).
                <progress max={Number(p.dados.quantidade)} value={Math.max(0, Number(p.dados.quantidade) - p.restantes)}
                  aria-label={`Aulas usadas do pacote ${String(p.dados.nome)}`} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="relatorio-vazio">Nenhum pacote cadastrado.</p>
        )}
      </section>
    </div>
  );
}
