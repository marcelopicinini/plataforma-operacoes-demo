import {
  avaliarPelaEscala,
  specOrdinalDoTexto,
  type EscalaEnsaio,
  type SentidoMelhor,
} from "./escala";
import { variantesDaEspecificacao } from "./variantesPorEspessura";

export type Situacao = "reprovado" | "ok" | null;

function paraNumero(v: string | number | null | undefined): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {

    const limpo = v.replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
    const m = limpo.match(/-?\d+(\.\d+)?/);
    if (m) {
      const n = Number(m[0]);
      return Number.isFinite(n) ? n : null;
    }
  }
  return null;
}

function notaReprovada(valor: string | number | null | undefined): boolean {
  if (typeof valor !== "string") return false;
  const nota = valor.toUpperCase().match(/(?:^|[^A-Z])([A-E])(?:[^A-Z]|$)/)?.[1];
  return nota === "C" || nota === "D" || nota === "E";
}

export type ResultadoGeral = "Aprovado" | "AR" | "Reprovado";

type Operador = "min" | "max";
export type Sentido = "L" | "T";

export interface LimiteSentido {
  sentido: Sentido;
  operador: Operador;
  valor: number;
}

function sentidoDe(texto: string | undefined): Sentido | null {
  const s = (texto ?? "").trim().toUpperCase();
  if (s === "L" || s === "A") return "L";
  if (s === "T" || s === "B") return "T";
  return null;
}

function operadorDe(texto: string | undefined): Operador | null {
  if (!texto) return null;
  const t = texto.toLowerCase();
  if (t.startsWith("mín") || t.startsWith("min") || t.includes(">")) return "min";
  if (t.startsWith("máx") || t.startsWith("max") || t.includes("<")) return "max";
  return null;
}

export function limitesPorSentido(
  especificacao: string | null | undefined
): LimiteSentido[] | null {
  if (!especificacao) return null;

  const re =
    /(mín\.?|min\.?|máx\.?|max\.?|>=?|<=?)?\s*(\d+(?:[.,]\d+)?)\s*([ABLT])(?![A-Za-zÀ-ú])/gi;
  const achados: LimiteSentido[] = [];
  let herdado: Operador | null = null;

  for (const m of especificacao.matchAll(re)) {

    const op: Operador | null = operadorDe(m[1]) ?? herdado;

    if (!op) return null;
    herdado = op;
    const valor = paraNumero(m[2]);
    if (valor === null) return null;
    const sentido = sentidoDe(m[3]);
    if (!sentido) return null;
    achados.push({ sentido, operador: op, valor });
  }

  const temL = achados.some((a) => a.sentido === "L");
  const temT = achados.some((a) => a.sentido === "T");
  if (!temL || !temT) return null;

  for (const sentido of ["L", "T"] as const) {
    for (const operador of ["min", "max"] as const) {
      const mesmos = achados.filter(
        (a) => a.sentido === sentido && a.operador === operador
      );
      if (mesmos.length > 1) return null;
    }
  }
  return achados;
}

export function padronizarSentidos(especificacao: string): string {
  const temANumerico = /(\d+(?:[.,]\d+)?)\s*A(?![A-Za-zÀ-ú])/.test(especificacao);
  const temBNumerico = /(\d+(?:[.,]\d+)?)\s*B(?![A-Za-zÀ-ú])/.test(especificacao);
  if (!temANumerico || !temBNumerico) return especificacao;
  return especificacao
    .replace(/(\d+(?:[.,]\d+)?)(\s*)A(?![A-Za-zÀ-ú])/g, "$1$2L")
    .replace(/(\d+(?:[.,]\d+)?)(\s*)B(?![A-Za-zÀ-ú])/g, "$1$2T");
}

function declaraL(especificacao: string): boolean {
  return /(\d+(?:[.,]\d+)?)\s*[LA](?![A-Za-zÀ-ú])/.test(especificacao);
}

