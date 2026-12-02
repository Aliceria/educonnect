import { randomUUID } from 'node:crypto';
import { texto, numero, data, escolha } from '../banco.ts';
import type { Banco, Dados, Usuario } from '../banco.ts';
import { alunoDoUsuario } from './Alunos.ts';
import { ErroCadastro } from './Professores.ts';

type ItemChecklist = { id: string; texto: string; concluido: boolean };

function listaTexto(d: Dados, campo: string, limiteItens: number, limiteTexto: number): string[] {
  const valor = d[campo];
  if (valor === undefined || valor === null || valor === '') return [];

  let itens: unknown[];
  if (Array.isArray(valor)) {
    itens = valor;
  } else if (typeof valor === 'string') {
    try {
      const convertido: unknown = JSON.parse(valor);
      itens = Array.isArray(convertido) ? convertido : valor.split(',');
    } catch {
      itens = valor.split(',');
    }
  } else {
    throw new ErroCadastro(`Confira o campo ${campo}.`);
  }

  if (itens.length > limiteItens) {
    throw new ErroCadastro(`O campo ${campo} possui itens demais.`);
  }

  const resultado = itens.map((item) => {
    if (typeof item !== 'string') {
      throw new ErroCadastro(`Os itens de ${campo} devem ser textos.`);
    }
    const textoItem = item.trim();
    if (textoItem.length > limiteTexto) {
      throw new ErroCadastro(`Um item de ${campo} é muito grande.`);
    }
    return textoItem;
  });

  return [...new Set(resultado.filter(Boolean))];
}

function listaChecklist(d: Dados): ItemChecklist[] {
  const valor = d.checklist;
  if (valor === undefined || valor === null || valor === '') return [];

  let itens: unknown = valor;
  if (typeof valor === 'string') {
    try {
      itens = JSON.parse(valor);
    } catch {
      throw new ErroCadastro('Checklist inválido.');
    }
  }
  if (!Array.isArray(itens)) throw new ErroCadastro('Checklist inválido.');
  if (itens.length > 100) throw new ErroCadastro('O checklist possui itens demais.');

  const ids = new Set<string>();
  return itens.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new ErroCadastro(`Item ${index + 1} do checklist inválido.`);
    }
    const registro = item as Record<string, unknown>;
    const descricao = typeof registro.texto === 'string' ? registro.texto.trim() : '';
    if (!descricao || descricao.length > 300) {
      throw new ErroCadastro(`Confira a descrição do item ${index + 1} do checklist.`);
    }
    const id = typeof registro.id === 'string' && registro.id.trim()
      ? registro.id.trim()
      : randomUUID();
    if (id.length > 100 || ids.has(id)) {
      throw new ErroCadastro(`Identificador inválido no item ${index + 1} do checklist.`);
    }
    if (typeof registro.concluido !== 'boolean') {
      throw new ErroCadastro(`Confira a conclusão do item ${index + 1} do checklist.`);
    }
    ids.add(id);
    return { id, texto: descricao, concluido: registro.concluido };
  });
}

