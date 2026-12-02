import { texto, numero, data, escolha } from '../banco.ts';
import type { Banco, Dados, Usuario } from '../banco.ts';
import { alunoDoUsuario } from './Alunos.ts';
import { ErroCadastro } from './Professores.ts';
import {
  formasPagamento, hojeSaoPaulo, moeda, situacao, somar, tipoDaCobranca, tiposCobranca,
} from '../financeiro.ts';
import type { Movimento } from '../financeiro.ts';
export function validarPacote(d: Dados, banco: Banco, usuario: Usuario, id?: string) {
  const alunoId = texto(d, 'alunoId');
  const alunoAnterior = id ? banco.buscar('pacotes', id, usuario).dados.alunoId : undefined;
  // Aluno ativo é exigido ao criar ou trocar o aluno; editar o pacote de quem ficou inativo continua possível.
  const aluno = alunoDoUsuario(banco, usuario, alunoId, alunoAnterior !== alunoId);
  if (
    id &&
    alunoAnterior !== alunoId &&
    banco.db
      .prepare("SELECT id FROM registros WHERE json_extract(dados,'$.pacoteId')=? LIMIT 1")
      .get(id)
  )
    throw new ErroCadastro(
      'O pacote tem aulas ou pagamentos vinculados e não pode mudar de aluno.',
      409,
    );
  const quantidade = numero(d, 'quantidade', 1, 1000);
  if (!Number.isInteger(quantidade)) throw new ErroCadastro('Quantidade inválida.');
  return {
    nome: texto(d, 'nome'),
    alunoId,
    professorId: aluno.dados.professorId,
    quantidade,
    valor: valorMonetario(d),
    politicaFalta: escolha(d, 'politicaFalta', ['Não cobrar', 'Cobrar']),
    politicaCancelamento: escolha(d, 'politicaCancelamento', ['Não cobrar', 'Cobrar']),
  };
}
export function validarPagamento(d: Dados, banco: Banco, usuario: Usuario, id?: string) {
  const alunoId = texto(d, 'alunoId');
  const aluno = alunoDoUsuario(banco, usuario, alunoId);
  const tipo = escolha(d, 'tipo', [...tiposCobranca]);
  const pacoteId = texto(d, 'pacoteId', false);
  // Campo novo: clientes antigos podem não enviá-lo.
  const aulaId = d.aulaId === undefined ? '' : texto(d, 'aulaId', false);
  if (tipo === 'Pacote' && !pacoteId) throw new ErroCadastro('Selecione o pacote cobrado.');
  if (tipo !== 'Pacote' && pacoteId)
    throw new ErroCadastro('O pacote só se aplica a cobranças do tipo Pacote.');
  if (tipo !== 'Aula avulsa' && aulaId)
    throw new ErroCadastro('A aula só se aplica a cobranças do tipo Aula avulsa.');
  const pacote = pacoteId ? banco.buscar('pacotes', pacoteId, usuario) : null;
  if (pacote && pacote.dados.alunoId !== alunoId) throw new ErroCadastro('Pacote de outro aluno.');
  if (aulaId && banco.buscar('aulas', aulaId, usuario).dados.alunoId !== alunoId)
    throw new ErroCadastro('Aula de outro aluno.');
  const status = escolha(d, 'status', ['Pendente', 'Recebido', 'Vencido']);
  const recebidoEm = status === 'Recebido' ? data(d, 'recebidoEm') : '';
  if (recebidoEm > hojeSaoPaulo())
    throw new ErroCadastro('Recebimento não pode estar no futuro.');
  // A forma é obrigatória ao receber; numa cobrança pendente pode ficar em branco.
  const forma = status === 'Recebido' || texto(d, 'forma', false)
    ? escolha(d, 'forma', [...formasPagamento]) : '';
  const valor = valorMonetario(d);
  if (valor <= 0) throw new ErroCadastro('O valor deve ser maior que zero.');
  const vencimento = data(d, 'vencimento');
  const dados = {
    nome: texto(d, 'nome'),
    tipo,
    alunoId,
    professorId: aluno.dados.professorId,
    pacoteId,
    aulaId,
    valor,
    vencimento,
    recebidoEm,
    status: situacaoPagamento({ status, vencimento }),
    forma,
    comprovante: texto(d, 'comprovante', false),
  };
  conferirDuplicidade(banco, dados, id);
  if (pacote) {
    const pago = somar(outrosPagamentos(banco, alunoId, id)
      .filter((p) => p.pacoteId === pacoteId) as unknown as Movimento[]);
    if (Math.round((pago + valor) * 100) > Math.round(Number(pacote.dados.valor) * 100))
      throw new ErroCadastro(
        `As cobranças deste pacote passariam do valor contratado (${moeda(Number(pacote.dados.valor))}). Já cobrado: ${moeda(pago)}.`,
        409,
      );
  }
  return dados;
}