function declaraT(especificacao: string): boolean {
  return /(\d+(?:[.,]\d+)?)\s*[TB](?![A-Za-zÀ-ú])/.test(especificacao);
}

export function erroDeSpecPorSentido(
  especificacao: string | null | undefined,
  subMedidas: string[],
  especificacoesPorSlot?: Record<string, string>
): string | null {
  const medeL = subMedidas.some((s) => /^l$/i.test(s.trim()));
  const medeT = subMedidas.some((s) => /^t$/i.test(s.trim()));
  if (!medeL || !medeT) return null;

  const doSlot = (s: string) => (specDoSlot({ especificacao: null, especificacoesPorSlot }, s) ?? "").trim();
  const slotL = /\d/.test(doSlot("L"));
  const slotT = /\d/.test(doSlot("T"));
  if (slotL && slotT) return null;

  const spec = (especificacao ?? "").trim();

  if (!/\d/.test(spec)) return null;

  const faltaL = !slotL && !declaraL(spec);
  const faltaT = !slotT && !declaraT(spec);
  if (!faltaL && !faltaT) return null;

  const qual = faltaL && faltaT ? "os dois sentidos" : faltaL ? "o sentido L" : "o sentido T";
  return `mede L e T, então a especificação precisa dizer ${qual}. Escreva no formato "Mín. 65 L / 40 T", repita o mesmo número se o limite for igual nos dois.`;
}

function cumpre(valor: number, limite: LimiteSentido): boolean {
  return limite.operador === "min" ? valor >= limite.valor : valor <= limite.valor;
}

