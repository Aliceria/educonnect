import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirBanco } from './banco.ts';
import type { Usuario } from './banco.ts';
import { fontesDoBanco } from './integracao.ts';
import { validarAvaliacao } from './modulos/Avaliacoes.ts';
import { validarConteudo } from './modulos/Disciplinas.ts';
import { validarPacote } from './modulos/Pagamentos.ts';

const admin: Usuario = { id: 'admin', nome: 'Admin', email: '', perfil: 'Administrador',
  professorId: '', permissoes: [], ativo: true };
const docente: Usuario = { id: 'docente', nome: 'Professor', email: '', perfil: 'Professor',
  professorId: 'professor', permissoes: ['disciplinas', 'avaliacoes', 'pagamentos', 'financeiro'], ativo: true };

test('disciplinas e conteúdos do administrador ficam disponíveis aos professores, sem edição', () => {
  const banco = abrirBanco(':memory:');
  try {
    const disciplina = banco.salvar('disciplinas', { nome: 'Matemática', descricao: '', status: 'Ativa' }, admin);
    const conteudo = banco.salvar('conteudos', { nome: 'Frações', disciplinaId: disciplina.id,
      classificacao: 'Aritmética', dificuldade: 'Básico', relacionados: '' }, admin);
    const aluno = banco.salvar('alunos', { nome: 'Aluno', professorId: 'professor', status: 'Ativo' }, docente);

    assert.equal(banco.listar('disciplinas', docente).length, 1);
    assert.equal(banco.buscar('conteudos', conteudo.id, docente).id, conteudo.id);
    const avaliacao = validarAvaliacao({ nome: 'Prova', alunoId: aluno.id, disciplinaId: disciplina.id,
      data: '2026-03-10', nota: 7, notaMaxima: 10, mediaEscolar: 6, conteudos: conteudo.id,
      dificuldades: '', reforcar: '' }, banco, docente, fontesDoBanco(banco));
    assert.equal(avaliacao.conteudos, conteudo.id);

    assert.throws(() => banco.salvar('disciplinas', { ...disciplina.dados, nome: 'Outra' }, docente,
      disciplina.id, disciplina.versao), /Somente quem cadastrou/);
    const propria = banco.salvar('conteudos', validarConteudo({ nome: 'Decimais', disciplinaId: disciplina.id,
      classificacao: 'Aritmética', dificuldade: 'Básico', relacionados: conteudo.id }, banco, docente), docente);
    assert.equal(banco.salvar('conteudos', { ...propria.dados, nome: 'Números decimais' }, docente,
      propria.id, propria.versao).dados.nome, 'Números decimais');
    assert.equal(banco.salvar('disciplinas', { ...disciplina.dados, descricao: 'Revisada' }, admin,
      disciplina.id, disciplina.versao).versao, 2);
  } finally { banco.fechar(); }
});

test('pacote de aluno que ficou inativo continua editável, mas não pode ir para outro aluno inativo', () => {
  const banco = abrirBanco(':memory:');
  try {
    const aluno = banco.salvar('alunos', { nome: 'Aluno', professorId: 'professor', status: 'Ativo' }, docente);
    const inativo = banco.salvar('alunos', { nome: 'Inativo', professorId: 'professor', status: 'Inativo' }, docente);
    const dados = { nome: 'Pacote', alunoId: aluno.id, quantidade: 4, valor: 400,
      politicaFalta: 'Cobrar', politicaCancelamento: 'Não cobrar' };
    const pacote = banco.salvar('pacotes', validarPacote(dados, banco, docente), docente);
    banco.salvar('alunos', { ...aluno.dados, status: 'Inativo' }, docente, aluno.id, aluno.versao);

    assert.throws(() => validarPacote(dados, banco, docente), /inativo/);
    assert.equal(validarPacote({ ...dados, quantidade: 6 }, banco, docente, pacote.id).quantidade, 6);
    assert.throws(() => validarPacote({ ...dados, alunoId: inativo.id }, banco, docente, pacote.id), /inativo/);
  } finally { banco.fechar(); }
});
