import { useEffect, useState } from 'react';
import Cadastro from './Cadastro';
import type { Referencia } from './Cadastro';
import type { Dados, Registro, Usuario } from '../src/banco';
import { podeAcessar } from '../src/permissoes';
import { dataBr } from '../src/formato';
import { api } from './api';

const assuntos = [
  'Confirmação de aula',
  'Lembrete de aula',
  'Pagamento pendente',
  'Cancelamento',
  'Reagendamento',
  'Tarefa e material',
  'Outro',
];

// Texto sugerido para cada assunto, com o nome do aluno e a próxima aula preenchidos.
function modelo(assunto: string, form: Dados, refs: Record<string, Referencia[]>) {
  const aluno = refs.alunos?.find((a) => a.id === form.alunoId);
  const primeiroNome = String(aluno?.nome ?? '').split(' ')[0];
  const saudacao =
    form.destinatario === 'Responsável'
      ? `Olá! Sobre as aulas de ${primeiroNome || 'seu filho(a)'}:`
      : `Olá${primeiroNome ? `, ${primeiroNome}` : ''}!`;
  const agora = new Date().toISOString().slice(0, 16);
  const proxima = (refs.aulas ?? [])
    .filter((a) => a.alunoId === form.alunoId && String(a.data) >= agora && (!a.status || a.status === 'Agendada'))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)))[0];
  const quando = proxima ? dataBr(proxima.data) : '[data] às [horário]';
  const textos: Record<string, string> = {
    'Confirmação de aula': `${saudacao} Confirmo nossa aula em ${quando}. Qualquer imprevisto, me avise.`,
    'Lembrete de aula': `${saudacao} Lembrete: temos aula em ${quando}. Até lá!`,
    'Pagamento pendente': `${saudacao} Consta um pagamento pendente das aulas. Pode verificar, por favor? Se já pagou, desconsidere esta mensagem.`,
    Cancelamento: `${saudacao} Infelizmente precisarei cancelar a aula de ${quando}. Vamos combinar uma reposição?`,
    Reagendamento: `${saudacao} A aula foi reagendada para ${quando}. Qualquer dúvida, estou à disposição.`,
    'Tarefa e material': `${saudacao} Deixei a tarefa e o material da última aula. Qualquer dúvida, me chame.`,
  };
  return textos[assunto] ?? '';
}

export default function Comunicacao() {
  const [link, setLink] = useState<{ id: string; url: string } | null>(null);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [financeiro, setFinanceiro] = useState(false);

  useEffect(() => {
    api<Usuario>('/auth/eu')
      .then((u) => setFinanceiro(podeAcessar(u, 'pagamentos')))
      .catch(() => setFinanceiro(false));
  }, []);

  async function preparar(id: string) {
    setLink(null);
    setErro('');
    setMensagem('');
    try {
      const resposta = await api<{ url: string }>(`/comunicacoes/${id}/abrir`);
      setLink({ id, url: resposta.url });
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function marcarEnviada(r: Registro) {
    setErro('');
    try {
      await api(`/registros/comunicacoes/${r.id}`, 'PUT', {
        dados: { ...r.dados, status: 'Enviada manualmente' },
        versao: r.versao,
      });
      setLink(null);
      setMensagem('Mensagem marcada como enviada.');
      window.dispatchEvent(new Event('cadastro-atualizado'));
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <>
      <h2>Comunicação</h2>

      <p>
        Escreva a mensagem, clique em "Preparar envio" e envie pelo aplicativo. Depois, use "Marcar
        como enviada". O sistema registra o envio, mas não confirma a entrega.
      </p>

      {erro && <p role="alert" className="erro">{erro}</p>}
      {mensagem && <p role="status" className="sucesso">{mensagem}</p>}

      <Cadastro
        titulo="Mensagens e avisos"
        tipo="comunicacoes"
        novo="Nova mensagem"
        vazio="Nenhuma mensagem registrada."
        salvo="Mensagem salva."
        campos={[
          { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos' },
          { nome: 'destinatario', rotulo: 'Destinatário', opcoes: ['Aluno', 'Responsável'] },
          { nome: 'canal', rotulo: 'Canal', opcoes: ['WhatsApp', 'E-mail'] },
          {
            nome: 'assunto',
            rotulo: 'Assunto',
            opcoes: assuntos.filter((a) => financeiro || a !== 'Pagamento pendente'),
            ajuda: 'Ao escolher o assunto, a mensagem recebe um texto sugerido que pode ser editado.',
          },
          { nome: 'mensagem', rotulo: 'Mensagem', tipo: 'area' },
          { nome: 'status', rotulo: 'Situação', opcoes: ['Rascunho', 'Enviada manualmente'] },
        ]}
        aoMudar={(campo, form, refs, anterior) => {
          if (!['assunto', 'alunoId', 'destinatario'].includes(campo)) return form;
          // Só substitui o texto se ele estiver vazio ou ainda for a sugestão anterior (não editada).
          const atual = String(form.mensagem ?? '');
          if (atual && atual !== modelo(String(anterior.assunto), anterior, refs)) return form;
          return { ...form, mensagem: modelo(String(form.assunto), form, refs) };
        }}
        acoes={(r) => (
          <>
            <button type="button" onClick={() => void preparar(r.id)}>Preparar envio</button>
            {link?.id === r.id && (
              <a href={link.url} target="_blank" rel="noreferrer">
                Abrir {String(r.dados.canal)}<span className="somente-leitor"> (abre em nova aba)</span>
              </a>
            )}
            {r.dados.status !== 'Enviada manualmente' && (
              <button type="button" onClick={() => void marcarEnviada(r)}>Marcar como enviada</button>
            )}
          </>
        )}
      />
    </>
  );
}