export function semAnotacoes(especificacao: string): string {
  return especificacao
    .replace(/\(\s*\d+(?:[.,]\d+)?(?:\s*(?:e|a|à|,|\/|x)\s*\d+(?:[.,]\d+)?)*\s*(?:mm|cm|m|g|%)?\s*\)/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function semLimiteQueNaoConta(
  limites: LimiteSentido[],
  sentidoMelhor: SentidoMelhor | null | undefined
): LimiteSentido[] {
  if (sentidoMelhor !== "maior" && sentidoMelhor !== "menor") return limites;
  const sobra: Operador = sentidoMelhor === "maior" ? "max" : "min";
  const necessario: Operador = sentidoMelhor === "maior" ? "min" : "max";
  return limites.filter((l) => {
    if (l.operador !== sobra) return true;

    return !limites.some((o) => o.sentido === l.sentido && o.operador === necessario);
  });
}

export function normalizarTolerancia(especificacao: string): string {
  let s = especificacao.trim().replace(/\+\s*\/?\s*[-−–]/g, "±");
  const soOsNumeros = semAnotacoes(s).replace(/\.$/, "").trim();
  if (/^\d+(?:[.,]\d+)?\s*\+\s*\d+(?:[.,]\d+)?\s*%?\s*(?:mm|cm|m|g\/m²|g|n\/cm|n\/mm|n)?$/i.test(soOsNumeros)) {
    s = s.replace(/^(\d+(?:[.,]\d+)?)\s*\+\s*/, "$1 ± ");
  }
  return s.replace(/^entre\s+/i, "");
}

export function expandirFaixaPorSentido(especificacao: string): string {
  return especificacao.replace(
    /(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\s*([ABLT])(?![A-Za-zÀ-ú])/g,
    (_todo, de: string, ate: string, letra: string) =>
      `Mín. ${de} ${letra} / Máx. ${ate} ${letra}`
  );
}

export interface TesteComResultado {

  nome?: string;
  especificacao: string | null;
  resultado?: string | number | null;
  subResultados?: Record<string, string | number | null>;
  especificacoesPorSlot?: Record<string, string>;
}

export function specDoSlot(
  teste: {
    especificacao: string | null;
    especificacoesPorSlot?: Record<string, string>;
  },
  slot?: string
): string | null {
  const porSlot = teste.especificacoesPorSlot;
  if (porSlot && slot) {
    const alvo = chaveDeSlot(slot);
    for (const [rotulo, spec] of Object.entries(porSlot)) {
      if (chaveDeSlot(rotulo) === alvo && spec.trim()) return spec;
    }
  }
  return teste.especificacao;
}

function chaveDeSlot(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();
}

export function avaliarValor(
  spec: string | null | undefined,
  valor: string | number | null | undefined,
  slot?: string,
  escala?: EscalaEnsaio | null,

  nomeDoTeste?: string | null
): Situacao {
  void nomeDoTeste;
  const usaEscala =
    escala?.tipoMedida === "ordinal" || escala?.tipoMedida === "binario";

  if (usaEscala && escala) {
    const veredito = avaliarPelaEscala(
      valor,
      escala.tipoMedida === "ordinal" ? specOrdinalDoTexto(spec, escala) : null,
      escala
    );
    if (veredito === "reprovado") return "reprovado";

    if (veredito === "ok" || veredito === "nao_avaliado") return "ok";

  }

  return avaliarResultado(spec, valor, slot, escala?.sentidoMelhor);
}

export function resultadoAutomatico(
  testes: TesteComResultado[],

  escalaDe?: (nomeTeste: string) => EscalaEnsaio | null | undefined
): "Aprovado" | "Reprovado" | null {
  let algumPreenchido = false;
  let algumReprovado = false;
  for (const t of testes) {
    const escala = escalaDe?.(t.nome ?? "") ?? null;
    const usaEscala =
      escala?.tipoMedida === "ordinal" || escala?.tipoMedida === "binario";

    const pares: [string | undefined, string | number | null | undefined][] =
      t.subResultados
        ? Object.entries(t.subResultados)
        : [[undefined, t.resultado]];
    for (const [slot, v] of pares) {
      if (v !== null && v !== undefined && v !== "") algumPreenchido = true;

      const spec = specDoSlot(t, slot);


      if (usaEscala && escala) {
        const veredito = avaliarPelaEscala(
          v,
          escala.tipoMedida === "ordinal"
            ? specOrdinalDoTexto(spec, escala)
            : null,
          escala
        );

        if (veredito === "reprovado") {
          algumReprovado = true;
          continue;
        }
        if (veredito === "ok" || veredito === "nao_avaliado") continue;
      }

      if (avaliarResultado(spec, v, slot, escala?.sentidoMelhor) === "reprovado") {
        algumReprovado = true;
      }
    }
  }
  if (!algumPreenchido) return null;
  return algumReprovado ? "Reprovado" : "Aprovado";
}

export function resultadoDoEnsaio(
  ensaio: {
    testado?: boolean;
    resultadoGeral?: string | null;
    testes: TesteComResultado[];
  },

  escalaDe?: (nomeTeste: string) => EscalaEnsaio | null | undefined
): ResultadoGeral | null {
  if (ensaio.testado === false) return null;
  if (ensaio.resultadoGeral) return ensaio.resultadoGeral as ResultadoGeral;
  return resultadoAutomatico(ensaio.testes, escalaDe);
}

export interface LimitesNumericos {

  lie: number | null;

  lse: number | null;
}

export function limitesDaMedicao(
  especificacao: string | null | undefined,
  slot?: string,
  sentidoMelhor?: SentidoMelhor | null
): LimitesNumericos | null {
  if (!especificacao) return null;
  especificacao = normalizarTolerancia(especificacao);
  if (variantesDaEspecificacao(especificacao)) return null;
  const spec = especificacao.toLowerCase();

  const dosSentidos = (todos: LimiteSentido[]): LimitesNumericos | null => {
    const limites = semLimiteQueNaoConta(todos, sentidoMelhor);
    const sentido = sentidoDe(slot);

    if (!sentido) return null;
    const doSentido = limites.filter((l) => l.sentido === sentido);
    if (doSentido.length === 0) return null;
    const pisos = doSentido.filter((l) => l.operador === "min").map((l) => l.valor);
    const tetos = doSentido.filter((l) => l.operador === "max").map((l) => l.valor);
    return {
      lie: pisos.length ? Math.max(...pisos) : null,
      lse: tetos.length ? Math.min(...tetos) : null,
    };
  };

  const limites = limitesPorSentido(especificacao);
  if (limites) return dosSentidos(limites);

  const reescrita = expandirFaixaPorSentido(semAnotacoes(especificacao));
  if (reescrita !== especificacao) {
    const limitesFaixa = limitesPorSentido(reescrita);
    if (limitesFaixa) return dosSentidos(limitesFaixa);
  }

  const numerosNaSpec = spec.match(/\d+([.,]\d+)?/g) || [];

  const rangeMatch = spec.match(/(\d+[.,]?\d*)\s*±\s*(\d+[.,]?\d*)\s*(%?)/);
  if (rangeMatch) {
    const centro = paraNumero(rangeMatch[1])!;
    const bruto = paraNumero(rangeMatch[2])!;
    const tol = rangeMatch[3] === "%" ? (centro * bruto) / 100 : bruto;
    return { lie: centro - tol, lse: centro + tol };
  }

  if ((spec.includes("mín") || spec.includes("min") || spec.includes(">")) && numerosNaSpec.length === 1) {
    return { lie: paraNumero(numerosNaSpec[0])!, lse: null };
  }
  if ((spec.includes("máx") || spec.includes("max") || spec.includes("<")) && numerosNaSpec.length === 1) {
    return { lie: null, lse: paraNumero(numerosNaSpec[0])! };
  }

  const limpa = semAnotacoes(spec);
  const numerosLimpos = limpa.match(/\d+([.,]\d+)?/g) || [];
  const temMin = limpa.includes("mín") || limpa.includes("min") || limpa.includes(">");
  const temMax = limpa.includes("máx") || limpa.includes("max") || limpa.includes("<");

  if (numerosLimpos.length === 1) {
    const alvo = paraNumero(numerosLimpos[0])!;
    if (temMin) return { lie: alvo, lse: null };
    if (temMax) return { lie: null, lse: alvo };
  }

  const faixaComSentido = (de: number, ate: number): LimitesNumericos => {
    if (sentidoMelhor === "maior") return { lie: de, lse: null };
    if (sentidoMelhor === "menor") return { lie: null, lse: ate };
    return { lie: de, lse: ate };
  };

  if (temMin && temMax && numerosLimpos.length === 2) {
    const de = paraNumero(limpa.match(/(?:mín\.?|min\.?|>=?)\s*(\d+(?:[.,]\d+)?)/)?.[1] ?? "");
    const ate = paraNumero(limpa.match(/(?:máx\.?|max\.?|<=?)\s*(\d+(?:[.,]\d+)?)/)?.[1] ?? "");
    if (de !== null && ate !== null && de <= ate) return faixaComSentido(de, ate);
  }

  const faixa = limpa.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:a|à|até|-|–)\s*(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m|%|n\/cm|n\/mm|n|g\/m²|g)?\s*\.?$/
  );
  if (faixa && !temMin && !temMax) {
    const de = paraNumero(faixa[1])!;
    const ate = paraNumero(faixa[2])!;
    if (de < ate) return faixaComSentido(de, ate);
  }

  return null;
}

export function avaliarResultado(
  especificacao: string | null | undefined,
  valor: string | number | null | undefined,

  slot?: string,

  sentidoMelhor?: SentidoMelhor | null
): Situacao {
  if (valor === null || valor === undefined || valor === "") return null;

  if (notaReprovada(valor)) return "reprovado";

  if (!especificacao) return null;
  especificacao = normalizarTolerancia(especificacao);

  if (variantesDaEspecificacao(especificacao)) return null;
  const spec = especificacao.toLowerCase();
  const num = paraNumero(valor);
  if (num === null) return null;

  const julgarPorLimites = (todos: LimiteSentido[]): Situacao => {
    const limites = semLimiteQueNaoConta(todos, sentidoMelhor);
    const sentido = sentidoDe(slot);
    if (sentido) {
      const doSentido = limites.filter((l) => l.sentido === sentido);
      if (doSentido.length === 0) return null;
      return doSentido.every((l) => cumpre(num, l)) ? "ok" : "reprovado";
    }

    const todosOk = limites.every((l) => cumpre(num, l));
    const todosFalham = limites.every((l) => !cumpre(num, l));
    if (todosOk) return "ok";
    if (todosFalham) return "reprovado";
    return null;
  };

  const limites = limitesPorSentido(especificacao);
  if (limites) return julgarPorLimites(limites);

  const reescrita = expandirFaixaPorSentido(semAnotacoes(especificacao));
  if (reescrita !== especificacao) {
    const limitesFaixa = limitesPorSentido(reescrita);
    if (limitesFaixa) return julgarPorLimites(limitesFaixa);
  }

  const numerosNaSpec = spec.match(/\d+([.,]\d+)?/g) || [];

  const rangeMatch = spec.match(/(\d+[.,]?\d*)\s*±\s*(\d+[.,]?\d*)\s*(%?)/);
  if (rangeMatch) {
    const centro = paraNumero(rangeMatch[1])!;
    const bruto = paraNumero(rangeMatch[2])!;
    const tol = rangeMatch[3] === "%" ? (centro * bruto) / 100 : bruto;
    return num >= centro - tol && num <= centro + tol ? "ok" : "reprovado";
  }

  if ((spec.includes("mín") || spec.includes("min") || spec.includes(">")) &&
      numerosNaSpec.length === 1) {
    const alvo = paraNumero(numerosNaSpec[0])!;
    return num >= alvo ? "ok" : "reprovado";
  }

  if ((spec.includes("máx") || spec.includes("max") || spec.includes("<")) &&
      numerosNaSpec.length === 1) {
    const alvo = paraNumero(numerosNaSpec[0])!;
    return num <= alvo ? "ok" : "reprovado";
  }

  const limpa = semAnotacoes(spec);
  const numerosLimpos = limpa.match(/\d+([.,]\d+)?/g) || [];
  const temMin = limpa.includes("mín") || limpa.includes("min") || limpa.includes(">");
  const temMax = limpa.includes("máx") || limpa.includes("max") || limpa.includes("<");

  if (numerosLimpos.length === 1) {
    const alvo = paraNumero(numerosLimpos[0])!;
    if (temMin) return num >= alvo ? "ok" : "reprovado";
    if (temMax) return num <= alvo ? "ok" : "reprovado";
  }

  const dentroDaFaixa = (de: number, ate: number): Situacao => {
    if (sentidoMelhor === "maior") return num >= de ? "ok" : "reprovado";
    if (sentidoMelhor === "menor") return num <= ate ? "ok" : "reprovado";
    return num >= de && num <= ate ? "ok" : "reprovado";
  };

  if (temMin && temMax && numerosLimpos.length === 2) {
    const de = paraNumero(limpa.match(/(?:mín\.?|min\.?|>=?)\s*(\d+(?:[.,]\d+)?)/)?.[1] ?? "");
    const ate = paraNumero(limpa.match(/(?:máx\.?|max\.?|<=?)\s*(\d+(?:[.,]\d+)?)/)?.[1] ?? "");
    if (de !== null && ate !== null && de <= ate) return dentroDaFaixa(de, ate);
  }

  const faixa = limpa.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:a|à|até|-|–)\s*(\d+(?:[.,]\d+)?)\s*(?:mm|cm|m|%|n\/cm|n\/mm|n|g\/m²|g)?\s*\.?$/
  );
  if (faixa && !temMin && !temMax) {
    const de = paraNumero(faixa[1])!;
    const ate = paraNumero(faixa[2])!;
    if (de < ate) return dentroDaFaixa(de, ate);
  }

  return null;
}
