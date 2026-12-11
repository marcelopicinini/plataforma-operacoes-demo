import { avaliarValor, limitesPorSentido } from "./avaliar";
import type { EscalaEnsaio } from "./escala";
import { lerNumero, numeroSemMilhar } from "../lerNumero";

export const FATOR_DE_DIGITACAO = 5;

function numeroDaSpec(s: string): number | null {
  return lerNumero(s, "milhar").valor;
}

export function limitesDaSpec(spec: string | null | undefined, slot?: string): number[] {
  if (!spec) return [];
  const porSentido = limitesPorSentido(spec);
  if (porSentido) {
    const s = (slot ?? "").trim().toUpperCase();
    const doSentido = porSentido.filter((l) => l.sentido === s);
    return (doSentido.length ? doSentido : porSentido).map((l) => l.valor);
  }

  const semParenteses = spec.replace(/\([^)]*\)/g, " ");

  const faixa = semParenteses.match(/(\d+(?:[.,]\d+)*)\s*±\s*(\d+(?:[.,]\d+)*)\s*(%?)/);
  if (faixa) {
    const centro = numeroDaSpec(faixa[1]);
    const bruto = numeroDaSpec(faixa[2]);
    if (centro !== null && bruto !== null) {
      const tol = faixa[3] === "%" ? (centro * bruto) / 100 : bruto;
      return [centro - tol, centro + tol].filter((n) => n > 0);
    }
  }
  return (semParenteses.match(/\d+(?:[.,]\d+)*/g) ?? []).map(numeroDaSpec).filter((n): n is number => n !== null && n !== 0);
}

function distancia(n: number, limites: readonly number[]): number {
  if (n <= 0 || limites.length === 0) return Number.POSITIVE_INFINITY;
  return Math.min(...limites.filter((l) => l > 0).map((l) => Math.abs(Math.log(n / l))));
}

export interface ValorLido {

  valor: string | number | null;

  ambiguo: boolean;
  alternativa: number | null;
}

export function lerValorMedido(texto: string, spec?: string | null, slot?: string, escala?: EscalaEnsaio | null): ValorLido {
  const t = texto.trim();
  if (t === "") return { valor: null, ambiguo: false, alternativa: null };
  if (!/^[\d.,\s-]+$/.test(t)) return { valor: t, ambiguo: false, alternativa: null };
  const lido = lerNumero(t, "decimal");
  if (lido.valor === null) return { valor: t, ambiguo: false, alternativa: null };
  if (!lido.ambiguo || lido.comoMilhar === null || lido.comoDecimal === null) return { valor: lido.valor, ambiguo: false, alternativa: null };

  const milhar = lido.comoMilhar;
  const decimal = lido.comoDecimal;
  const okMilhar = avaliarValor(spec, milhar, slot, escala) === "ok";
  const okDecimal = avaliarValor(spec, decimal, slot, escala) === "ok";
  let escolhido = decimal;
  if (okMilhar && !okDecimal) escolhido = milhar;
  else if (okMilhar === okDecimal) {
    const limites = limitesDaSpec(spec, slot);
    if (limites.length && distancia(milhar, limites) < distancia(decimal, limites)) escolhido = milhar;
  }
  return { valor: escolhido, ambiguo: true, alternativa: escolhido === milhar ? decimal : milhar };
}

export interface MedicaoDigitada {

  nome: string;

  slot?: string;
  texto: string;

  spec: string | null;
  escala?: EscalaEnsaio | null;
}

export function conferirMedicoes(medicoes: readonly MedicaoDigitada[]): string[] {
  const avisos: string[] = [];
  for (const m of medicoes) {
    if (!m.texto.trim()) continue;
    const rotulo = `${m.nome || "(teste sem nome)"}${m.slot ? ` (${m.slot})` : ""}`;
    const lido = lerValorMedido(m.texto, m.spec, m.slot, m.escala);
    if (lido.ambiguo && typeof lido.valor === "number" && lido.alternativa !== null) {
      avisos.push(
        `${rotulo}: "${m.texto.trim()}" vai como ${numeroSemMilhar(lido.valor)}${m.spec ? ", a leitura mais perto da especificação" : ""}. Se era ${numeroSemMilhar(lido.alternativa)}, digite ${numeroSemMilhar(lido.alternativa)}.`
      );
    }
    if (!m.spec) continue;
    if (avaliarValor(m.spec, lido.valor, m.slot, m.escala, m.nome) !== "reprovado") continue;
    const n = typeof lido.valor === "number" ? lido.valor : null;
    const limites = limitesDaSpec(m.spec, m.slot);
    const grosseiro =
      n !== null &&
      limites.length > 0 &&
      (n > Math.max(...limites) * FATOR_DE_DIGITACAO || (n > 0 && n < Math.min(...limites) / FATOR_DE_DIGITACAO));
    const mostrado = n !== null ? numeroSemMilhar(n) : m.texto.trim();
    avisos.push(
      grosseiro
        ? `${rotulo}: ${mostrado} está muito longe de "${m.spec}" (mais de ${FATOR_DE_DIGITACAO} vezes). Parece vírgula no lugar errado ou um zero a mais.`
        : `${rotulo}: ${mostrado} fica fora de "${m.spec}", e o laudo vai sair reprovado.`
    );
  }
  return avisos;
}

export function perguntaDosResultados(avisos: readonly string[]): string {
  return `Confira antes de gravar:\n\n${avisos.map((a) => `• ${a}`).join("\n")}\n\nGravar o laudo assim?`;
}

export interface LaudoDaMesmaOp {
  numero: string | null;
  data: string | null;
  resultado: string | null;
}

export function perguntaDoLaudoRepetido(op: string, laudos: readonly LaudoDaMesmaOp[]): string {
  const lista = laudos
    .slice(0, 5)
    .map((l) => `• laudo ${l.numero ?? "sem número"}${l.data ? ` de ${l.data}` : ""}${l.resultado ? `, ${l.resultado}` : ""}`)
    .join("\n");
  const mais = laudos.length > 5 ? `\n• e mais ${laudos.length - 5}` : "";
  return `A OP ${op.trim()} já tem ${laudos.length === 1 ? "um laudo" : `${laudos.length} laudos`}:\n\n${lista}${mais}\n\nSe é um reensaio, siga. Se o laudo já foi feito, abra o que existe em vez de criar outro. Criar mesmo assim?`;
}
