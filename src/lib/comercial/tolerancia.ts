export type TipoDeRegra = "padrao" | "percentual" | "faixas" | "sem";

export interface Faixa {

  ateM: number | null;
  percentual: number;
}

export interface RegraDoCliente {
  regra: TipoDeRegra;
  percentual: number;
  fixoM: number;
  faixas: Faixa[];
}

export const REGRA_PADRAO: RegraDoCliente = { regra: "padrao", percentual: 5, fixoM: 10, faixas: [] };

export const TIPO_DE_REGRA: Record<TipoDeRegra, string> = {
  padrao: "padrão (10 pç + 5%)",
  percentual: "percentual",
  faixas: "por faixa de quantidade",
  sem: "sem perda e refugo",
};

export interface LinhaDeCliente {
  cliente?: string;
  regra?: string | null;
  percentual_acima?: number | string | null;
  fixo_m?: number | string | null;
  faixas?: unknown;

  aceita_abaixo_pct?: number | string | null;
  aceita_abaixo_m?: number | string | null;
  folga_data_dias_uteis?: number | string | null;
  julga_por?: string | null;
  observacao_da_regra?: string | null;

  prazo_entrega_dias_corridos?: number | string | null;
}

export interface ReguaDeEntrega {

  aceitaAbaixoPct: number;

  aceitaAbaixoM: number;

  folgaDataDiasUteis: number;

  julgaPor: "nota" | "entrega";

  padrao: boolean;
  observacao: string | null;

  prazoDiasCorridos?: number | null;
}

export const REGUA_DE_ENTREGA_PADRAO: ReguaDeEntrega = {
  aceitaAbaixoPct: 5,
  aceitaAbaixoM: 0,
  folgaDataDiasUteis: 0,
  julgaPor: "nota",
  padrao: true,
  observacao: null,
};

const numeroOuNada = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
  return Number.isFinite(n) ? n : null;
};

export function reguaDeEntregaDe(linha?: LinhaDeCliente | null): ReguaDeEntrega {
  if (!linha) return REGUA_DE_ENTREGA_PADRAO;
  const pct = numeroOuNada(linha.aceita_abaixo_pct);
  const m = numeroOuNada(linha.aceita_abaixo_m);
  const folga = numeroOuNada(linha.folga_data_dias_uteis);
  const julga = linha.julga_por === "entrega" || linha.julga_por === "nota" ? linha.julga_por : null;
  const padrao = pct === null && m === null && folga === null && julga === null;
  return {
    aceitaAbaixoPct: pct === null ? REGUA_DE_ENTREGA_PADRAO.aceitaAbaixoPct : Math.min(100, Math.max(0, pct)),
    aceitaAbaixoM: m === null ? REGUA_DE_ENTREGA_PADRAO.aceitaAbaixoM : Math.max(0, m),
    folgaDataDiasUteis: folga === null ? REGUA_DE_ENTREGA_PADRAO.folgaDataDiasUteis : Math.min(30, Math.max(0, Math.round(folga))),
    julgaPor: julga ?? REGUA_DE_ENTREGA_PADRAO.julgaPor,
    padrao,
    observacao: typeof linha.observacao_da_regra === "string" && linha.observacao_da_regra.trim() ? linha.observacao_da_regra.trim() : null,
    prazoDiasCorridos: (() => {
      const p = numeroOuNada(linha.prazo_entrega_dias_corridos);
      return p === null || p < 1 ? null : Math.round(p);
    })(),
  };
}

export function minimoAceito(pedidoM: number, regua: ReguaDeEntrega = REGUA_DE_ENTREGA_PADRAO): number {
  const p = Math.max(0, Number(pedidoM) || 0);
  if (p <= 0) return 0;
  const folga = Math.max(p * (regua.aceitaAbaixoPct / 100), regua.aceitaAbaixoM);
  return Math.max(0, Math.round((p - folga) * 1e6) / 1e6);
}

