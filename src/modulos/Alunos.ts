import { texto, numero, escolha, data } from '../banco.ts';
import { idadeEm } from '../formato.ts';
import type { Banco, Dados, Usuario } from '../banco.ts';
import { ErroCadastro } from './Professores.ts';
import { normalizarTelefone } from '../telefone.ts';
import { normalizarNome } from '../nome.ts';
import { validarSerie } from '../serie.ts';
import { podeAcessar } from '../permissoes.ts';

function email(d: Dados, campo: string, rotulo: string) {
  const valor = texto(d, campo, false, 254).toLowerCase();
  if (valor && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)) throw new ErroCadastro(`Confira o ${rotulo}.`);
  return valor;
}

// Campos do cadastro da Maria, adaptados para o banco compartilhado.
export function validarAluno(d: Dados, banco: Banco, usuario: Usuario) {
  const professorId = usuario.perfil === 'Administrador' ? texto(d, 'professorId') : usuario.professorId;
  const professor = banco.db.prepare('SELECT cadastro FROM professores WHERE id=?').get(professorId);
  if (!professor || !JSON.parse(String(professor.cadastro)).ativo) throw new ErroCadastro('Selecione um professor ativo.');
  // Com data de nascimento, a idade é calculada e não envelhece no cadastro.
  const dataNascimento = String(d.dataNascimento ?? '').trim() ? data(d, 'dataNascimento') : '';
  const idade = dataNascimento ? idadeEm(dataNascimento) : numero(d, 'idade', 1, 120);
  if (dataNascimento && (idade < 1 || idade > 120 || dataNascimento > new Date().toISOString().slice(0, 10)))
    throw new ErroCadastro('Confira a data de nascimento.');
  if (!Number.isInteger(idade)) throw new ErroCadastro('Informe uma idade inteira.');
  const menor = idade < 18;
  if (menor) {
    const faltando = [
      ['responsavel', 'nome do responsável'],
      ['contatoResponsavel', 'telefone do responsável'],
      ['parentesco', 'parentesco'],
    ].filter(([campo]) => !String(d[campo] ?? '').trim()).map(([, rotulo]) => rotulo);
    if (faltando.length)
      throw new ErroCadastro(`O aluno é menor de idade. Informe: ${faltando.join(', ')}.`);
  }
  let responsavel = texto(d, 'responsavel', menor, 150);
  let telefone: string;
  let contatoResponsavel: string;
  let nome: string;
  let serie: string;
  try {
    if (responsavel) responsavel = normalizarNome(responsavel);
    serie = validarSerie(texto(d, 'serie', false));
    nome = normalizarNome(texto(d, 'nome', true, 150));
    telefone = normalizarTelefone(texto(d, 'telefone', false));
    contatoResponsavel = normalizarTelefone(texto(d, 'contatoResponsavel', menor));
  } catch (erro) {
    throw new ErroCadastro((erro as Error).message);
  }
  const modalidade = escolha(d, 'modalidade', ['Presencial', 'On-line', 'Híbrida']);
  const endereco = texto(d, 'endereco', false);
  if (modalidade !== 'On-line' && !endereco)
    throw new ErroCadastro(
      'Informe o endereço do aluno: o campo é obrigatório nas modalidades Presencial e Híbrida e opcional apenas em On-line.',
    );
  return {
    nome, dataNascimento, idade, telefone,
    email: email(d, 'email', 'e-mail do aluno'), professorId, responsavel, contatoResponsavel,
    emailResponsavel: email(d, 'emailResponsavel', 'e-mail do responsável'), parentesco: texto(d, 'parentesco', menor),
    autorizacao: texto(d, 'autorizacao', false), escola: texto(d, 'escola', false), serie,
    disciplina: texto(d, 'disciplina'), dificuldade: texto(d, 'dificuldade', false),
    objetivo: texto(d, 'objetivo'),
    modalidade, endereco, disponibilidade: texto(d, 'disponibilidade', false),
    observacoes: texto(d, 'observacoes', false), status: escolha(d, 'status', ['Ativo', 'Inativo']),
  };
}

export function alunoDoUsuario(banco: Banco, usuario: Usuario, id: string, ativo = false) {
  const aluno = banco.buscar('alunos', id, usuario);
  if (ativo && aluno.dados.status !== 'Ativo') throw new ErroCadastro('O aluno está inativo.');
  return aluno;
}

export function historicoAluno(banco: Banco, usuario: Usuario, id: string) {
  const aluno = alunoDoUsuario(banco, usuario, id);
  const categorias: Array<{ tipo: string; permissoes: string[] }> = [
    { tipo: 'aulas', permissoes: ['agendamento'] },
    { tipo: 'planejamentos', permissoes: ['planejamento'] },
    { tipo: 'acompanhamentos', permissoes: ['acompanhamento'] },
    { tipo: 'avaliacoes', permissoes: ['avaliacoes'] },
    { tipo: 'presencas', permissoes: ['presenca'] },
    { tipo: 'aprendizados', permissoes: ['disciplinas'] },
    { tipo: 'pagamentos', permissoes: ['pagamentos', 'financeiro'] },
  ];
  const registros = categorias
    .filter(({ permissoes }) => permissoes.every((modulo) => podeAcessar(usuario, modulo)))
    .flatMap(({ tipo }) =>
      banco.listar(tipo, usuario).filter((registro) => registro.dados.alunoId === id),
    )
    .sort((a, b) =>
      String(b.dados.data ?? b.dados.vencimento ?? b.dados.recebidoEm ?? '').localeCompare(
        String(a.dados.data ?? a.dados.vencimento ?? a.dados.recebidoEm ?? ''),
      ),
    );
  return { aluno, registros };
}
