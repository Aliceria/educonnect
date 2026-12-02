import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import type { meusDados } from '../src/modulos/AreaProfessor';
import { podeAcessar } from '../src/permissoes';
import { dataBr, telefoneBr } from '../src/formato';
import Professores from './Professores';

const rotulosAluno: Record<string, string> = {
  nome: 'Nome',
  idade: 'Idade',
  dataNascimento: 'Data de nascimento',
  telefone: 'Telefone',
  email: 'E-mail',
  responsavel: 'Responsável',
  parentesco: 'Parentesco',
  contatoResponsavel: 'Telefone do responsável',
  emailResponsavel: 'E-mail do responsável',
  serie: 'Série',
  escola: 'Escola',
  disciplina: 'Disciplinas',
  modalidade: 'Modalidade',
  objetivo: 'Objetivo',
  status: 'Situação',
};

function AlterarSenha() {
  const [aberto, setAberto] = useState(false);
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetir, setRepetir] = useState('');
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);
  return (
    <section className="cadastro">
      <div className="cabecalho">
        <h3>Senha de acesso</h3>
        {!aberto && (
          <button type="button" onClick={() => { setAberto(true); setMensagem(''); }}>
            Alterar senha
          </button>
        )}
      </div>
      {mensagem && <p role="status" className="sucesso">{mensagem}</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      {aberto && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setErro('');
            if (nova !== repetir) {
              setErro('A confirmação não confere com a nova senha.');
              return;
            }
            setOcupado(true);
            try {
              await api('/auth/senha', 'PUT', { senhaAtual: atual, novaSenha: nova });
              setAberto(false);
              setAtual('');
              setNova('');
              setRepetir('');
              setMensagem('Senha alterada. Outras sessões abertas foram encerradas.');
            } catch (e) {
              setErro((e as Error).message);
            } finally {
              setOcupado(false);
            }
          }}
        >
          <fieldset disabled={ocupado}>
            <legend>Alterar senha</legend>
            <label>
              Senha atual
              <input type="password" autoComplete="current-password" required maxLength={128}
                value={atual} onChange={(e) => setAtual(e.target.value)} />
            </label>
            <label>
              Nova senha
              <input type="password" autoComplete="new-password" required minLength={10} maxLength={128}
                aria-describedby="nova-senha-ajuda" value={nova} onChange={(e) => setNova(e.target.value)} />
            </label>
            <small id="nova-senha-ajuda">Use pelo menos 10 caracteres.</small>
            <label>
              Repita a nova senha
              <input type="password" autoComplete="new-password" required minLength={10} maxLength={128}
                value={repetir} onChange={(e) => setRepetir(e.target.value)} />
            </label>
            <div className="acoes">
              <button type="submit">{ocupado ? 'Salvando...' : 'Salvar nova senha'}</button>
              <button type="button" onClick={() => { setAberto(false); setErro(''); }}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}

