import test from 'node:test';
import assert from 'node:assert/strict';
import { acompanharVagas } from './atualizacaoVagas.js';

class DocumentoTeste extends EventTarget {
  visibilityState = 'visible';
}

class JanelaTeste extends EventTarget {
  tarefa;
  setInterval(tarefa, intervalo) {
    this.tarefa = tarefa;
    this.intervalo = intervalo;
    return 1;
  }
  clearInterval() { this.tarefa = undefined; }
  avancarIntervalo() { this.tarefa?.(); }
}

const aguardarAtualizacao = () => new Promise((resolver) => setImmediate(resolver));

test('uma vaga excluída por outra conta desaparece da lista sem recarregar a página', async () => {
  const documento = new DocumentoTeste();
  const janela = new JanelaTeste();
  let dadosNoServidor = [{ id: 'vaga-excluida' }, { id: 'vaga-mantida' }];
  let vagasVisiveis = [];

  const parar = acompanharVagas({
    buscar: async () => dadosNoServidor.slice(),
    aoAtualizar: (vagas) => { vagasVisiveis = vagas; },
    documento,
    janela
  });
  await aguardarAtualizacao();
  assert.deepEqual(vagasVisiveis.map((vaga) => vaga.id), ['vaga-excluida', 'vaga-mantida']);

  dadosNoServidor = dadosNoServidor.filter((vaga) => vaga.id !== 'vaga-excluida');
  janela.avancarIntervalo();
  await aguardarAtualizacao();

  assert.deepEqual(vagasVisiveis.map((vaga) => vaga.id), ['vaga-mantida']);
  parar();
});

test('a lista não consulta em segundo plano e é atualizada ao voltar para a aba', async () => {
  const documento = new DocumentoTeste();
  const janela = new JanelaTeste();
  let chamadas = 0;
  const parar = acompanharVagas({
    buscar: async () => { chamadas += 1; return []; },
    aoAtualizar: () => {},
    documento,
    janela
  });
  await aguardarAtualizacao();
  documento.visibilityState = 'hidden';
  janela.avancarIntervalo();
  await aguardarAtualizacao();
  assert.equal(chamadas, 1);

  documento.visibilityState = 'visible';
  documento.dispatchEvent(new Event('visibilitychange'));
  await aguardarAtualizacao();
  assert.equal(chamadas, 2);
  parar();
});

test('uma atualização pedida durante a consulta em andamento busca dados atuais depois dela', async () => {
  const documento = new DocumentoTeste();
  const janela = new JanelaTeste();
  let concluirPrimeira;
  let chamadas = 0;
  let vagasVisiveis = [];
  const parar = acompanharVagas({
    buscar: () => {
      chamadas += 1;
      if (chamadas === 1) return new Promise((resolver) => { concluirPrimeira = resolver; });
      return Promise.resolve([{ id: 'vaga-mantida' }]);
    },
    aoAtualizar: (vagas) => { vagasVisiveis = vagas; },
    documento,
    janela
  });
  janela.dispatchEvent(new Event('focus'));
  assert.equal(chamadas, 1);
  concluirPrimeira([{ id: 'vaga-excluida' }, { id: 'vaga-mantida' }]);
  await aguardarAtualizacao();
  assert.equal(chamadas, 2);
  assert.deepEqual(vagasVisiveis.map((vaga) => vaga.id), ['vaga-mantida']);
  parar();
});

test('falha na atualização mantém as vagas anteriores e permite recuperar na próxima consulta', async () => {
  const documento = new DocumentoTeste();
  const janela = new JanelaTeste();
  let falhar = false;
  let erros = 0;
  let vagasVisiveis = [];
  const parar = acompanharVagas({
    buscar: async () => {
      if (falhar) throw new Error('Sem conexão');
      return [{ id: 'vaga-1' }];
    },
    aoAtualizar: (vagas) => { vagasVisiveis = vagas; },
    aoFalhar: () => { erros += 1; },
    documento,
    janela
  });
  await aguardarAtualizacao();
  falhar = true;
  janela.avancarIntervalo();
  await aguardarAtualizacao();
  assert.equal(erros, 1);
  assert.deepEqual(vagasVisiveis, [{ id: 'vaga-1' }]);
  falhar = false;
  janela.avancarIntervalo();
  await aguardarAtualizacao();
  assert.deepEqual(vagasVisiveis, [{ id: 'vaga-1' }]);
  parar();
});

test('ao sair da página, uma resposta atrasada não altera a lista', async () => {
  const documento = new DocumentoTeste();
  const janela = new JanelaTeste();
  let concluir;
  let atualizacoes = 0;
  const parar = acompanharVagas({
    buscar: () => new Promise((resolver) => { concluir = resolver; }),
    aoAtualizar: () => { atualizacoes += 1; },
    documento,
    janela
  });
  parar();
  concluir([{ id: 'vaga-1' }]);
  await aguardarAtualizacao();
  assert.equal(atualizacoes, 0);
  assert.equal(janela.tarefa, undefined);
});
