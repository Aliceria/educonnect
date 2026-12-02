import { texto, escolha } from '../banco.ts';
import type { Banco, Dados, Registro, Usuario } from '../banco.ts';
import { alunoDoUsuario } from './Alunos.ts';
import { ErroCadastro } from './Professores.ts';
import { podeAcessar } from '../permissoes.ts';

const emailValido = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

function telefoneWhatsApp(valor: unknown) {
  let telefone = String(valor ?? '').replace(/\D/g, '');
  if (telefone.length === 10 || telefone.length === 11) telefone = '55' + telefone;
  return /^\d{12,15}$/.test(telefone) ? telefone : '';
}

// Confere se o destinatário tem o contato do canal escolhido e diz de quem é o cadastro incompleto.
function contato(aluno: Registro, destinatario: string, canal: string) {
  const responsavel = destinatario === 'Responsável';
  const quem = responsavel
    ? `O responsável por ${String(aluno.dados.nome)}`
    : String(aluno.dados.nome);
  if (canal === 'E-mail') {
    const email = String(aluno.dados[responsavel ? 'emailResponsavel' : 'email'] ?? '');
    if (!emailValido(email))
      throw new ErroCadastro(`${quem} não tem e-mail cadastrado. Complete o cadastro em Alunos ou use o WhatsApp.`);
    return email;
  }
  const telefone = telefoneWhatsApp(aluno.dados[responsavel ? 'contatoResponsavel' : 'telefone']);
  if (!telefone)
    throw new ErroCadastro(`${quem} não tem telefone com DDD cadastrado. Complete o cadastro em Alunos ou use o e-mail.`);
  return telefone;
}

export function validarComunicacao(d: Dados, banco: Banco, usuario: Usuario) {
  const alunoId = texto(d, 'alunoId');
  const aluno = alunoDoUsuario(banco, usuario, alunoId);
  const destinatario = escolha(d, 'destinatario', ['Aluno', 'Responsável']);
  if (destinatario === 'Responsável' && !aluno.dados.responsavel)
    throw new ErroCadastro(`${String(aluno.dados.nome)} não tem responsável cadastrado.`);
  const canal = escolha(d, 'canal', ['E-mail', 'WhatsApp']);
  contato(aluno, destinatario, canal);
  const assunto = texto(d, 'assunto');
  if (assunto === 'Pagamento pendente' && !podeAcessar(usuario, 'pagamentos'))
    throw new ErroCadastro('Mensagens sobre pagamento exigem acesso ao Financeiro.', 403);
  return {
    alunoId,
    professorId: aluno.dados.professorId,
    destinatario,
    canal,
    assunto,
    mensagem: texto(d, 'mensagem'),
    status: escolha(d, 'status', ['Rascunho', 'Enviada manualmente']),
  };
}

export function prepararEnvio(banco: Banco, usuario: Usuario, id: string) {
  const r = banco.buscar('comunicacoes', id, usuario);
  const a = alunoDoUsuario(banco, usuario, String(r.dados.alunoId));
  const destino = contato(a, String(r.dados.destinatario), String(r.dados.canal));
  if (r.dados.canal === 'E-mail')
    return {
      url: `mailto:${encodeURIComponent(destino)}?subject=${encodeURIComponent(String(r.dados.assunto))}&body=${encodeURIComponent(String(r.dados.mensagem))}`,
    };
  return { url: `https://wa.me/${destino}?text=${encodeURIComponent(String(r.dados.mensagem))}` };
}
