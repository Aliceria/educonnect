import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirBanco } from './banco.ts';
import type { Usuario } from './banco.ts';
import { seguranca } from './modulos/Seguranca.ts';
import { validarAluno } from './modulos/Alunos.ts';
import { validarAula } from './modulos/Agendamento.ts';
import { abrirProfessores } from './modulos/Professores.ts';
import { garantirDisciplinas, validarDisciplina } from './modulos/Disciplinas.ts';
import { validarComunicacao } from './modulos/Comunicacao.ts';
import { capitalizarNome } from './nome.ts';
import { dataBr, horasBr, idadeEm, plural, porcentagem, telefoneBr } from './formato.ts';

const admin: Usuario = { id: 'admin', nome: 'Admin', email: '', perfil: 'Administrador',
  professorId: '', permissoes: [], ativo: true };

function cenario() {
  const banco = abrirBanco(':memory:');
  const professor = abrirProfessores(banco.db).criar({
    nome: 'Professor Um', contato: '11987654321', email: 'prof@example.test', disciplinas: ['Matemática'],
    valorHora: 100, modalidade: 'Presencial', horarios: [{ dia: 1, inicio: '08:00', fim: '18:00' }],
    endereco: '', recebimento: '', perfil: 'Professor', ativo: true,
  });
  const aluno = {
    nome: 'Ana Souza', idade: 20, professorId: professor.id, telefone: '', email: '', responsavel: '',
    contatoResponsavel: '', emailResponsavel: '', parentesco: '', autorizacao: '', escola: '', serie: '',
    disciplina: 'Matemática', dificuldade: '', objetivo: 'Reforço', modalidade: 'On-line', endereco: '',
    disponibilidade: '', observacoes: '', status: 'Ativo',
  };
  return { banco, professor, aluno };
}

test('formatação em pt-BR: datas, telefones, porcentagens, plural, horas e idade', () => {
  assert.equal(dataBr('2026-12-03'), '03/12/2026');
  assert.equal(dataBr('2026-12-03T15:00'), '03/12/2026 às 15:00');
  assert.equal(dataBr(''), '');
  assert.equal(telefoneBr('11987654321'), '(11) 98765-4321');
  assert.equal(telefoneBr('551132654321'), '+55 (11) 3265-4321');
  assert.equal(porcentagem(0), '0%');
  assert.equal(porcentagem(33.333, 2), '33,33%');
  assert.equal(plural(1, 'falta'), '1 falta');
  assert.equal(plural(2, 'presença', 'presenças'), '2 presenças');
  assert.equal(horasBr(0), '0 h');
  assert.equal(horasBr(1.5), '1 h 30 min');
  assert.equal(idadeEm('2010-12-02', '2026-12-01'), 15);
  assert.equal(idadeEm('2010-12-01', '2026-12-01'), 16);
});

test('nomes são capitalizados sem mexer em partículas e grafias mistas', () => {
  assert.equal(capitalizarNome('lucas oliveira santos'), 'Lucas Oliveira Santos');
  assert.equal(capitalizarNome('MARIA DA SILVA E SOUZA'), 'Maria da Silva e Souza');
  assert.equal(capitalizarNome("ana d'ávila-lima"), "Ana D'Ávila-Lima");
  assert.equal(capitalizarNome('John McDonald'), 'John McDonald');
});

test('aluno: idade pela data de nascimento e responsável com todos os campos de uma vez', () => {
  const { banco, aluno } = cenario();
  try {
    const nascimento = `${new Date().getFullYear() - 30}-01-01`;
    const adulto = validarAluno({ ...aluno, idade: '', dataNascimento: nascimento }, banco, admin);
    assert.equal(adulto.idade, idadeEm(nascimento));
    assert.equal(adulto.dataNascimento, nascimento);
    assert.throws(() => validarAluno({ ...aluno, idade: 12 }, banco, admin),
      /menor de idade\. Informe: nome do responsável, telefone do responsável, parentesco\./);
    assert.throws(() => validarAluno({ ...aluno, dataNascimento: '2999-01-01' }, banco, admin), /data de nascimento/);
    assert.throws(() => validarAluno({ ...aluno, email: 'sem-arroba' }, banco, admin), /e-mail do aluno/);
    assert.equal(validarAluno({ ...aluno, email: 'Ana@Example.TEST' }, banco, admin).email, 'ana@example.test');
  } finally { banco.fechar(); }
});

