import type { Campo } from '../Cadastro';
import { hoje } from '../Cadastro';

const faltas = ['Falta', 'Falta justificada', 'Falta do professor', 'Cancelada pelo aluno', 'Cancelada pelo professor'];
const reposicoes = ['Reposição', 'Reposição realizada'];

export const camposAgenda: Campo[] = [
  { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos', filtrarOpcao: (r) => r.status !== 'Inativo' },
  { nome: 'data', rotulo: 'Data', tipo: 'data', inicial: hoje },
  { nome: 'hora', rotulo: 'Horário de início', tipo: 'hora' },
  {
    nome: 'duracaoMinutos',
    rotulo: 'Duração (minutos)',
    tipo: 'numero',
    minimo: 15,
    maximo: 480,
    passo: 1,
    inicial: 60,
  },
  {
    nome: 'status',
    rotulo: 'Situação',
    opcoes: [
      'Agendada',
      'Reposição',
      'Realizada',
      'Falta',
      'Falta justificada',
      'Falta do professor',
      'Cancelada pelo aluno',
      'Cancelada pelo professor',
      'Reagendada',
      'Reposição realizada',
    ],
    // Aula nova ainda não aconteceu: as demais situações aparecem ao editar.
    opcoesNovas: ['Agendada', 'Reposição'],
  },
  {
    nome: 'justificativa',
    rotulo: 'Justificativa',
    tipo: 'area',
    opcional: true,
    mostrarQuando: (f) => faltas.includes(String(f.status)),
    obrigatorioSe: (f) => f.status === 'Falta justificada',
  },
  {
    nome: 'pacoteId',
    rotulo: 'Pacote (opcional)',
    fonte: 'pacotes',
    depende: 'alunoId',
    opcional: true,
  },
  {
    nome: 'originalId',
    rotulo: 'Aula que está sendo reposta',
    fonte: 'aulas',
    depende: 'alunoId',
    opcional: true,
    mostrarQuando: (f) => reposicoes.includes(String(f.status)),
    obrigatorioSe: (f) => reposicoes.includes(String(f.status)),
    filtrarOpcao: (r) => faltas.includes(String(r.status)),
  },
  {
    nome: 'link',
    rotulo: 'Link da videochamada (opcional)',
    opcional: true,
    mostrarQuando: (f) => f.modalidade !== 'Presencial',
    ajuda: 'Pode colar como aparece no navegador, por exemplo meet.google.com/abc-defg-hij.',
  },
  {
    nome: 'conteudos',
    rotulo: 'Conteúdo da aula',
    tipo: 'area',
    opcional: true,
  },
  {
    nome: 'modalidade',
    rotulo: 'Modalidade',
    opcoes: ['Presencial', 'On-line'],
    ajuda: 'Vem da modalidade do aluno; altere se esta aula for diferente.',
  },
  {
    nome: 'disciplina',
    rotulo: 'Disciplina (padrão do aluno quando vazia)',
    opcional: true,
    sugestoesDe: 'disciplinas',
  },
  { nome: 'observacoes', rotulo: 'Observações', tipo: 'area', opcional: true },
];
