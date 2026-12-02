import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirBanco } from './banco.ts';
import type { Banco, Usuario } from './banco.ts';
import { validarPagamento, situacaoPagamento } from './modulos/Pagamentos.ts';
import {
  filtrar, numeroRecibo, situacao, situacaoPorAluno, tipoDaCobranca, totais, valorPorExtenso,
} from './financeiro.ts';
import type { Movimento } from './financeiro.ts';

const hoje = '2026-12-01';
const admin: Usuario = { id: 'admin', nome: 'Admin', email: '', perfil: 'Administrador',
  professorId: '', permissoes: [], ativo: true };

const mov = (m: Partial<Movimento>): Movimento => ({
  id: m.id ?? crypto.randomUUID(), alunoId: 'a1', valor: 100, vencimento: hoje, status: 'Pendente', ...m,
});

test('situação: recebido, pendente até o vencimento e em atraso depois dele', () => {
  assert.equal(situacao({ status: 'Recebido', vencimento: '2020-01-01' }, hoje), 'Recebido');
  assert.equal(situacao({ status: 'Pendente', vencimento: hoje }, hoje), 'Pendente');
  assert.equal(situacao({ status: 'Pendente', vencimento: '2026-11-30' }, hoje), 'Vencido');
  assert.equal(situacao({ status: 'Vencido', vencimento: '2026-12-10' }, hoje), 'Pendente');
});

test('totais em centavos, sem erro de arredondamento, e cobranças próximas do vencimento', () => {
  const lista = [
    mov({ valor: 0.1, status: 'Recebido', recebidoEm: hoje }),
    mov({ valor: 0.2, status: 'Recebido', recebidoEm: hoje }),
    mov({ valor: 50, vencimento: '2026-12-05' }),
    mov({ valor: 70, vencimento: '2026-12-20' }),
    mov({ valor: 30.5, vencimento: '2026-11-01' }),
  ];
  const t = totais(lista, hoje);
  assert.equal(t.recebido, 0.3);
  assert.equal(t.pendente, 120);
  assert.equal(t.atrasado, 30.5);
  assert.equal(t.quantidade, 5);
  assert.deepEqual(t.proximos.map((m) => m.valor), [50]);
});

test('filtros por aluno, período, situação e tipo', () => {
  const lista = [
    mov({ alunoId: 'a1', tipo: 'Mensalidade', vencimento: '2026-11-10', status: 'Recebido', recebidoEm: '2026-12-01' }),
    mov({ alunoId: 'a2', tipo: 'Pacote', pacoteId: 'p', vencimento: '2026-11-15' }),
    mov({ alunoId: 'a1', tipo: 'Aula avulsa', vencimento: '2026-12-15' }),
  ];
  assert.equal(filtrar(lista, { alunoId: 'a1' }, hoje).length, 2);
  // Recebidos entram no período pela data de recebimento.
  assert.equal(filtrar(lista, { de: '2026-12-01', ate: '2026-12-31' }, hoje).length, 2);
  assert.equal(filtrar(lista, { status: 'Vencido' }, hoje)[0].alunoId, 'a2');
  assert.equal(filtrar(lista, { tipo: 'Aula avulsa', alunoId: 'a1' }, hoje).length, 1);
  assert.equal(tipoDaCobranca({ pacoteId: 'x' }), 'Pacote');
  assert.equal(tipoDaCobranca({}), 'Não informado');
});

test('situação por aluno indica em dia, com pendência ou em atraso', () => {
  const porAluno = situacaoPorAluno([
    mov({ alunoId: 'a1', status: 'Recebido', recebidoEm: hoje }),
    mov({ alunoId: 'a2', vencimento: '2026-12-10' }),
    mov({ alunoId: 'a3', vencimento: '2026-11-10' }),
  ], hoje);
  assert.deepEqual(Object.fromEntries(porAluno.map((a) => [a.alunoId, a.condicao])),
    { a1: 'Em dia', a2: 'Com pendência', a3: 'Em atraso' });
});

test('recibo: número estável e valor por extenso', () => {
  assert.equal(numeroRecibo('ab12cd34-0000-1111-2222-333344445555', '2026-12-01'), '2026-AB12CD34');
  assert.equal(valorPorExtenso(150.5), 'cento e cinquenta reais e cinquenta centavos');
  assert.equal(valorPorExtenso(1), 'um real');
  assert.equal(valorPorExtenso(100), 'cem reais');
  assert.equal(valorPorExtenso(1250), 'mil duzentos e cinquenta reais');
  assert.equal(valorPorExtenso(2000.01), 'dois mil reais e um centavo');
  assert.equal(valorPorExtenso(0.99), 'noventa e nove centavos');
});

