export interface MarcadorDaColeta {

  passadaEm: string;

  intervaloMin: number;
}

export const FOLGA_DA_COLETA_MIN = 25;

const hora = (ms: number) =>
  new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function explicacaoSemRetrato(
  desdeISO: string,
  coleta: MarcadorDaColeta | null,
  original: string,
  agora: number = Date.now()
): { mensagem: string; tipo: "tela_nova" | "furo" | "coleta_parada" | "sem_coleta" } {
  const tecnico = ` (detalhe técnico: ${original})`;
  if (!coleta) {
    return {
      tipo: "sem_coleta",
      mensagem:
        "Tela nova: ainda não há leitura do ERP para ela, e a plataforma não achou registro da coleta do PC da fábrica. " +
        "Os dados aparecem quando a janela Coleta Plataforma passar." + tecnico,
    };
  }
  const desde = Date.parse(desdeISO);
  const passou = Date.parse(coleta.passadaEm);
  const intervaloMs = Math.max(1, coleta.intervaloMin || 30) * 60_000;
  if (Number.isFinite(desde) && Number.isFinite(passou) && passou > desde) {
    return {
      tipo: "furo",
      mensagem:
        `Possível furo: esta tela está esperando o ERP desde ${hora(desde)}, a coleta passou às ${hora(passou)} e não gravou a leitura dela. ` +
        "Vale olhar a janela Coleta Plataforma (ou a Administração → reler o ERP)." + tecnico,
    };
  }
  const proxima = passou + intervaloMs;
  if (Number.isFinite(proxima) && agora > proxima + FOLGA_DA_COLETA_MIN * 60_000) {
    return {
      tipo: "coleta_parada",
      mensagem:
        `Tela nova: os dados do ERP aparecem na próxima coleta, mas a última foi às ${hora(passou)} e a seguinte já devia ter passado. ` +
        "A janela Coleta Plataforma pode estar fechada ou o PC desligado." + tecnico,
    };
  }
  return {
    tipo: "tela_nova",
    mensagem: `Tela nova: os dados do ERP aparecem na próxima coleta, prevista para ${hora(proxima)} (ela roda de ${Math.round(intervaloMs / 60_000)} em ${Math.round(intervaloMs / 60_000)} minutos no PC da fábrica).`,
  };
}
