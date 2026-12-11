import type { ItemEstimado } from "./estimativa";
import { estadoDaFonte } from "./fonteDaProgramacao";
import { identidadeDaOp } from "./identidade";
import type { ItemProgramacao } from "./parse";
import { situacaoDoPrazo, type SituacaoPrazo } from "./prazo";

export interface ProximaOp {

  posicao: number;
  op: string;
  seq: string;
  item: string;

  base: string;
  ferramenta: string;
  pecas: number | null;

  entrega: string;

  inicioEm: Date | null;

  trocaFerramenta: boolean;

  folgaDias: number | null;
  prazo: SituacaoPrazo;
}

export interface EntradaProximas {

  itens: readonly ItemProgramacao[];

  estimativas: readonly ItemEstimado[];

  produzido: (op: string, seq: string) => boolean;

  opAtual: string | null;

  folgaDe?: (op: string) => number | null;
}

const ferr = (s: string | null | undefined) => String(s ?? "").trim().toUpperCase();

export function proximasDaMaquina(e: EntradaProximas): ProximaOp[] {
  const alvo = e.opAtual ? identidadeDaOp(e.opAtual) : null;
  let atualJaSaiu = false;
  let ferramentaAnterior: string | null = null;
  const fora: ProximaOp[] = [];

  e.itens.forEach((it, k) => {
    if (e.produzido(it.op, it.seq)) return;
    if (alvo !== null && !atualJaSaiu && identidadeDaOp(it.op) === alvo) {
      atualJaSaiu = true;
      ferramentaAnterior = ferr(it.ferramenta);
      return;
    }
    const f = ferr(it.ferramenta);
    const folga = e.folgaDe ? e.folgaDe(it.op) : null;
    fora.push({
      posicao: k + 1,
      op: it.op,
      seq: String(it.seq ?? "").trim(),
      item: it.item,
      base: (it.referencia ?? "").trim(),
      ferramenta: (it.ferramenta ?? "").trim(),
      pecas: it.qtdPrev ?? null,
      entrega: (it.dtTermino ?? "").trim(),
      inicioEm: e.estimativas[k]?.inicioEm ?? null,
      trocaFerramenta: f !== "" && ferramentaAnterior !== null && ferramentaAnterior !== "" && f !== ferramentaAnterior,
      folgaDias: folga,
      prazo: situacaoDoPrazo(folga),
    });
    ferramentaAnterior = f;
  });

  return fora;
}

const DIAS_DA_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const dois = (n: number) => String(n).padStart(2, "0");
const hora = (d: Date) => `${dois(d.getHours())}:${dois(d.getMinutes())}`;
const meiaNoite = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function diaDoInicio(inicio: Date, agora: Date): string {
  const dias = Math.round((meiaNoite(inicio) - meiaNoite(agora)) / 86_400_000);
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias === -1) return "ontem";
  return `${DIAS_DA_SEMANA[inicio.getDay()]} ${dois(inicio.getDate())}/${dois(inicio.getMonth() + 1)}`;
}

export function horaDoInicio(inicio: Date): string {
  return hora(inicio);
}

export function quandoComeca(inicio: Date | null, agora: Date): string {
  if (!inicio) return "sem horário";
  const dia = diaDoInicio(inicio, agora);
  return dia === "hoje" ? hora(inicio) : `${dia} ${hora(inicio)}`;
}

export function diaEHora(iso: string): string {
  const d = new Date(iso);
  return `${dois(d.getDate())}/${dois(d.getMonth() + 1)} ${hora(d)}`;
}

export interface OrigemDaFila {

  daPlataforma: boolean;
  texto: string;
}

export function origemDaFila(
  publicacao: {
    colunaFalta: boolean;
    porCentro: Record<string, { em: string | null; por: string | null } | undefined>;
  },
  centro: string,
  importadoEmIso: string | null,
  quem?: string | null
): OrigemDaFila {
  const daMaquina = publicacao.porCentro[centro] ?? null;
  const em = daMaquina?.em ?? null;
  const estado = estadoDaFonte(true, importadoEmIso, {
    em,
    maquinas: em ? 1 : 0,
    colunaFalta: publicacao.colunaFalta,
  });
  if (estado.quemManda === "plataforma" && em) {
    return {
      daPlataforma: true,
      texto: `sequência publicada ${quem ? `por ${quem} ` : ""}em ${diaEHora(em)}`,
    };
  }
  if (estado.quemManda === "nao-sei") {
    return { daPlataforma: false, texto: "ordem em uso na programação (sem registro da publicação)" };
  }
  if (estado.publicacaoSobrescrita && importadoEmIso) {
    return {
      daPlataforma: false,
      texto: `ordem do TXT do ERP: a importação de ${diaEHora(importadoEmIso)} desfez a sequência publicada`,
    };
  }
  return { daPlataforma: false, texto: "sem sequência publicada pela plataforma: ordem do TXT do ERP" };
}