function preparar() {
  const banco = abrirBanco(':memory:');
  const aluno = banco.salvar('alunos', { nome: 'Ana', professorId: 'p1', status: 'Ativo' }, admin);
  const outro = banco.salvar('alunos', { nome: 'Bia', professorId: 'p1', status: 'Ativo' }, admin);
  const pacote = banco.salvar('pacotes', { nome: 'Pacote 4', alunoId: aluno.id, professorId: 'p1',
    quantidade: 4, valor: 400 }, admin);
  const aula = banco.salvar('aulas', { alunoId: aluno.id, professorId: 'p1', data: '2026-12-02',
    hora: '10:00', status: 'Agendada' }, admin);
  return { banco, aluno, outro, pacote, aula };
}
const base = (alunoId: string) => ({ nome: 'Cobrança', alunoId, valor: 100, vencimento: '2026-12-10',
  status: 'Pendente', recebidoEm: '', forma: '', comprovante: '', pacoteId: '', aulaId: '' });
function salvar(banco: Banco, dados: Record<string, unknown>, id?: string): { id: string; dados: Record<string, unknown> } {
  const validado = validarPagamento(dados, banco, admin, id);
  return id ? { id, dados: validado } : banco.salvar('pagamentos', validado, admin);
}

test('cobrança exige tipo e forma de pagamento da lista ao receber', () => {
  const { banco, aluno } = preparar();
  assert.throws(() => salvar(banco, base(aluno.id)), /tipo/);
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', status: 'Recebido',
    recebidoEm: '2026-11-30', forma: '' }), /forma/);
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', status: 'Recebido',
    recebidoEm: '2026-11-30', forma: 'Cheque' }), /forma/);
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', valor: 0 }), /maior que zero/);
  const ok = salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', status: 'Recebido',
    recebidoEm: '2026-11-30', forma: 'Cartão de débito' });
  assert.equal(ok.dados.forma, 'Cartão de débito');
  // Pendente pode ficar sem forma.
  assert.equal(salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', valor: 80 }).dados.forma, '');
});

test('pacote e aula pertencem ao tipo e ao aluno da cobrança', () => {
  const { banco, aluno, outro, pacote, aula } = preparar();
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Pacote' }), /pacote/);
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Mensalidade', pacoteId: pacote.id }), /tipo Pacote/);
  assert.throws(() => salvar(banco, { ...base(outro.id), tipo: 'Pacote', pacoteId: pacote.id }), /outro aluno/);
  assert.throws(() => salvar(banco, { ...base(outro.id), tipo: 'Aula avulsa', aulaId: aula.id }), /outro aluno/);
  assert.equal(salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', aulaId: aula.id }).dados.aulaId, aula.id);
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa', aulaId: aula.id, valor: 90 }),
    /já tem cobrança/);
});

test('evita duplicidade: cobrança igual, mensalidade do mesmo mês e pacote acima do valor', () => {
  const { banco, aluno, pacote } = preparar();
  const primeira = salvar(banco, { ...base(aluno.id), tipo: 'Mensalidade' });
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Mensalidade', vencimento: '2026-12-20' }),
    /mensalidade de 12\/2026/);
  // Editar a própria mensalidade não conta como duplicada.
  assert.doesNotThrow(() => salvar(banco, { ...base(aluno.id), tipo: 'Mensalidade', valor: 120 }, primeira.id));
  salvar(banco, { ...base(aluno.id), tipo: 'Mensalidade', vencimento: '2027-01-10' });
  salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa' });
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Aula avulsa' }), /cobrança igual/);

  salvar(banco, { ...base(aluno.id), tipo: 'Pacote', pacoteId: pacote.id, valor: 200 });
  salvar(banco, { ...base(aluno.id), tipo: 'Pacote', pacoteId: pacote.id, valor: 150, vencimento: '2027-01-10' });
  assert.throws(() => salvar(banco, { ...base(aluno.id), tipo: 'Pacote', pacoteId: pacote.id, valor: 50.01,
    vencimento: '2027-02-10' }), /passariam do valor contratado/);
  assert.doesNotThrow(() => salvar(banco, { ...base(aluno.id), tipo: 'Pacote', pacoteId: pacote.id, valor: 50,
    vencimento: '2027-02-10' }));
});

test('status gravado é recalculado pelo vencimento', () => {
  assert.equal(situacaoPagamento({ status: 'Pendente', vencimento: '2000-01-01' }), 'Vencido');
  assert.equal(situacaoPagamento({ status: 'Vencido', vencimento: '2999-01-01' }), 'Pendente');
});