export function maximoAceito(pedidoM: number, regra: RegraDoCliente | null | undefined = REGRA_PADRAO): number {
  return tetoDaOp(pedidoM, regra).teto;
}

export function descreverReguaDeEntrega(r: ReguaDeEntrega): string {
  const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const abaixo = [r.aceitaAbaixoPct > 0 ? `−${fmt(r.aceitaAbaixoPct)}%` : null, r.aceitaAbaixoM > 0 ? `−${fmt(r.aceitaAbaixoM)} pç` : null].filter(Boolean).join(" ou ");
  const partes = [abaixo ? `aceita ${abaixo}` : "não aceita menos que o pedido", r.folgaDataDiasUteis > 0 ? `+${r.folgaDataDiasUteis} ${r.folgaDataDiasUteis === 1 ? "dia útil" : "dias úteis"} na data` : "sem folga na data"];
  if (r.julgaPor === "entrega") partes.push("mede pelo recebimento");
  if (r.prazoDiasCorridos) partes.push(`quer em ${r.prazoDiasCorridos} dias corridos do pedido`);
  return `${partes.join("; ")}${r.padrao ? " (padrão da casa)" : ""}`;
}

const numero = (v: unknown, padrao = 0): number => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : Number(v);
  return Number.isFinite(n) ? n : padrao;
};

export function normalizarFaixas(v: unknown): Faixa[] {
  if (!Array.isArray(v)) return [];
  const faixas = v
    .map((f): Faixa | null => {
      if (!f || typeof f !== "object") return null;
      const o = f as Record<string, unknown>;
      const ate = o.ateM === null || o.ateM === undefined || o.ateM === "" ? null : numero(o.ateM, NaN);
      const p = numero(o.percentual, NaN);
      if (!Number.isFinite(p) || (ate !== null && !Number.isFinite(ate))) return null;
      return { ateM: ate, percentual: p };
    })
    .filter((f): f is Faixa => f !== null);

  return faixas.sort((a, b) => (a.ateM ?? Infinity) - (b.ateM ?? Infinity));
}

export function regraDe(linha?: LinhaDeCliente | null): RegraDoCliente {
  if (!linha) return REGRA_PADRAO;
  const percentual = Math.max(0, numero(linha.percentual_acima));
  const fixoM = Math.max(0, numero(linha.fixo_m));
  const faixas = normalizarFaixas(linha.faixas);
  const tipo = (linha.regra ?? (percentual > 0 ? "percentual" : "padrao")) as TipoDeRegra;
  if (tipo === "faixas") return faixas.length > 0 ? { regra: "faixas", percentual, fixoM, faixas } : REGRA_PADRAO;
  if (tipo === "sem") return { regra: "sem", percentual: 0, fixoM: 0, faixas: [] };
  if (tipo === "percentual") return { regra: "percentual", percentual, fixoM, faixas: [] };
  return REGRA_PADRAO;
}

export function nomeCasa(cadastro: string, nomeErp: string): boolean {
  const cad = cadastro.trim().toUpperCase();
  const nome = nomeErp.trim().toUpperCase();
  if (!cad || !nome) return false;
  if (cad === nome) return true;
  if (!nome.startsWith(cad)) return false;
  const resto = nome.slice(cad.length);

  if (!/^[A-ZÀ-Ü]/.test(resto)) return true;
  return /^[A-Z]{1,4}\d/.test(resto);
}

export function cadastroParaCliente<T extends { cliente: string }>(cadastros: T[], nomeErp: string | null | undefined): T | undefined {
  const nome = (nomeErp ?? "").trim().toUpperCase();
  if (!nome) return undefined;
  let melhor: T | undefined;
  for (const c of cadastros) {
    if (!nomeCasa(c.cliente, nome)) continue;
    if (c.cliente.trim().toUpperCase() === nome) return c;
    if (!melhor || c.cliente.trim().length > melhor.cliente.trim().length) melhor = c;
  }
  return melhor;
}