export default function AreaProfessor() {
  const [dados, setDados] = useState<ReturnType<typeof meusDados> | null>(null);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [tipo, setTipo] = useState('Correção');
  const [descricao, setDescricao] = useState('');
  const [perfil, setPerfil] = useState<{ nome: string; email: string; telefone: string } | null>(null);
  const [pedido, setPedido] = useState('');
  const [resposta, setResposta] = useState('');
  const consulta = useRef(0);

  function carregar() {
    const atual = ++consulta.current;
    api<ReturnType<typeof meusDados>>('/meus-dados')
      .then(dados => { if (atual === consulta.current) { setDados(dados); setErro(''); } })
      .catch((e) => { if (atual === consulta.current) setErro((e as Error).message); });
  }

  useEffect(() => {
    carregar();
    window.addEventListener('focus', carregar);
    window.addEventListener('cadastro-atualizado', carregar);
    const timer = setInterval(() => { if (!document.hidden) carregar(); }, 30000);
    return () => {
      consulta.current++;
      window.removeEventListener('focus', carregar);
      window.removeEventListener('cadastro-atualizado', carregar);
      clearInterval(timer);
    };
  }, []);

  const usuario = dados?.usuario;
  const administrador = usuario?.perfil === 'Administrador';
  const pendentes = dados?.solicitacoes.filter((s) => s.dados.status !== 'Concluída').length ?? 0;

  return (
    <>
      <h2>Minha área</h2>

      {erro && <p role="alert" className="erro">{erro}</p>}
      {mensagem && <p role="status" className="sucesso">{mensagem}</p>}

      <section className="cadastro">
        <div className="cabecalho">
          <h3>Meus dados</h3>
          {usuario && !perfil && (
            <button
              type="button"
              onClick={() =>
                setPerfil({ nome: usuario.nome, email: usuario.email, telefone: usuario.telefone ?? '' })
              }
            >
              Editar meus dados
            </button>
          )}
        </div>

        {usuario && !perfil && (
          <dl className="material-detalhes">
            <dt>Nome</dt><dd>{usuario.nome}</dd>
            <dt>E-mail</dt><dd>{usuario.email}</dd>
            <dt>Telefone</dt><dd>{usuario.telefone ? telefoneBr(usuario.telefone) : 'Não informado'}</dd>
            <dt>Perfil</dt><dd>{usuario.perfil}</dd>
          </dl>
        )}

        {perfil && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api('/auth/perfil', 'PUT', perfil);
                setPerfil(null);
                setMensagem('Dados atualizados.');
                carregar();
              } catch (e) {
                setErro((e as Error).message);
              }
            }}
          >
            <label>
              Nome
              <input required value={perfil.nome} onChange={(e) => setPerfil({ ...perfil, nome: e.target.value })} />
            </label>
            <label>
              E-mail
              <input type="email" autoComplete="email" required value={perfil.email}
                onChange={(e) => setPerfil({ ...perfil, email: e.target.value })} />
            </label>
            <label>
              Telefone
              <input type="tel" autoComplete="tel" value={perfil.telefone}
                onChange={(e) => setPerfil({ ...perfil, telefone: e.target.value })} />
            </label>
            <div className="acoes">
              <button type="submit">Salvar meus dados</button>
              <button type="button" onClick={() => setPerfil(null)}>Cancelar</button>
            </div>
          </form>
        )}
      </section>

      {usuario && <AlterarSenha />}

      {usuario?.perfil === 'Professor' && podeAcessar(usuario, 'professores') && (
        <section className="cadastro">
          <p>Seus horários de atendimento, disciplinas e valor da aula.</p>
          <Professores administrador={false} proprio />
        </section>
      )}

      {dados?.aluno && (
        <>
          <section className="cadastro">
            <h3>Cadastro do aluno</h3>
            <dl className="material-detalhes">
              {Object.entries(dados.aluno)
                .filter(([, valor]) => valor !== undefined && valor !== '')
                .map(([campo, valor]) => (
                  <div key={campo}>
                    <dt>{rotulosAluno[campo] ?? campo}</dt>
                    <dd>
                      {['telefone', 'contatoResponsavel'].includes(campo)
                        ? telefoneBr(valor)
                        : campo === 'dataNascimento' ? dataBr(valor) : String(valor)}
                    </dd>
                  </div>
                ))}
            </dl>
          </section>

          <section className="cadastro">
            <h3>Agenda e tarefas</h3>
            {!dados.aulas.length && !dados.tarefas.length && <p>Nenhuma aula ou tarefa no momento.</p>}
            {dados.aulas.map((a) => (
              <p key={a.id}>
                {dataBr(a.data)} às {String(a.hora)} — {String(a.status)}{' '}
                {Boolean(a.link) && (
                  <a href={String(a.link)} target="_blank" rel="noreferrer">
                    Videochamada<span className="somente-leitor"> (abre em nova aba)</span>
                  </a>
                )}
              </p>
            ))}
            {dados.tarefas.map((t) => (
              <p key={t.id}>{String(t.tarefa)}</p>
            ))}
          </section>

          <section className="cadastro">
            <div className="cabecalho"><h3>Materiais compartilhados</h3>
              <button type="button" onClick={carregar}>Atualizar materiais</button></div>

            {dados.materiais.length ? (
              dados.materiais.map((m) => (
                <article className="material-cartao" key={m.id}>
                  <h4><a href={`/api/compartilhados/${m.id}`} target="_blank" rel="noreferrer">{m.nome}<span className="somente-leitor"> (abre em nova aba)</span></a></h4>
                  {m.descricao && <p>{m.descricao}</p>}
                  <p>{m.disciplina}{m.aula ? ' — Aula: ' + new Date(m.aula).toLocaleString('pt-BR') : ''}</p>
                  <p>Compartilhado por {m.autor} em {new Date(m.data).toLocaleString('pt-BR')}.</p>
                  <p>Disponível até {new Date(m.expiraEm).toLocaleString('pt-BR')}.</p>
                </article>
              ))
            ) : (
              <p>Nenhum material disponível.</p>
            )}
            <details>
              <summary>Histórico de materiais ({dados.historicoMateriais.length})</summary>
              {dados.historicoMateriais.map(m => <article className="material-historico" key={m.id}>
                <h4>{m.nome}</h4><p>{m.disciplina} — {m.situacao}</p>
                {m.descricao && <p>{m.descricao}</p>}
                <p>Compartilhado em {new Date(m.data).toLocaleString('pt-BR')} por {m.autor}.</p>
              </article>)}
            </details>
          </section>

          {dados.usuario.perfil === 'Responsável' && (
            <section className="cadastro">
              <h3>Pagamentos</h3>
              {!dados.pagamentos.length && <p>Nenhuma cobrança registrada.</p>}
              {dados.pagamentos.map((p) => (
                <p key={p.id}>
                  Vencimento {dataBr(p.vencimento)} —{' '}
                  {Number(p.valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}{' '}
                  — {String(p.status)}
                </p>
              ))}
            </section>
          )}
        </>
      )}

      <section className="cadastro">
        <details className="lgpd" open={administrador && pendentes > 0}>
          <summary>
            Privacidade dos seus dados (LGPD)
            {administrador && pendentes > 0 && ` — ${pendentes} ${pendentes === 1 ? 'solicitação pendente' : 'solicitações pendentes'}`}
          </summary>

          <p>
            Usamos seus dados só para organizar aulas, acompanhamento e pagamentos. Cada professor vê
            apenas os próprios alunos, e a administração cuida dos acessos.
          </p>
          <p>
            Você pode pedir a correção ou a exclusão dos seus dados, ou saber como eles são usados. O
            pedido fica registrado aqui e a administração responde por esta mesma tela.
          </p>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await api('/privacidade', 'POST', { tipo, descricao });
                setDescricao('');
                setMensagem('Solicitação registrada.');
                carregar();
              } catch (e) {
                setErro((e as Error).message);
              }
            }}
          >
            <label>
              O que você deseja
              <select value={tipo} onChange={(e) => setTipo(e.target.value)}>
                <option>Correção</option>
                <option>Exclusão</option>
                <option>Informações sobre tratamento</option>
              </select>
            </label>
            <label>
              Descreva o pedido
              <textarea required maxLength={2000} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
            </label>
            <button type="submit">Registrar solicitação</button>
          </form>

          {dados?.solicitacoes.map((s) => (
            <div key={s.id}>
              <p>
                {String(s.dados.tipo)} — {String(s.dados.status)} — {String(s.dados.descricao)}
              </p>
              {Boolean(s.dados.resposta) && <p>Resposta: {String(s.dados.resposta)}</p>}
              {administrador && (
                <button
                  type="button"
                  onClick={() => {
                    setPedido(s.id);
                    setResposta(String(s.dados.resposta ?? ''));
                  }}
                >
                  Responder
                </button>
              )}
            </div>
          ))}

          {pedido && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api('/privacidade/' + pedido, 'PUT', {
                    status: 'Concluída',
                    resposta,
                    versao: dados?.solicitacoes.find((s) => s.id === pedido)?.versao,
                  });
                  setPedido('');
                  carregar();
                } catch (e) {
                  setErro((e as Error).message);
                }
              }}
            >
              <label>
                Resposta da administração
                <textarea required maxLength={2000} value={resposta} onChange={(e) => setResposta(e.target.value)} />
              </label>
              <button type="submit">Concluir solicitação</button>
              <button type="button" onClick={() => setPedido('')}>Cancelar</button>
            </form>
          )}
        </details>
      </section>
    </>
  );
}
