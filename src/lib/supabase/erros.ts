interface ErroBanco {
  message?: string;
  code?: string;
}

export function mensagemErroBanco(erro: ErroBanco | null | undefined, contexto?: string): string {
  const bruto = erro?.message ?? "erro desconhecido";
  const prefixo = contexto ? `${contexto}: ` : "";

  const colunaFaltando =
    erro?.code === "42703" || /column .* does not exist/i.test(bruto);
  if (colunaFaltando) {
    return (
      `${prefixo}o banco está desatualizado em relação ao sistema: falta aplicar uma ` +
      `migração SQL. Peça ao administrador para rodar o próximo arquivo da pasta ` +
      `supabase/ no Supabase → SQL Editor. Nenhum dado foi perdido. ` +
      `(Detalhe técnico: ${bruto})`
    );
  }

  const tabelaFaltando = erro?.code === "42P01" || erro?.code === "PGRST205" || /relation .* does not exist|Could not find the table/i.test(bruto);
  if (tabelaFaltando) {
    return (
      `${prefixo}uma tabela ainda não existe no banco: falta aplicar uma migração SQL ` +
      `(pasta supabase/, no Supabase → SQL Editor). (Detalhe técnico: ${bruto})`
    );
  }

  if (erro?.code === "42501" || /permission denied/i.test(bruto)) {
    return `${prefixo}seu usuário não tem permissão para esta operação. Fale com o administrador.`;
  }

  if (erro?.code === "23505" || /duplicate key value/i.test(bruto)) {
    const doNumero = /ensaios_empresa_numero_unico|numero/i.test(bruto);
    if (doNumero) {
      return (
        `${prefixo}esse número de laudo já existe. Provavelmente outra pessoa do CQ ` +
        `criou um laudo ao mesmo tempo e ficou com o número. Recarregue a tela para ` +
        `pegar o próximo número livre e salve de novo — o que você digitou continua aí.`
      );
    }
    return (
      `${prefixo}já existe um registro com esses dados e o sistema não permite ` +
      `duplicar. Recarregue a tela e confira se ele não foi gravado por outra pessoa. ` +
      `(Detalhe técnico: ${bruto})`
    );
  }

  if (typeof console !== "undefined") console.warn("[erro do banco]", contexto ?? "", erro);
  const comecar = (s: string) => (prefixo ? `${prefixo}${s}` : s.charAt(0).toUpperCase() + s.slice(1));
  if (/failed to fetch|networkerror|fetch failed|load failed|network request failed/i.test(bruto)) {
    return comecar("sem conexão com o servidor. Confira a internet e tente de novo; nada foi gravado.");
  }
  if (/jwt expired|invalid jwt|refresh token/i.test(bruto)) {
    return comecar("a sua sessão expirou. Entre de novo e repita a operação.");
  }
  if (/timeout|timed out|statement_timeout|canceling statement/i.test(bruto) || erro?.code === "57014") {
    return comecar("o banco demorou demais para responder. Tente de novo em instantes.");
  }
  return comecar(
    "o banco recusou a operação por um motivo que o sistema não reconhece. Tente de novo; " +
      "se continuar, fale com o administrador (o detalhe técnico ficou no console do navegador)."
  );
}

export function conferirEscrita(
  resultado: { error?: ErroBanco | null; data?: unknown[] | null },
  oQue: string
): string | null {
  if (resultado.error) return mensagemErroBanco(resultado.error, `não deu para ${oQue}`);
  const linhas = resultado.data?.length ?? 0;
  if (linhas > 0) return null;
  return (
    `Não deu para ${oQue}: o banco aceitou o pedido e não mudou nada. ` +
    "Isso acontece quando a linha não é sua para editar (a permissão da sua tela não " +
    "alcança essa linha) ou quando ela mudou de estado enquanto a tela estava aberta. " +
    "Recarregue a tela; se continuar, fale com o administrador — nada foi gravado."
  );
}

export const CODIGOS_SEM_TABELA = ["42P01", "PGRST205"] as const;

export const CODIGOS_SEM_COLUNA = ["42703", "PGRST204"] as const;

export const CODIGO_SEM_PERMISSAO = "42501";

export function faltaTabela(codigo: string | null | undefined): boolean {
  return CODIGOS_SEM_TABELA.some((c) => c === codigo);
}

export function faltaColuna(codigo: string | null | undefined): boolean {
  return CODIGOS_SEM_COLUNA.some((c) => c === codigo);
}

export function faltaMigracao(codigo: string | null | undefined): boolean {
  return faltaTabela(codigo) || faltaColuna(codigo);
}

export function semTabelaOuSemGrant(codigo: string | null | undefined): boolean {
  return faltaTabela(codigo) || codigo === CODIGO_SEM_PERMISSAO;
}

export function cadastroIndisponivel(codigo: string | null | undefined): boolean {
  return faltaMigracao(codigo) || codigo === CODIGO_SEM_PERMISSAO;
}