export function faixaDe(faixas: Faixa[], pedidoM: number): Faixa | null {
  const ordenadas = normalizarFaixas(faixas);
  return ordenadas.find((f) => f.ateM === null || pedidoM <= f.ateM) ?? null;
}

export interface Teto {

  teto: number;

  folgaM: number;

  explica: string;
  regra: TipoDeRegra;
}

export function tetoDaOp(pedidoM: number, regra: RegraDoCliente | null | undefined = REGRA_PADRAO): Teto {
  const r = regra ?? REGRA_PADRAO;
  const pedido = Math.max(0, pedidoM);
  const fecha = (teto: number, explica: string): Teto => {

    const t = Math.max(Math.round(pedido), Math.floor(Math.round(teto * 1e6) / 1e6));
    return { teto: t, folgaM: t - Math.round(pedido), explica, regra: r.regra };
  };
  if (pedido <= 0) return fecha(0, "sem pedido");
  switch (r.regra) {
    case "sem":
      return fecha(pedido, "sem perda e refugo");
    case "percentual": {
      const fixo = r.fixoM > 0 ? ` + ${formatar(r.fixoM)} pç` : "";
      return fecha(pedido * (1 + r.percentual / 100) + r.fixoM, `+${formatar(r.percentual)}%${fixo}`);
    }
    case "faixas": {
      const f = faixaDe(r.faixas, pedido);
      if (!f) return fecha(pedido, "sem faixa para esta quantidade");
      const nome = f.ateM === null ? "acima da última faixa" : `faixa até ${formatar(f.ateM)} pç`;
      return fecha(pedido * (1 + f.percentual / 100), `+${formatar(f.percentual)}% (${nome})`);
    }
    default:
      return fecha(pedido * (1 + REGRA_PADRAO.percentual / 100) + REGRA_PADRAO.fixoM, `padrão: ${formatar(REGRA_PADRAO.fixoM)} pç + ${formatar(REGRA_PADRAO.percentual)}%`);
  }
}

const formatar = (n: number): string => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

export function descreverRegra(r: RegraDoCliente): string {
  switch (r.regra) {
    case "sem":
      return "sem perda e refugo";
    case "percentual":
      return `+${formatar(r.percentual)}%${r.fixoM > 0 ? ` + ${formatar(r.fixoM)} pç` : ""}`;
    case "faixas":
      return `por faixa (${r.faixas.length} faixas, de ${formatar(Math.max(...r.faixas.map((f) => f.percentual)))}% a ${formatar(Math.min(...r.faixas.map((f) => f.percentual)))}%)`;
    default:
      return `padrão: ${formatar(REGRA_PADRAO.fixoM)} pç + ${formatar(REGRA_PADRAO.percentual)}%`;
  }
}

export function textoDeFaixas(faixas: Faixa[]): string {
  return normalizarFaixas(faixas)
    .map((f) => `${f.ateM === null ? "acima" : `até ${formatar(f.ateM)}`}: ${formatar(f.percentual)}%`)
    .join("\n");
}

export function faixasDeTexto(texto: string): Faixa[] {
  const fora: Faixa[] = [];
  for (const bruto of texto.split(/\r?\n/)) {
    const linha = bruto.trim().toLowerCase();
    if (!linha) continue;
    const numeros = [...linha.replace(/\./g, "").matchAll(/\d+(?:,\d+)?/g)].map((m) => Number(m[0].replace(",", ".")));
    const acima = /acima/.test(linha);
    if (acima && numeros.length >= 1) {
      fora.push({ ateM: null, percentual: numeros[numeros.length - 1] });
    } else if (numeros.length >= 2) {

      const tetos = numeros.slice(0, -1);
      fora.push({ ateM: Math.max(...tetos), percentual: numeros[numeros.length - 1] });
    }
  }
  return normalizarFaixas(fora);
}