// Cobranças do aluno, de qualquer autor, exceto a que está sendo editada.
function outrosPagamentos(banco: Banco, alunoId: string, id?: string): Array<Record<string, unknown> & { id: string }> {
  return banco.db
    .prepare("SELECT id, dados FROM registros WHERE tipo='pagamentos' AND json_extract(dados,'$.alunoId')=? AND id<>?")
    .all(alunoId, id ?? '')
    .map((r) => ({ ...(JSON.parse(String(r.dados)) as Record<string, unknown>), id: String(r.id) }));
}

function conferirDuplicidade(banco: Banco, d: Dados, id?: string) {
  const outros = outrosPagamentos(banco, String(d.alunoId), id);
  const mes = String(d.vencimento).slice(0, 7);
  if (d.tipo === 'Mensalidade' && outros.some((p) => p.tipo === 'Mensalidade' && String(p.vencimento).startsWith(mes)))
    throw new ErroCadastro(
      `Já existe mensalidade de ${mes.split('-').reverse().join('/')} para este aluno.`, 409);
  if (d.aulaId && outros.some((p) => p.aulaId === d.aulaId))
    throw new ErroCadastro('Esta aula já tem cobrança registrada.', 409);
  if (outros.some((p) => tipoDaCobranca(p) === d.tipo && Number(p.valor) === d.valor &&
      p.vencimento === d.vencimento && (p.pacoteId ?? '') === d.pacoteId))
    throw new ErroCadastro('Já existe uma cobrança igual (mesmo tipo, valor e vencimento) para este aluno.', 409);
}

export function saldoPacote(banco: Banco, usuario: Usuario, id: string) {
  const p = banco.buscar('pacotes', id, usuario);
  const aulas = banco.listar('aulas', usuario).filter((a) => a.dados.pacoteId === id);
  const realizadas = aulas.filter((a) =>
    ['Presente', 'Realizada', 'Reposição realizada'].includes(String(a.dados.status)),
  ).length;
  const cobradas = aulas.filter(
    (a) =>
      (['Falta', 'Falta justificada'].includes(String(a.dados.status)) &&
        p.dados.politicaFalta === 'Cobrar') ||
      (a.dados.status === 'Cancelada pelo aluno' && p.dados.politicaCancelamento === 'Cobrar'),
  ).length;
  const restantes = Number(p.dados.quantidade) - realizadas - cobradas;
  return {
    ...p,
    realizadas,
    cobradas,
    restantes,
    agendadas: aulas.filter((a) => a.dados.status === 'Agendada').length,
  };
}

function valorMonetario(d: Dados) {
  const valor = numero(d, 'valor');
  if (Math.abs(valor * 100 - Math.round(valor * 100)) > 0.000001)
    throw new ErroCadastro('O valor deve ter até duas casas decimais.');
  return valor;
}
export function situacaoPagamento(d: Dados) {
  return situacao(d);
}
