const INTERVALO_ATUALIZACAO_MS = 10_000;

export function acompanharVagas({
  buscar,
  aoAtualizar,
  aoFalhar = () => {},
  documento = document,
  janela = window
}) {
  let ativo = true;
  let buscando = false;
  let atualizacaoPendente = false;

  const atualizar = async () => {
    if (!ativo || documento.visibilityState !== 'visible') return;
    if (buscando) {
      atualizacaoPendente = true;
      return;
    }

    buscando = true;
    try {
      const vagas = await buscar();
      if (!Array.isArray(vagas)) throw new TypeError('A lista de vagas recebida é inválida.');
      if (ativo) aoAtualizar(vagas);
    } catch (erro) {
      if (ativo) aoFalhar(erro);
    } finally {
      buscando = false;
      if (ativo && atualizacaoPendente) {
        atualizacaoPendente = false;
        atualizar();
      }
    }
  };

  const aoRetornar = () => atualizar();
  documento.addEventListener('visibilitychange', aoRetornar);
  janela.addEventListener('focus', aoRetornar);
  const intervalo = janela.setInterval(atualizar, INTERVALO_ATUALIZACAO_MS);
  atualizar();

  return () => {
    ativo = false;
    janela.clearInterval(intervalo);
    documento.removeEventListener('visibilitychange', aoRetornar);
    janela.removeEventListener('focus', aoRetornar);
  };
}