export const estadosAula = [
  'Agendada',
  'Realizada',
  'Falta',
  'Falta justificada',
  'Falta do professor',
  'Cancelada pelo aluno',
  'Cancelada pelo professor',
  'Reagendada',
  'Reposição realizada',
];
export function validarAula(d: Dados, banco: Banco, usuario: Usuario, id?: string) {
  const alunoId = texto(d, 'alunoId');
  const aluno = alunoDoUsuario(banco, usuario, alunoId, !id);
  const professorId = String(aluno.dados.professorId);
  const dia = data(d, 'data');
  const hora = texto(d, 'hora');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new ErroCadastro('Horário inválido.');
  const duracaoMinutos = numero(d, 'duracaoMinutos', 15, 480);
  const inicio = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
  if (!Number.isInteger(duracaoMinutos) || inicio + duracaoMinutos > 1440)
    throw new ErroCadastro('Confira a duração da aula.');
  const statusInformado = escolha(d, 'status', [...estadosAula, 'Reposição']);
  const status = statusInformado === 'Reposição' ? 'Agendada' : statusInformado;
  const justificativa = texto(
    { ...d, justificativa: d.justificativa ?? '' },
    'justificativa',
    status === 'Falta justificada',
  );
  const anteriores = banco.db
    .prepare("SELECT id,dados FROM registros WHERE tipo='aulas'")
    .all()
    .map((r) => ({ id: String(r.id), dados: JSON.parse(String(r.dados)) }));
  const anterior = id ? banco.buscar('aulas', id, usuario) : undefined;
  if (
    anterior &&
    (anterior.dados.alunoId !== alunoId ||
      anterior.dados.data !== dia ||
      anterior.dados.hora !== hora)
  )
    throw new ErroCadastro(
      'Para mudar a data ou o horário, use Reagendar. O aluno da aula não pode ser trocado.',
    );
  const ocupa =
    !status.startsWith('Cancelada') && status !== 'Reagendada' && status !== 'Falta do professor';
  if (
    ocupa &&
    anteriores.some((a) => {
      if (
        a.id === id ||
        a.dados.professorId !== professorId ||
        a.dados.data !== dia ||
        String(a.dados.status).startsWith('Cancelada') ||
        ['Reagendada', 'Falta do professor'].includes(a.dados.status)
      )
        return false;
      const i = Number(a.dados.hora.slice(0, 2)) * 60 + Number(a.dados.hora.slice(3));
      return inicio < i + Number(a.dados.duracaoMinutos) && i < inicio + duracaoMinutos;
    })
  )
    throw new ErroCadastro('O professor já tem uma aula nesse horário.', 409);
  if (status === 'Reagendada' && anterior?.dados.status !== 'Reagendada')
    throw new ErroCadastro(
      'Use a ação Reagendar para manter a aula original e criar o novo horário.',
    );
  if (anterior && texto(d, 'originalId', false) !== (anterior.dados.originalId ?? ''))
    throw new ErroCadastro('O vínculo com a aula original não pode ser alterado.');
  if (
    anterior &&
    anteriores.some((a) => a.dados.originalId === id) &&
    (ocupa || d.pacoteId !== anterior.dados.pacoteId)
  )
    throw new ErroCadastro(
      'Esta aula já tem uma reposição ou reagendamento. Ajuste a aula vinculada.',
    );
  const mudouHorario =
    !anterior ||
    anterior.dados.duracaoMinutos !== duracaoMinutos ||
    String(anterior.dados.status).startsWith('Cancelada') ||
    ['Reagendada', 'Falta do professor'].includes(String(anterior.dados.status));
  const hoje = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/Sao_Paulo',
  });
  if (
    !['Agendada', 'Reagendada', 'Cancelada pelo aluno', 'Cancelada pelo professor'].includes(
      status,
    ) &&
    dia > hoje
  )
    throw new ErroCadastro('A aula ainda não aconteceu.');
  const originalId = texto(d, 'originalId', false);
  if (originalId) {
    const original = banco.buscar('aulas', originalId, usuario);
    if (
      original.id === id ||
      original.dados.alunoId !== alunoId ||
      ![
        'Reagendada',
        'Cancelada pelo aluno',
        'Cancelada pelo professor',
        'Falta do professor',
      ].includes(String(original.dados.status))
    )
      throw new ErroCadastro('Aula original inválida para reposição.');
    if (
      anteriores.some(
        (a) =>
          a.id !== id &&
          a.dados.originalId === originalId &&
          !String(a.dados.status).startsWith('Cancelada') &&
          a.dados.status !== 'Reagendada',
      )
    )
      throw new ErroCadastro('Já existe reposição para essa aula.', 409);
  }
  if ((status === 'Reposição realizada' || statusInformado === 'Reposição') && !originalId)
    throw new ErroCadastro('Informe a aula original.');
  const pacoteId = texto(d, 'pacoteId', false);
  if (originalId && banco.buscar('aulas', originalId, usuario).dados.pacoteId !== pacoteId)
    throw new ErroCadastro('A reposição deve manter o pacote da aula original.');
  if (pacoteId && banco.buscar('pacotes', pacoteId, usuario).dados.alunoId !== alunoId)
    throw new ErroCadastro('Pacote de outro aluno.');
  const planejamentoId = texto(
    { ...d, planejamentoId: d.planejamentoId ?? '' },
    'planejamentoId',
    false,
    100,
  );
  if (planejamentoId) {
    const planejamento = banco.buscar('planejamentos', planejamentoId, usuario);
    if (!id || planejamento.dados.aulaId !== id) {
      throw new ErroCadastro('O planejamento precisa pertencer a esta aula.');
    }
  }
  let link = texto({ ...d, link: d.link ?? '' }, 'link', false);
  if (link) {
    // Links colados sem "https://" (ex.: meet.google.com/abc-defg-hij) são completados.
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(link)) link = `https://${link}`;
    try {
      const url = new URL(link);
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !url.hostname.includes('.'))
        throw new Error();
      link = url.href;
    } catch {
      throw new ErroCadastro(
        'Não reconhecemos o link da videochamada. Copie o endereço completo da sala, por exemplo meet.google.com/abc-defg-hij.',
      );
    }
  }
  return {
    modalidade: escolha({ ...d, modalidade: d.modalidade ?? (aluno.dados.modalidade === 'On-line' ? 'On-line' : 'Presencial') }, 'modalidade', ['Presencial', 'On-line']),
    disciplina: texto({ ...d, disciplina: d.disciplina || aluno.dados.disciplina || '' }, 'disciplina'),
    observacoes: texto({ ...d, observacoes: d.observacoes ?? '' }, 'observacoes', false),
    justificativa,
    nome: `${dia} ${hora} — ${aluno.dados.nome}`,
    alunoId,
    professorId,
    data: dia,
    hora,
    duracaoMinutos,
    status,
    pacoteId,
    originalId,
    link,
    conteudos: texto(d, 'conteudos', false),
    planejamentoId,
    etiquetas: listaTexto(d, 'etiquetas', 30, 80),
    membros: listaTexto(d, 'membros', 50, 150),
    checklist: listaChecklist(d),
  };
}

