import { useState } from 'react';
import Cadastro from './Cadastro';
import type { Campo } from './Cadastro';
import FichaAluno from './FichaAluno';
import { series } from '../src/serie';
import { idadeEm } from '../src/formato';
import type { Dados } from '../src/banco';

// Menor de idade pela data de nascimento ou, em cadastros antigos, pela idade digitada.
function menor(form: Dados) {
  const nascimento = String(form.dataNascimento ?? '');
  const idade = nascimento ? idadeEm(nascimento) : Number(form.idade);
  return Number.isFinite(idade) && String(nascimento || form.idade || '') !== '' && idade < 18;
}

const campos: Campo[] = [
  { nome: 'nome', rotulo: 'Nome completo', nomePessoa: true },
  {
    nome: 'dataNascimento',
    rotulo: 'Data de nascimento',
    tipo: 'data',
    opcional: true,
    obrigatorioSe: (form) => !String(form.idade ?? '').trim(),
    ajuda: 'A idade é calculada a partir da data de nascimento.',
  },
  {
    nome: 'idade',
    rotulo: 'Idade',
    ajuda: 'Use só se não souber a data de nascimento.',
    tipo: 'numero',
    minimo: 1,
    maximo: 120,
    inteiro: true,
    opcional: true,
    mostrarQuando: (form) => !form.dataNascimento,
    obrigatorioSe: (form) => !form.dataNascimento,
  },
  { nome: 'professorId', rotulo: 'Professor responsável', fonte: 'professores' },
  { nome: 'telefone', rotulo: 'Telefone', tipo: 'telefone', opcional: true },
  { nome: 'email', rotulo: 'E-mail', tipo: 'email', opcional: true },
  { nome: 'escola', rotulo: 'Escola', opcional: true },
  { nome: 'serie', rotulo: 'Série / ano', opcoes: series, inicial: '', opcional: true },
  {
    nome: 'disciplina',
    rotulo: 'Disciplinas / áreas de estudo',
    sugestoesDe: 'disciplinas',
    ajuda: 'Escolha uma sugestão do catálogo ou digite; separe várias por vírgula.',
  },
  {
    nome: 'responsavel',
    rotulo: 'Responsável legal',
    nomePessoa: true,
    opcional: true,
    obrigatorioSe: menor,
    ajuda: 'Obrigatório para menores de 18 anos.',
  },
  { nome: 'contatoResponsavel', rotulo: 'Telefone do responsável', tipo: 'telefone', opcional: true, obrigatorioSe: menor },
  { nome: 'emailResponsavel', rotulo: 'E-mail do responsável', tipo: 'email', opcional: true },
  {
    nome: 'parentesco',
    rotulo: 'Parentesco',
    opcional: true,
    obrigatorioSe: menor,
    ajuda: 'Ex.: mãe, pai, avó, tutor legal.',
  },
  {
    nome: 'autorizacao',
    rotulo: 'Registro da autorização, quando aplicável',
    tipo: 'area',
    opcional: true,
  },
  { nome: 'dificuldade', rotulo: 'Dificuldades nos conteúdos', tipo: 'area', opcional: true },
  {
    nome: 'objetivo',
    rotulo: 'Objetivo',
    opcoes: ['Reforço', 'Recuperação', 'Prova', 'ENEM', 'Vestibular', 'Acompanhamento escolar'],
  },
  { nome: 'modalidade', rotulo: 'Modalidade', opcoes: ['Presencial', 'On-line', 'Híbrida'] },
  {
    nome: 'endereco',
    rotulo: 'Endereço',
    opcional: true,
    obrigatorioQuando: { campo: 'modalidade', valores: ['Presencial', 'Híbrida'] },
    ajuda: 'Obrigatório para Presencial e Híbrida; opcional em On-line.',
  },
  { nome: 'disponibilidade', rotulo: 'Dias e horários disponíveis', tipo: 'area', opcional: true },
  { nome: 'observacoes', rotulo: 'Observações pedagógicas', tipo: 'area', opcional: true },
  { nome: 'status', rotulo: 'Situação', opcoes: ['Ativo', 'Inativo'] },
];

export default function Alunos() {
  const [fichaAlunoId, setFichaAlunoId] = useState('');

  return (
    <>
      <h2>Alunos</h2>
      <Cadastro
        titulo="Cadastro de alunos"
        tipo="alunos"
        campos={campos}
        novo="Novo aluno"
        vazio="Nenhum aluno cadastrado."
        salvo="Aluno salvo."
        ordenar={(a, b) => String(a.dados.nome).localeCompare(String(b.dados.nome), 'pt-BR')}
        aviso="Informações sobre saúde ou adaptações ficam em Necessidades educacionais, na tela Acompanhamento."
        acoes={(registro) => (
          <button type="button" onClick={() => setFichaAlunoId(registro.id)}>
            Ver ficha
          </button>
        )}
      />
      {fichaAlunoId && (
        <FichaAluno
          key={fichaAlunoId}
          alunoId={fichaAlunoId}
          onFechar={() => setFichaAlunoId('')}
        />
      )}
    </>
  );
}
