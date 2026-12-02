import { createServer } from 'node:http';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrirProfessores, ErroCadastro } from './modulos/Professores.ts';
import { abrirBanco, objeto, permitir } from './banco.ts';
import type { Dados, Usuario } from './banco.ts';
import { fontesDoBanco, referencias } from './integracao.ts';
import type { Fontes } from './integracao.ts';
import { seguranca } from './modulos/Seguranca.ts';
import { validarDisciplina, validarConteudo, validarAprendizado, garantirDisciplinas } from './modulos/Disciplinas.ts';
import { validarMaterial, guardarAnexo, compartilharMaterial, listarCompartilhamentos, referenciasMateriais } from './modulos/Materiais.ts';
import { validarAvaliacao } from './modulos/Avaliacoes.ts';
import { validarPresenca } from './modulos/Presenca.ts';
import { gerarRelatorio, gerarPdf } from './modulos/Relatorios.ts';
import { lerConfiguracoes, salvarConfiguracoes, backups } from './modulos/Configuracoes.ts';
import { consultarHistorico } from './modulos/Historico.ts';
import { validarAluno, historicoAluno } from './modulos/Alunos.ts';
import { validarAula, reagendar, repetirAula, excluirAula } from './modulos/Agendamento.ts';
import { validarPlanejamento, validarModelo } from './modulos/Planejamento.ts';
import { validarAcompanhamento, validarNecessidade } from './modulos/Acompanhamento.ts';
import {
  validarPacote,
  validarPagamento,
  saldoPacote,
  situacaoPagamento,
} from './modulos/Pagamentos.ts';
import { validarComunicacao, prepararEnvio } from './modulos/Comunicacao.ts';
import { resumoDashboard } from './modulos/Dashboard.ts';
import { meusDados, solicitarPrivacidade, responderPrivacidade } from './modulos/AreaProfessor.ts';
import { listarNotificacoes, marcarNotificacoes } from './modulos/Notificacoes.ts';
import { podeAcessar } from './permissoes.ts';