export function reagendar(banco: Banco, usuario: Usuario, id: string, d: Dados) {
  const original = banco.buscar('aulas', id, usuario);
  if (original.dados.status !== 'Agendada')
    throw new ErroCadastro('Só uma aula agendada pode ser reagendada.');
  banco.salvar('aulas', { ...original.dados, status: 'Reagendada' }, usuario, id, Number(d.versao));
  const nova = {
    ...original.dados,
    data: texto(d, 'data'),
    hora: texto(d, 'hora'),
    status: 'Agendada',
    originalId: id,
    planejamentoId: '',
  };
  return banco.salvar('aulas', validarAula(nova, banco, usuario), usuario);
}

export function repetirAula(banco: Banco, usuario: Usuario, id: string, d: Dados) {
  const original = banco.buscar('aulas', id, usuario);
  if (original.dados.status !== 'Agendada') throw new ErroCadastro('Selecione uma aula agendada.');
  const quantidade = numero(d, 'quantidade', 1, 52);
  if (!Number.isInteger(quantidade)) throw new ErroCadastro('Informe uma quantidade inteira.');
  const novas = [];
  for (let semana = 1; semana <= quantidade; semana++) {
    const dia = new Date(String(original.dados.data) + 'T12:00:00Z');
    dia.setUTCDate(dia.getUTCDate() + semana * 7);
    novas.push(
      banco.salvar(
        'aulas',
        validarAula(
          {
            ...original.dados,
            data: dia.toISOString().slice(0, 10),
            originalId: '',
            planejamentoId: '',
          },
          banco,
          usuario,
        ),
        usuario,
      ),
    );
  }
  return novas;
}

// A rota executa esta operação em uma transação, incluindo a auditoria.
export function excluirAula(banco: Banco, usuario: Usuario, id: string, versao: unknown) {
  const aula = banco.buscar('aulas', id, usuario);
  if (aula.versao !== versao)
    throw new ErroCadastro('A aula foi alterada. Atualize a lista antes de excluir.', 409);
  const vinculo = banco.db.prepare("SELECT id FROM registros WHERE id<>? AND tipo<>'presencas' AND (json_extract(dados,'$.aulaId')=? OR json_extract(dados,'$.originalId')=?) LIMIT 1").get(id, id, id);
  if (vinculo)
    throw new ErroCadastro('A aula possui registros vinculados. Remova ou ajuste os vínculos antes de excluir.', 409);
  const presencas = banco.db.prepare("SELECT id FROM registros WHERE tipo='presencas' AND json_extract(dados,'$.aulaId')=?").all(id);
  for (const p of presencas) {
    banco.db.prepare('DELETE FROM registros WHERE id=?').run(String(p.id));
    banco.evento(usuario, 'presencas', 'Exclusão junto com a aula', String(p.id), { aulaId: id });
  }
  banco.db.prepare('DELETE FROM registros WHERE id=?').run(id);
  banco.evento(usuario, 'aulas', 'Exclusão', id, { antes: aula.dados });
  return { excluido: true };
}
