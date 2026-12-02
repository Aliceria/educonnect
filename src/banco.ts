import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { ErroCadastro } from './modulos/Professores.ts';
import { podeAcessar } from './permissoes.ts';
export { modulos } from './permissoes.ts';

export type Dados = Record<string, unknown>;
export type Usuario = {
  id: string;
  nome: string;
  email: string;
  perfil: 'Administrador' | 'Professor' | 'Aluno' | 'Responsável';
  alunoId?: string;
  telefone?: string;
  professorId: string;
  permissoes: string[];
  ativo: boolean;
};
export type Registro = { id: string; tipo: string; autorId: string; versao: number; dados: Dados };

// Catálogo compartilhado: disciplinas e conteúdos servem a todos os professores.
// Qualquer usuário com acesso ao módulo lê; só o autor ou o administrador altera.
export const tiposCatalogo = ['disciplinas', 'conteudos'];

export function abrirBanco(caminho: string) {
  const db = new DatabaseSync(caminho);
  db.exec(`PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS registros (id TEXT PRIMARY KEY, tipo TEXT NOT NULL, autorId TEXT NOT NULL, versao INTEGER NOT NULL, dados TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS historico (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL, usuarioId TEXT NOT NULL, usuario TEXT NOT NULL, modulo TEXT NOT NULL, acao TEXT NOT NULL, registroId TEXT NOT NULL, detalhes TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS anexos (registroId TEXT PRIMARY KEY, nome TEXT NOT NULL, mime TEXT NOT NULL, conteudo BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS compartilhamentos (id TEXT PRIMARY KEY, materialId TEXT NOT NULL, alunoId TEXT NOT NULL, destinatario TEXT NOT NULL, data TEXT NOT NULL, autorId TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS usuarios (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE, dados TEXT NOT NULL, senha TEXT NOT NULL, recuperacao TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessoes (token TEXT PRIMARY KEY, usuarioId TEXT NOT NULL, ultimaAtividade INTEGER NOT NULL, criada INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, dados TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notificacoes_leituras (usuarioId TEXT NOT NULL, id TEXT NOT NULL, criadaEm TEXT NOT NULL, lidaEm TEXT, PRIMARY KEY(usuarioId,id));
    CREATE INDEX IF NOT EXISTS registros_tipo_autor ON registros(tipo, autorId);
    CREATE INDEX IF NOT EXISTS presencas_aula ON registros(json_extract(dados,'$.aulaId')) WHERE tipo='presencas';
    CREATE INDEX IF NOT EXISTS historico_usuario ON historico(usuarioId, id);
    CREATE INDEX IF NOT EXISTS historico_modulo ON historico(modulo, id);
    CREATE INDEX IF NOT EXISTS historico_registro ON historico(registroId, modulo, acao);
    CREATE INDEX IF NOT EXISTS compartilhamentos_material ON compartilhamentos(materialId);
    CREATE INDEX IF NOT EXISTS compartilhamentos_destinatario ON compartilhamentos(alunoId,destinatario,data);
    CREATE INDEX IF NOT EXISTS historico_compartilhamento ON historico(json_extract(detalhes,'$.compartilhamentoId')) WHERE modulo='materiais' AND acao='Link de compartilhamento criado';
  `);
  // Validade escolhida para cada compartilhamento (bancos antigos ficam com 7 dias).
  const colunas = db.prepare('PRAGMA table_info(compartilhamentos)').all().map((c) => String(c.name));
  if (!colunas.includes('dias'))
    db.exec('ALTER TABLE compartilhamentos ADD COLUMN dias INTEGER NOT NULL DEFAULT 7');
  function mascararValor(valor: unknown): unknown {
    if (valor === null || valor === undefined) return valor;
    if (typeof valor === 'string') return valor;
    if (Array.isArray(valor)) return valor.map((item) => mascararValor(item));
    if (typeof valor === 'object') {
      const resultado: Record<string, unknown> = {};
      for (const [chave, item] of Object.entries(valor as Record<string, unknown>)) {
        if (
          ['senha', 'recuperacao', 'token', 'hash', 'conteudo', 'arquivo', 'anexo', 'telefone', 'email', 'contatoResponsavel', 'emailResponsavel'].includes(chave)
        ) {
          resultado[chave] = '[mascarado]';
          continue;
        }
        resultado[chave] = mascararValor(item);
      }
      return resultado;
    }
    return valor;
  }
  function evento(
    usuario: Usuario,
    modulo: string,
    acao: string,
    registroId: string,
    detalhes: Dados = {},
  ) {
    const detalhesSeguros = mascararValor(detalhes) as Dados;
    db.prepare(
      'INSERT INTO historico (data,usuarioId,usuario,modulo,acao,registroId,detalhes) VALUES (?,?,?,?,?,?,?)',
    ).run(
      new Date().toISOString(),
      usuario.id,
      usuario.nome,
      modulo,
      acao,
      registroId,
      JSON.stringify(detalhesSeguros),
    );
  }
  function listar(tipo: string, usuario: Usuario): Registro[] {
    const linhas =
      usuario.perfil === 'Administrador' || tiposCatalogo.includes(tipo)
        ? db.prepare('SELECT * FROM registros WHERE tipo = ? ORDER BY rowid DESC').all(tipo)
        : db
            .prepare("SELECT * FROM registros WHERE tipo = ? AND CASE WHEN json_extract(dados,'$.professorId') IS NOT NULL THEN json_extract(dados,'$.professorId')=? ELSE autorId=? END ORDER BY rowid DESC")
            .all(tipo, usuario.professorId, usuario.id);
    return linhas.map((linha) => ({
      id: String(linha.id),
      tipo,
      autorId: String(linha.autorId),
      versao: Number(linha.versao),
      dados: JSON.parse(String(linha.dados)),
    }));
  }
  function buscar(tipo: string, id: string, usuario: Usuario) {
    const linha = db
      .prepare("SELECT * FROM registros WHERE id=? AND tipo=? AND (?=1 OR CASE WHEN json_extract(dados,'$.professorId') IS NOT NULL THEN json_extract(dados,'$.professorId')=? ELSE autorId=? END)")
      .get(id, tipo, usuario.perfil === 'Administrador' || tiposCatalogo.includes(tipo) ? 1 : 0,
        usuario.professorId, usuario.id);
    if (!linha) throw new ErroCadastro('Registro não encontrado ou sem permissão.', 404);
    return {
      id: String(linha.id),
      tipo,
      autorId: String(linha.autorId),
      versao: Number(linha.versao),
      dados: JSON.parse(String(linha.dados)) as Dados,
    };
  }
  function salvar(tipo: string, dados: Dados, usuario: Usuario, id?: string, versao?: number) {
    const anterior = id ? buscar(tipo, id, usuario) : undefined;
    if (anterior && anterior.versao !== versao)
      throw new ErroCadastro('Registro alterado em outra janela. Atualize a lista.', 409);
    if (
      anterior &&
      tiposCatalogo.includes(tipo) &&
      usuario.perfil !== 'Administrador' &&
      anterior.autorId !== usuario.id
    )
      throw new ErroCadastro('Somente quem cadastrou ou o administrador altera este item.', 403);
    const registro = {
      id: id ?? randomUUID(),
      tipo,
      autorId: anterior?.autorId ?? usuario.id,
      versao: (anterior?.versao ?? 0) + 1,
      dados,
    };
    db.prepare(
      'INSERT INTO registros (id,tipo,autorId,versao,dados) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET versao=excluded.versao,dados=excluded.dados',
    ).run(registro.id, tipo, registro.autorId, registro.versao, JSON.stringify(dados));
    evento(usuario, tipo, anterior ? 'Alteração' : 'Cadastro', registro.id, {
      antes: anterior?.dados ?? null,
      depois: dados,
    });
    return registro;
  }
  return { db, evento, listar, buscar, salvar, fechar: () => db.close() };
}
export type Banco = ReturnType<typeof abrirBanco>;
export function permitir(usuario: Usuario, modulo: string, somenteAdmin = false) {
  if (!podeAcessar(usuario, modulo) || (somenteAdmin && usuario.perfil !== 'Administrador'))
    throw new ErroCadastro('Você não tem permissão para esta operação.', 403);
}
export function objeto(valor: unknown): Dados {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor))
    throw new ErroCadastro('Dados inválidos.');
  return valor as Dados;
}
export function texto(d: Dados, campo: string, obrigatorio = true, limite = 2000): string {
  if (typeof d[campo] !== 'string' || (obrigatorio && !d[campo].trim()) || d[campo].length > limite)
    throw new ErroCadastro(`Confira o campo ${campo}.`);
  return d[campo].trim();
}
export function numero(d: Dados, campo: string, minimo = 0, maximo = 1000000): number {
  const n = d[campo];
  if (typeof n !== 'number' || !Number.isFinite(n) || n < minimo || n > maximo)
    throw new ErroCadastro(`Confira o campo ${campo}.`);
  return n;
}
export function escolha(d: Dados, campo: string, opcoes: string[]): string {
  const valor = texto(d, campo);
  if (!opcoes.includes(valor)) throw new ErroCadastro(`Opção inválida em ${campo}.`);
  return valor;
}
export function data(d: Dados, campo: string): string {
  const valor = texto(d, campo);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(valor) ||
    Number.isNaN(Date.parse(valor)) ||
    new Date(valor).toISOString().slice(0, 10) !== valor
  )
    throw new ErroCadastro(`Data inválida em ${campo}.`);
  return valor;
}