export function criarServidor(caminhoBanco: string, fontesExternas?: Fontes, pastaBackup?: string) {
  const banco = abrirBanco(caminhoBanco);
  const fontes = fontesExternas ?? fontesDoBanco(banco);
  const professores = abrirProfessores(banco.db);
  const acesso = seguranca(banco);
  const pasta = pastaBackup ?? fileURLToPath(new URL('../dados/backups/', import.meta.url));
  const copias = backups(banco, pasta);
  const sistema: Usuario = {
    id: 'sistema',
    nome: 'Sistema',
    email: '',
    perfil: 'Administrador',
    professorId: '',
    permissoes: [],
    ativo: true,
  };
  // Bancos existentes: as disciplinas dos professores passam a constar no catálogo.
  garantirDisciplinas(banco, professores.listar().flatMap((p) => p.disciplinas), sistema);
  const temporizador =
    caminhoBanco === ':memory:'
      ? undefined
      : setInterval(() => {
          if (acesso.instalado())
            void copias
              .automatico(sistema)
              .catch(() => console.error('Falha no backup automático. Consulte Configurações.'));
        }, 60000);
  temporizador?.unref();
  function transacao<T>(acao: () => T): T {
    banco.db.exec('BEGIN IMMEDIATE');
    try {
      const resultado = acao();
      banco.db.exec('COMMIT');
      return resultado;
    } catch (erro) {
      banco.db.exec('ROLLBACK');
      throw erro;
    }
  }
  const servidor = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const responder = (status: number, dados: unknown) => {
      res.writeHead(status);
      res.end(JSON.stringify(dados));
    };
    const arquivo = (conteudo: Uint8Array, nome: string, mime: string) => {
      res.setHeader('Content-Type', mime);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      );
      res.end(conteudo);
    };
    const host = req.headers.host ?? '';
    const origem = req.headers.origin;
    if (
      !/^(localhost|127\.0\.0\.1):\d+$/.test(host) ||
      (origem && !/^http:\/\/(localhost|127\.0\.0\.1):(5173|4173|3001)$/.test(origem))
    ) {
      responder(403, { erro: 'Origem não permitida.' });
      return;
    }
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const caminho = url.pathname;
      const metodo = req.method ?? 'GET';
      const cookie =
        (req.headers.cookie ?? '')
          .split(';')
          .map((v) => v.trim())
          .find((v) => v.startsWith('sessao='))
          ?.slice(7) ?? '';
      let corpo: Dados = {};
      if (!['GET', 'HEAD'].includes(metodo)) {
        if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
          throw new ErroCadastro('Envie os dados em JSON.', 415);
        const limite = caminho.endsWith('/anexo') || /^\/api\/registros\/materiais(?:\/[a-f0-9-]+)?$/.test(caminho)
          ? 7200000 : 100000;
        const partes: Buffer[] = [];
        let tamanho = 0;
        for await (const parte of req) {
          tamanho += parte.length;
          if (tamanho > limite) {
            responder(413, { erro: 'Dados acima do limite permitido.' });
            return;
          }
          partes.push(parte);
        }
        corpo = objeto(JSON.parse(Buffer.concat(partes).toString('utf8')));
      }
      if (caminho === '/api/auth/estado' && metodo === 'GET') {
        responder(200, { instalado: acesso.instalado() });
        return;
      }
      if (caminho === '/api/auth/inicial' && metodo === 'POST') {
        responder(201, await acesso.configurar(corpo));
        return;
      }
      if (caminho === '/api/auth/entrar' && metodo === 'POST') {
        const resultado = await acesso.entrar(corpo, req.socket.remoteAddress ?? 'local');
        res.setHeader(
          'Set-Cookie',
          `sessao=${resultado.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`,
        );
        responder(200, {
          ...resultado.usuario,
          sessaoMinutos: lerConfiguracoes(banco).sessaoMinutos,
        });
        return;
      }
      if (caminho === '/api/auth/recuperar' && metodo === 'POST') {
        responder(200, await acesso.recuperar(corpo, req.socket.remoteAddress ?? 'local'));
        return;
      }
      const publico = /^\/api\/compartilhados\/([a-f0-9-]+)$/.exec(caminho);
      if (publico && metodo === 'GET') {
        const leitor = acesso.sessao(cookie, lerConfiguracoes(banco).sessaoMinutos);
        const link = banco.db.prepare('SELECT * FROM compartilhamentos WHERE id=?').get(publico[1]);
        if (!link || Date.now() - Date.parse(String(link.data)) > Number(link.dias ?? 7) * 86400000)
          throw new ErroCadastro('Link expirado ou inválido.', 404);
        if (['Aluno', 'Responsável'].includes(leitor.perfil)) {
          if (leitor.alunoId !== link.alunoId || leitor.perfil !== link.destinatario)
            throw new ErroCadastro('Material não compartilhado com esta conta.', 403);
        } else {
          permitir(leitor, 'materiais');
          banco.buscar('materiais', String(link.materialId), leitor);
        }
        banco.evento(
          leitor,
          'materiais',
          'Material compartilhado acessado',
          String(link.materialId),
        );
        const linha = banco.db
          .prepare('SELECT dados FROM registros WHERE id=? AND tipo=?')
          .get(String(link.materialId), 'materiais');
        if (!linha || JSON.parse(String(linha.dados)).status !== 'Ativo')
          throw new ErroCadastro('Material indisponível.', 404);
        const anexo = banco.db
          .prepare('SELECT * FROM anexos WHERE registroId=?')
          .get(String(link.materialId));
        if (anexo) arquivo(anexo.conteudo as Uint8Array, String(anexo.nome), String(anexo.mime));
        else {
          const material = JSON.parse(String(linha.dados));
          res.writeHead(302, { Location: material.link });
          res.end();
        }
        return;
      }
      const usuario = acesso.sessao(cookie, lerConfiguracoes(banco).sessaoMinutos);
      if (caminho === '/api/notificacoes' && metodo === 'GET') {
        responder(200, transacao(() => listarNotificacoes(banco, usuario)));
        return;
      }
      if (caminho === '/api/notificacoes/lidas' && metodo === 'PUT') {
        responder(200, transacao(() => marcarNotificacoes(banco, usuario)));
        return;
      }
      const notificacao = /^\/api\/notificacoes\/([a-f0-9]{64})\/lida$/.exec(caminho);
      if (notificacao && metodo === 'PUT') {
        responder(200, transacao(() => marcarNotificacoes(banco, usuario, notificacao[1])));
        return;
      }
      if (caminho === '/api/auth/eu' && metodo === 'GET') {
        responder(200, { ...usuario, sessaoMinutos: lerConfiguracoes(banco).sessaoMinutos });
        return;
      }
      if (caminho === '/api/auth/sair' && metodo === 'POST') {
        acesso.sair(cookie, usuario);
        res.setHeader('Set-Cookie', 'sessao=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
        responder(200, {});
        return;
      }
      const solicitacao = /^\/api\/privacidade\/([a-f0-9-]+)$/.exec(caminho);
      if (solicitacao && metodo === 'PUT') {
        responder(200, responderPrivacidade(banco, usuario, solicitacao[1], corpo));
        return;
      }
      if (caminho === '/api/auth/senha' && metodo === 'PUT') {
        responder(200, await acesso.trocarSenha(corpo, usuario, cookie, req.socket.remoteAddress ?? 'local'));
        return;
      }
      if (caminho === '/api/auth/perfil' && metodo === 'PUT') {
        responder(200, transacao(() => acesso.perfil(corpo, usuario)));
        return;
      }
      if (caminho === '/api/meus-dados' && metodo === 'GET') {
        responder(200, meusDados(banco, usuario));
        return;
      }
      if (caminho === '/api/privacidade' && metodo === 'POST') {
        responder(201, solicitarPrivacidade(banco, usuario, corpo));
        return;
      }
      if (['Aluno', 'Responsável'].includes(usuario.perfil))
        throw new ErroCadastro(
          'Esta conta acessa apenas sua área e materiais compartilhados.',
          403,
        );
      if (caminho === '/api/referencias' && metodo === 'GET') {
        const ref = referencias(fontes, usuario);
        const consulta = (...modulos: string[]) => modulos.some(modulo => podeAcessar(usuario, modulo));
        responder(200, {
          alunos: consulta('alunos', 'agendamento', 'planejamento', 'acompanhamento', 'pagamentos',
            'comunicacao', 'materiais', 'avaliacoes', 'presenca', 'relatorios', 'seguranca')
            ? ref.alunos.map(a => ({ id: a.id, nome: a.nome, professorId: a.professorId, status: a.status,
              modalidade: a.modalidade, disciplina: a.disciplina, temResponsavel: !!a.responsavel }))
            : [],
          aulas: consulta('agendamento', 'planejamento', 'acompanhamento', 'materiais', 'presenca', 'pagamentos', 'comunicacao')
            ? ref.aulas.map(a => ({ id: a.id, alunoId: a.alunoId, data: a.data, status: a.status })) : [],
          professores: consulta('alunos', 'agendamento', 'professores', 'seguranca') ? professores
            .listar()
            .filter((p) => usuario.perfil === 'Administrador' || p.id === usuario.professorId)
            .map((p) => ({ id: p.id, nome: p.nome, ativo: p.ativo,
              ...(consulta('agendamento') ? { horarios: p.horarios } : {}) })) : [],
          materiais: consulta('planejamento', 'materiais')
              ? banco.listar('materiais', usuario).map((m) => ({ id: m.id, nome: m.dados.nome }))
              : [],
          planejamentos: consulta('planejamento')
            ? banco.listar('planejamentos', usuario).map((p) => ({
                id: p.id,
                nome: p.dados.nome,
                aulaId: p.dados.aulaId,
              }))
            : [],
          pacotes: consulta('agendamento', 'pagamentos')
            ? banco.listar('pacotes', usuario).map((p) => ({ id: p.id, nome: p.dados.nome,
              alunoId: p.dados.alunoId })) : [],
          pagamentos: consulta('pagamentos') ? ref.pagamentos : [],
        });
        return;
      }
      if (caminho === '/api/dashboard' && metodo === 'GET') {
        permitir(usuario, 'dashboard');
        responder(200, resumoDashboard(banco, usuario, fontes));
        return;
      }

      const ficha = /^\/api\/alunos\/([a-f0-9-]+)\/historico$/.exec(caminho);
      if (ficha && metodo === 'GET') {
        permitir(usuario, 'alunos');
        responder(200, historicoAluno(banco, usuario, ficha[1]));
        return;
      }
      const repeticao = /^\/api\/aulas\/([a-f0-9-]+)\/repetir$/.exec(caminho);
      if (repeticao && metodo === 'POST') {
        permitir(usuario, 'agendamento');
        responder(
          201,
          transacao(() => {
            const novas = repetirAula(banco, usuario, repeticao[1], corpo);
            const pacoteId = novas[0]?.dados.pacoteId;
            if (pacoteId) {
              const saldo = saldoPacote(banco, usuario, String(pacoteId));
              if (saldo.restantes < saldo.agendadas)
                throw new ErroCadastro('O pacote não tem saldo para todas as repetições.', 409);
            }
            return novas;
          }),
        );
        return;
      }
      const reagendamento = /^\/api\/aulas\/([a-f0-9-]+)\/reagendar$/.exec(caminho);
      if (reagendamento && metodo === 'POST') {
        permitir(usuario, 'agendamento');
        responder(
          201,
          transacao(() => reagendar(banco, usuario, reagendamento[1], corpo)),
        );
        return;
      }
      const envio = /^\/api\/comunicacoes\/([a-f0-9-]+)\/abrir$/.exec(caminho);
      if (envio && metodo === 'GET') {
        permitir(usuario, 'comunicacao');
        responder(200, prepararEnvio(banco, usuario, envio[1]));
        return;
      }
      if (caminho === '/api/saldos' && metodo === 'GET') {
        permitir(usuario, 'pagamentos');
        permitir(usuario, 'financeiro');
        responder(
          200,
          banco.listar('pacotes', usuario).map((p) => saldoPacote(banco, usuario, p.id)),
        );
        return;
      }
      if (caminho === '/api/usuarios' && metodo === 'GET') {
        permitir(usuario, 'seguranca', true);
        responder(200, acesso.listar());
        return;
      }
      if (caminho === '/api/usuarios' && metodo === 'POST') {
        responder(201, await acesso.criar(corpo, usuario));
        return;
      }
      const usuarioId = /^\/api\/usuarios\/([a-f0-9-]+)$/.exec(caminho)?.[1];
      if (usuarioId && metodo === 'PUT') {
        responder(200, transacao(() => acesso.editar(usuarioId, corpo, usuario)));
        return;
      }
      const prof = /^\/api\/professores(?:\/([a-f0-9-]+)(\/status)?)?$/.exec(caminho);
      if (prof) {
        permitir(usuario, 'professores');
        const [, id, status] = prof;
        if (id && usuario.perfil !== 'Administrador' && usuario.professorId !== id)
          throw new ErroCadastro('Sem acesso a esse professor.', 403);
        if (metodo === 'GET' && !status) {
          responder(
            200,
            id
              ? professores.buscar(id)
              : professores
                  .listar()
                  .filter(
                    (p) => usuario.perfil === 'Administrador' || p.id === usuario.professorId,
                  ),
          );
          return;
        }
        if (!id && metodo === 'POST') {
          permitir(usuario, 'professores', true);
          responder(
            201,
            transacao(() => {
              const r = professores.criar(corpo);
              garantirDisciplinas(banco, r.disciplinas, sistema);
              banco.evento(usuario, 'professores', 'Cadastro', r.id, { nome: r.nome });
              return r;
            }),
          );
          return;
        }
        if (id && metodo === 'PUT' && !status) {
          const antes = professores.buscar(id);
          if (
            usuario.perfil !== 'Administrador' &&
            (corpo.perfil !== antes.perfil || corpo.ativo !== antes.ativo)
          )
            throw new ErroCadastro('Somente o administrador altera perfil e status.', 403);
          responder(
            200,
            transacao(() => {
              const r = professores.editar(id, corpo);
              garantirDisciplinas(banco, r.disciplinas, sistema);
              banco.evento(usuario, 'professores', 'Alteração', id, { antes, depois: r });
              return r;
            }),
          );
          return;
        }
        if (id && status && metodo === 'PATCH') {
          permitir(usuario, 'professores', true);
          responder(
            200,
            transacao(() => {
              const r = professores.alterarStatus(id, corpo);
              banco.evento(usuario, 'professores', 'Status alterado', id, { ativo: r.ativo });
              return r;
            }),
          );
          return;
        }
      }
      const rotas: Record<string, { modulo: string; validar: (d: Dados, id?: string) => Dados }> = {
        alunos: { modulo: 'alunos', validar: (d) => validarAluno(d, banco, usuario) },
        aulas: { modulo: 'agendamento', validar: (d, id) => validarAula(d, banco, usuario, id) },
        planejamentos: {
          modulo: 'planejamento',
          validar: (d, id) => validarPlanejamento(d, banco, usuario, id),
        },
        modelos: { modulo: 'planejamento', validar: validarModelo },
        acompanhamentos: {
          modulo: 'acompanhamento',
          validar: (d) => validarAcompanhamento(d, banco, usuario),
        },
        necessidades: {
          modulo: 'acompanhamento',
          validar: (d) => validarNecessidade(d, banco, usuario),
        },
        pacotes: { modulo: 'pagamentos', validar: (d, id) => validarPacote(d, banco, usuario, id) },
        pagamentos: { modulo: 'pagamentos', validar: (d, id) => validarPagamento(d, banco, usuario, id) },
        comunicacoes: {
          modulo: 'comunicacao',
          validar: (d) => validarComunicacao(d, banco, usuario),
        },
        disciplinas: { modulo: 'disciplinas', validar: (d, id) => validarDisciplina(d, banco, id) },
        conteudos: {
          modulo: 'disciplinas',
          validar: (d, id) => validarConteudo(d, banco, usuario, id),
        },
        aprendizados: {
          modulo: 'disciplinas',
          validar: (d, id) => validarAprendizado(d, banco, usuario, fontes, id),
        },
        materiais: {
          modulo: 'materiais',
          validar: (d, id) => validarMaterial(d, banco, usuario, fontes, id),
        },
        avaliacoes: {
          modulo: 'avaliacoes',
          validar: (d) => validarAvaliacao(d, banco, usuario, fontes),
        },
        presencas: {
          modulo: 'presenca',
          validar: (d, id) => validarPresenca(d, banco, usuario, fontes, id),
        },
      };
      const registro = /^\/api\/registros\/([a-z]+)(?:\/([a-f0-9-]+))?$/.exec(caminho);
      if (registro && Object.hasOwn(rotas, registro[1])) {
        const [, tipo, id] = registro;
        const rota = rotas[tipo];
        const consultaRelacionada =
          metodo === 'GET' &&
          ['disciplinas', 'conteudos'].includes(tipo) &&
          !podeAcessar(usuario, rota.modulo) &&
          [
              'materiais',
              'avaliacoes',
              'presenca',
              'relatorios',
              'planejamento',
              'acompanhamento',
          ].some(modulo => podeAcessar(usuario, modulo));
        if (!consultaRelacionada) permitir(usuario, rota.modulo);
        if (['pagamentos', 'pacotes'].includes(tipo)) permitir(usuario, 'financeiro');
        if (tipo === 'aulas' && id && metodo === 'DELETE') {
          responder(200, transacao(() => excluirAula(banco, usuario, id, corpo.versao)));
          return;
        }
        if (metodo === 'GET') {
          if (id) banco.buscar(tipo, id, usuario);
          const registros = banco.listar(tipo, usuario);
          const anexos = new Map(tipo === 'materiais' ? banco.db.prepare(
            'SELECT registroId,nome,length(conteudo) tamanho FROM anexos WHERE registroId IN (SELECT value FROM json_each(?))',
          ).all(JSON.stringify(registros.map(r => r.id))).map(a => [String(a.registroId), { nome: a.nome, tamanho: a.tamanho }]) : []);
          const resultados = registros.map((r) =>
            consultaRelacionada
              ? { ...r, dados: { nome: r.dados.nome,
                  ...(tipo === 'conteudos' ? { disciplinaId: r.dados.disciplinaId } : {}) } }
              : tipo === 'pagamentos'
              ? { ...r, dados: { ...r.dados, status: situacaoPagamento(r.dados) } }
              : tipo === 'materiais'
                ? {
                    ...r,
                    anexo: anexos.get(r.id) ?? null,
                  }
                : r,
          );
          responder(
            200,
            id ? resultados.find((r) => r.id === banco.buscar(tipo, id, usuario).id) : resultados,
          );
          return;
        }
        if ((!id && metodo === 'POST') || (id && metodo === 'PUT')) {
          responder(
            id ? 200 : 201,
            transacao(() => {
              const entrada = objeto(corpo.dados);
              const dados = rota.validar(entrada, id);
              if (
                tipo === 'alunos' &&
                id &&
                banco.buscar(tipo, id, usuario).dados.professorId !== dados.professorId &&
                banco.db
                  .prepare(
                    "SELECT id FROM registros WHERE json_extract(dados,'$.alunoId')=? LIMIT 1",
                  )
                  .get(id)
              )
                throw new ErroCadastro(
                  'O aluno já tem registros vinculados. Mantenha o professor para preservar o acesso ao histórico.',
                );
              if (dados.alunoId) {
                const aluno = referencias(fontes, usuario).alunos.find(
                  (a) => a.id === dados.alunoId,
                );
                if (aluno) dados.professorId = aluno.professorId;
              }
              const r = banco.salvar(tipo, dados, usuario, id, Number(corpo.versao));
              if (tipo === 'materiais' && corpo.anexo !== undefined)
                guardarAnexo(banco, usuario, r.id, objeto(corpo.anexo));
              if (tipo === 'aulas' || tipo === 'presencas') {
                const aulaId = tipo === 'aulas' ? r.id : String(dados.aulaId);
                const linha = banco.db
                  .prepare("SELECT id FROM registros WHERE tipo='aulas' AND id=?")
                  .get(aulaId);
                if (linha) {
                  const aula = banco.buscar('aulas', aulaId, usuario);
                  if (tipo === 'presencas')
                    banco.salvar(
                      'aulas',
                      validarAula(
                        {
                          ...aula.dados,
                          status: dados.status === 'Presente' ? 'Realizada' : dados.status,
                          justificativa: dados.justificativa,
                        },
                        banco,
                        usuario,
                        aulaId,
                      ),
                      usuario,
                      aulaId,
                      aula.versao,
                    );
                  else if (dados.status === 'Agendada') {
                    const presenca = banco.db
                      .prepare(
                        "SELECT id FROM registros WHERE tipo='presencas' AND json_extract(dados,'$.aulaId')=?",
                      )
                      .get(aulaId);
                    if (presenca) {
                      banco.db.prepare('DELETE FROM registros WHERE id=?').run(String(presenca.id));
                      banco.evento(
                        usuario,
                        'presencas',
                        'Frequência removida ao reabrir aula',
                        String(presenca.id),
                      );
                    }
                  } else {
                    const p = banco.db
                      .prepare(
                        "SELECT id,versao FROM registros WHERE tipo='presencas' AND json_extract(dados,'$.aulaId')=?",
                      )
                      .get(aulaId);
                    banco.salvar(
                      'presencas',
                      {
                        aulaId,
                        alunoId: dados.alunoId,
                        professorId: dados.professorId,
                        data: dados.data,
                        status: dados.status,
                        justificativa: dados.justificativa ?? '',
                        originalId: dados.originalId,
                      },
                      usuario,
                      p ? String(p.id) : undefined,
                      p ? Number(p.versao) : undefined,
                    );
                  }
                  if (aula.dados.pacoteId) {
                    const saldo = saldoPacote(banco, usuario, String(aula.dados.pacoteId));
                    if (saldo.restantes < saldo.agendadas)
                      throw new ErroCadastro('O pacote não tem aulas suficientes.', 409);
                  }
                }
              }
              if (tipo === 'pacotes') {
                const saldo = saldoPacote(banco, usuario, r.id);
                if (saldo.restantes < saldo.agendadas)
                  throw new ErroCadastro(
                    'Quantidade menor que as aulas já utilizadas ou agendadas.',
                    409,
                  );
              }
              return r;
            }),
          );
          return;
        }
      }
      if (caminho === '/api/materiais/referencias' && metodo === 'GET') {
        responder(200, referenciasMateriais(banco, usuario));
        return;
      }
      if (caminho === '/api/materiais/compartilhamentos' && metodo === 'GET') {
        permitir(usuario, 'materiais');
        responder(200, listarCompartilhamentos(banco, usuario));
        return;
      }
      const material =
        /^\/api\/materiais\/([a-f0-9-]+)\/(anexo|compartilhar|compartilhamentos)$/.exec(caminho);
      if (material) {
        permitir(usuario, 'materiais');
        const [, id, acao] = material;
        banco.buscar('materiais', id, usuario);
        if (acao === 'anexo' && metodo === 'POST') {
          responder(
            200,
            transacao(() => guardarAnexo(banco, usuario, id, corpo)),
          );
          return;
        }
        if (acao === 'anexo' && metodo === 'GET') {
          const anexo = banco.db.prepare('SELECT * FROM anexos WHERE registroId=?').get(id);
          if (!anexo) throw new ErroCadastro('Sem arquivo anexado.', 404);
          arquivo(anexo.conteudo as Uint8Array, String(anexo.nome), String(anexo.mime));
          return;
        }
        if (acao === 'compartilhar' && metodo === 'POST') {
          responder(
            201,
            transacao(() => compartilharMaterial(banco, usuario, id, corpo, fontes)),
          );
          return;
        }
        if (acao === 'compartilhamentos' && metodo === 'GET') {
          responder(
            200,
            listarCompartilhamentos(banco, usuario, id),
          );
          return;
        }
      }
      if (caminho === '/api/configuracoes') {
        permitir(usuario, 'configuracoes', true);
        if (metodo === 'GET') {
          responder(200, lerConfiguracoes(banco));
          return;
        }
        if (metodo === 'PUT') {
          responder(
            200,
            transacao(() => salvarConfiguracoes(banco, usuario, corpo)),
          );
          return;
        }
      }
      if (caminho === '/api/backups') {
        permitir(usuario, 'configuracoes', true);
        if (metodo === 'GET') {
          responder(200, { arquivos: copias.listar(), erro: copias.falha() });
          return;
        }
        if (metodo === 'POST') {
          responder(201, await copias.criar(usuario));
          return;
        }
      }
      const copia = /^\/api\/backups\/(backup-[\dT-]+\.sqlite)$/.exec(caminho);
      if (copia && metodo === 'GET') {
        permitir(usuario, 'configuracoes', true);
        if (!copias.listar().some((a) => a.nome === copia[1]))
          throw new ErroCadastro('Backup não encontrado.', 404);
        banco.evento(usuario, 'configuracoes', 'Backup baixado', copia[1]);
        arquivo(readFileSync(join(pasta, copia[1])), copia[1], 'application/octet-stream');
        return;
      }
      if (caminho === '/api/historico' && metodo === 'GET') {
        permitir(usuario, 'historico');
        responder(200, consultarHistorico(banco, usuario, url.searchParams));
        return;
      }
      if (['/api/relatorios', '/api/relatorios/pdf'].includes(caminho) && metodo === 'GET') {
        permitir(usuario, 'relatorios');
        const relatorio = gerarRelatorio(banco, usuario, fontes, url.searchParams);
        if (caminho.endsWith('/pdf')) {
          const ajustes = lerConfiguracoes(banco);
          const pdf = await gerarPdf(relatorio, {
            instituicao: ajustes.instituicao,
            contato: ajustes.contato,
          });
          banco.evento(usuario, 'relatorios', 'PDF exportado', '', {
            tipo: url.searchParams.get('tipo'),
            alunoId: url.searchParams.get('alunoId') ?? undefined,
          });
          const nome = `relatorio-${url.searchParams.get('tipo') ?? 'individual'}.pdf`;
          arquivo(pdf, nome, 'application/pdf');
        } else responder(200, relatorio);
        return;
      }
      throw new ErroCadastro('Rota não encontrada.', 404);
    } catch (erro) {
      if (erro instanceof ErroCadastro) responder(erro.status, { erro: erro.message });
      else if (erro instanceof SyntaxError) responder(400, { erro: 'JSON inválido.' });
      else {
        console.error('Erro interno:', erro instanceof Error ? erro.message : 'desconhecido');
        responder(500, { erro: 'Não foi possível concluir a operação.' });
      }
    }
  });
  servidor.on('close', () => {
    if (temporizador) clearInterval(temporizador);
    banco.fechar();
  });
  return servidor;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pasta = new URL('../dados/', import.meta.url);
  mkdirSync(pasta, { recursive: true });
  const servidor = criarServidor(fileURLToPath(new URL('educonnect.sqlite', pasta)));
  servidor.on('error', (erro) => {
    console.error('Não foi possível iniciar o backend:', erro.message);
    process.exitCode = 1;
  });
  servidor.listen(3001, '127.0.0.1', () => console.log('Backend: http://127.0.0.1:3001'));
  process.on('SIGINT', () => servidor.close());
  process.on('SIGTERM', () => servidor.close());
}
