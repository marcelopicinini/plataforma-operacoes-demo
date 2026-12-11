export type QuemManda = "plataforma" | "erp" | "nao-sei" | "vazio";

export interface EstadoDaFonte {
  quemManda: QuemManda;

  selo: string;

  frase: string;

  publicacaoSobrescrita: boolean;
}

const br = (iso: string | null): string =>
  iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "";

export function estadoDaFonte(
  temProgramacao: boolean,
  importadoEmIso: string | null,
  publicacao: { em: string | null; maquinas: number; colunaFalta: boolean },
  quem?: string | null
): EstadoDaFonte {
  if (!temProgramacao) {
    return {
      quemManda: "vazio",
      selo: "sem programação",
      frase: "Nenhuma programação importada ainda.",
      publicacaoSobrescrita: false,
    };
  }

  if (publicacao.colunaFalta) {
    return {
      quemManda: "nao-sei",
      selo: "sem carimbo",
      frase:
        `Ordem em uso desde a importação do ERP de ${br(importadoEmIso)}. ` +
        "⚠️ Não sei dizer se alguém publicou uma sequência depois disso: a coluna " +
        "que guarda a data da publicação ainda não existe no banco (migração 110). " +
        "Enquanto isso, confirme a ordem com o analista do PCP antes de imprimir.",
      publicacaoSobrescrita: false,
    };
  }

  if (!publicacao.em) {
    return {
      quemManda: "erp",
      selo: "ERP",
      frase:
        `Ordem do TXT do ERP, importado em ${br(importadoEmIso)}. ` +
        "Ninguém publicou sequência pela plataforma depois dessa importação.",
      publicacaoSobrescrita: false,
    };
  }

  const sobrescrita = Boolean(importadoEmIso && importadoEmIso > publicacao.em);
  if (sobrescrita) {
    return {
      quemManda: "erp",
      selo: "ERP",
      frase:
        `⚠️ A sequência publicada em ${br(publicacao.em)}${quem ? ` por ${quem}` : ""} ` +
        `FOI DESFEITA pela importação de ${br(importadoEmIso)}: importar regrava a ordem. ` +
        "O que está na tela é a ordem do TXT. Sequencie e publique de novo.",
      publicacaoSobrescrita: true,
    };
  }

  return {
    quemManda: "plataforma",
    selo: "Plataforma",
    frase:
      `Ordem publicada na aba Sequenciar em ${br(publicacao.em)}` +
      `${quem ? ` por ${quem}` : ""}` +
      `${publicacao.maquinas > 0 ? ` · ${publicacao.maquinas} máquina${publicacao.maquinas === 1 ? "" : "s"} com sequência da plataforma` : ""}. ` +
      `É esta que vai para o chão de fábrica. O TXT do ERP por baixo é de ${br(importadoEmIso)}.`,
    publicacaoSobrescrita: false,
  };
}

export function idadeDaLeitura(lidoEm: number | null, agoraMs: number = Date.now()): string | null {
  if (lidoEm === null) return null;
  const min = Math.floor((agoraMs - lidoEm) / 60_000);
  if (min < 1) return "lido agora";
  if (min < 60) return `lido há ${min} min`;
  const h = Math.floor(min / 60);
  return `lido há ${h}h${String(min % 60).padStart(2, "0")}`;
}