test('agenda: link sem https é completado e link inválido tem mensagem para leigos', () => {
  const { banco, aluno } = cenario();
  try {
    const salvo = banco.salvar('alunos', validarAluno(aluno, banco, admin), admin);
    const aula = { alunoId: salvo.id, data: '2030-01-07', hora: '10:00', duracaoMinutos: 60, status: 'Agendada',
      modalidade: 'On-line', disciplina: '', observacoes: '', pacoteId: '', originalId: '', conteudos: '',
      justificativa: '' };
    assert.equal(validarAula({ ...aula, link: 'meet.google.com/abc-defg-hij' }, banco, admin).link,
      'https://meet.google.com/abc-defg-hij');
    assert.throws(() => validarAula({ ...aula, link: 'javascript:alert(1)' }, banco, admin), /endereço completo da sala/);
  } finally { banco.fechar(); }
});

test('disciplinas do professor entram no catálogo sem duplicar', () => {
  const { banco } = cenario();
  try {
    garantirDisciplinas(banco, ['Matemática', 'Física', 'matematica'], admin);
    garantirDisciplinas(banco, ['Física'], admin);
    assert.deepEqual(banco.listar('disciplinas', admin).map((d) => d.dados.nome).sort(), ['Física', 'Matemática']);
    assert.throws(() => validarDisciplina({ nome: 'FISICA', descricao: '', status: 'Ativa' }, banco),
      /A disciplina Física já está no catálogo/);
    assert.equal(validarDisciplina({ nome: 'química', descricao: '', status: 'Ativa' }, banco).nome, 'Química');
    assert.equal(validarDisciplina({ nome: 'ENEM', descricao: '', status: 'Ativa' }, banco).nome, 'ENEM');
  } finally { banco.fechar(); }
});

test('comunicação avisa ao salvar quem está sem o contato do canal', () => {
  const { banco, aluno } = cenario();
  try {
    const salvo = banco.salvar('alunos', validarAluno(aluno, banco, admin), admin);
    const msg = { alunoId: salvo.id, destinatario: 'Aluno', canal: 'WhatsApp', assunto: 'Lembrete de aula',
      mensagem: 'Olá', status: 'Rascunho' };
    assert.throws(() => validarComunicacao(msg, banco, admin), /Ana Souza não tem telefone/);
    assert.throws(() => validarComunicacao({ ...msg, destinatario: 'Responsável' }, banco, admin),
      /Ana Souza não tem responsável/);
  } finally { banco.fechar(); }
});

test('troca de senha exige a senha atual e mantém só a sessão em uso', async () => {
  const banco = abrirBanco(':memory:');
  try {
    const acesso = seguranca(banco);
    const { usuario } = await acesso.configurar({ nome: 'Admin', email: 'admin@example.test', senha: 'SenhaSegura123' });
    const atual = await acesso.entrar({ email: 'admin@example.test', senha: 'SenhaSegura123' }, 'a');
    const outra = await acesso.entrar({ email: 'admin@example.test', senha: 'SenhaSegura123' }, 'b');
    await assert.rejects(acesso.trocarSenha({ senhaAtual: 'errada', novaSenha: 'NovaSenha12345' }, usuario, atual.token, 'a'),
      /Senha atual incorreta/);
    await assert.rejects(acesso.trocarSenha({ senhaAtual: 'SenhaSegura123', novaSenha: 'curta' }, usuario, atual.token, 'a'),
      /10 caracteres/);
    await acesso.trocarSenha({ senhaAtual: 'SenhaSegura123', novaSenha: 'NovaSenha12345' }, usuario, atual.token, 'a');
    assert.equal(acesso.sessao(atual.token, 20).id, usuario.id);
    assert.throws(() => acesso.sessao(outra.token, 20), /Sessão encerrada/);
    await assert.rejects(acesso.entrar({ email: 'admin@example.test', senha: 'SenhaSegura123' }, 'c'), /incorretos/);
    assert.ok(await acesso.entrar({ email: 'admin@example.test', senha: 'NovaSenha12345' }, 'c'));
  } finally { banco.fechar(); }
});
