import Cadastro from './Cadastro';

export default function Disciplinas() {
  return (
    <>
      <h2>Disciplinas e conteúdos</h2>
      <Cadastro
        titulo="Disciplinas"
        tipo="disciplinas"
        novo="Nova disciplina"
        vazio="Nenhuma disciplina cadastrada. As disciplinas dos professores entram aqui automaticamente."
        salvo="Disciplina salva."
        ordenar={(a, b) => String(a.dados.nome).localeCompare(String(b.dados.nome), 'pt-BR')}
        campos={[
          { nome: 'nome', rotulo: 'Nome' },
          { nome: 'descricao', rotulo: 'Descrição', tipo: 'area', opcional: true },
          { nome: 'status', rotulo: 'Situação', opcoes: ['Ativa', 'Inativa'] },
        ]}
      />
      <Cadastro
        titulo="Conteúdos"
        tipo="conteudos"
        novo="Novo conteúdo"
        vazio="Nenhum conteúdo cadastrado."
        salvo="Conteúdo salvo."
        campos={[
          { nome: 'nome', rotulo: 'Nome' },
          { nome: 'disciplinaId', rotulo: 'Disciplina', fonte: 'disciplinas' },
          { nome: 'classificacao', rotulo: 'Classificação' },
          { nome: 'dificuldade', rotulo: 'Nível', opcoes: ['Básico', 'Intermediário', 'Avançado'] },
          {
            nome: 'relacionados',
            rotulo: 'Conteúdos relacionados',
            tipo: 'multiplo',
            fonte: 'conteudos',
            opcional: true,
          },
        ]}
      />
      <Cadastro
        titulo="Aprendizado por aluno"
        tipo="aprendizados"
        novo="Registrar aprendizado"
        vazio="Nenhum aprendizado registrado."
        salvo="Aprendizado salvo."

        campos={[
          { nome: 'alunoId', rotulo: 'Aluno', fonte: 'alunos' },
          { nome: 'conteudoId', rotulo: 'Conteúdo', fonte: 'conteudos' },
          {
            nome: 'status',
            rotulo: 'Situação',
            opcoes: ['Não iniciado', 'Em andamento', 'Dominado'],
          },
          { nome: 'dificuldades', rotulo: 'Dificuldades', tipo: 'area', opcional: true },
        ]}
      />
    </>
  );
}
