export type ParadaMes = {
  tempoTotal?: number;
  qtdeTotal?: number;
  parada?: {
    nomeParada?: string;
    tipoParada?: { nomeTipoParada?: string; cor?: string };
  };
};

export type GrandezaMes = {
  grandeza?: { recurso?: { nomeRecurso?: string; descricao?: string | null } };
  paradas?: ParadaMes[];
};

export type EventoGuardado = {
  recurso: string;
  estado: string;
  duracao_min: number | string | null;
  parada_nome: string | null;
  parada_tipo: string | null;
  ordem?: string | null;
  qtde_boas?: number | string | null;
};

export const MINIMO_PARA_CONTAR_MIN = 2;

export const MINIMO_DIGITOS_OP = 5;

export function ehOrdemReal(ordem: string | null | undefined): boolean {
  const o = (ordem ?? "").trim();
  return o.length >= MINIMO_DIGITOS_OP && /^\d+$/.test(o);
}

export const MAXIMO_M_POR_MIN = 40;

export const MAXIMO_PECAS_POR_LANCAMENTO = 10_000;

export const MINIMO_MIN_PARA_JULGAR = 5;

export function semLancamentosRepetidos<T extends EventoParaRegra & { inicio: string }>(
  eventos: T[]
): T[] {

  const ordem = eventos
    .map((e, i) => ({ e, i }))
    .sort((a, b) => String(a.e.inicio ?? "").localeCompare(String(b.e.inicio ?? "")) || a.i - b.i);

  const vistos = new Set<string>();
  const zerar = new Set<number>();
  for (const { e, i } of ordem) {
    const q = Number(e.qtde_boas ?? 0);
    if (!(q > 0)) continue;
    const ordemOp = String(e.ordem ?? "").trim();
    if (!ehOrdemReal(ordemOp)) continue;
    const chave = `${chaveOp((e.recurso ?? "").trim(), ordemOp)}|${q}`;
    if (vistos.has(chave)) zerar.add(i);
    else vistos.add(chave);
  }

  if (zerar.size === 0) return eventos;
  return eventos.map((e, i) => (zerar.has(i) ? { ...e, qtde_boas: 0 } : e));
}

export const FAIXA_PLAUSIVEL_M_MIN = { de: 5, ate: 17 } as const;

export type VelocidadeDaOp =
  | { ok: true; vel: number; suspeita: boolean }
  | { ok: false; porque: "sem-metro" | "sem-tempo" | "impossivel"; vel: number | null };

export function velocidadeDaOp(pecas: number, minutosProduzindo: number): VelocidadeDaOp {
  if (!(pecas > 0)) return { ok: false, porque: "sem-metro", vel: null };
  if (!(minutosProduzindo >= MINIMO_MIN_PARA_JULGAR)) {

    return {
      ok: false,
      porque: "sem-tempo",
      vel: minutosProduzindo > 0 ? pecas / minutosProduzindo : null,
    };
  }
  const vel = pecas / minutosProduzindo;
  if (vel > MAXIMO_M_POR_MIN) return { ok: false, porque: "impossivel", vel };
  return {
    ok: true,
    vel,
    suspeita: vel < FAIXA_PLAUSIVEL_M_MIN.de || vel > FAIXA_PLAUSIVEL_M_MIN.ate,
  };
}

export function porqueSemVelocidade(porque: "sem-metro" | "sem-tempo" | "impossivel"): string {
  if (porque === "sem-metro") return "nenhum peça lançado nesta OP ainda";
  if (porque === "sem-tempo")
    return (
      `peça lançado sem tempo de produção nesta OP (menos de ${MINIMO_MIN_PARA_JULGAR} min). ` +
      "O material existe; o tempo dele está apontado em outra OP. Conferir o apontamento no MES."
    );
  return (
    `a conta passa de ${MAXIMO_M_POR_MIN} pç/min, que nenhuma destas máquinas faz. ` +
    "É peça de uma OP dividido pelo tempo de outra. Conferir o apontamento no MES."
  );
}

export function pecasPlausiveis(qtde: number): boolean {
  return Number.isFinite(qtde) && qtde > 0 && qtde <= MAXIMO_PECAS_POR_LANCAMENTO;
}

export type EventoParaRegra = {
  recurso: string | null;
  estado: string | null;
  duracao_min: number | string | null;
  ordem?: string | null;
  qtde_boas?: number | string | null;
};

export const chaveOp = (maquina: string, ordem: string) => `${maquina}|${ordem}`;

export function opsImplausiveis(eventos: EventoParaRegra[]): Set<string> {
  const porOp = new Map<string, { minutos: number; pecas: number }>();

  for (const e of eventos) {
    const maquina = (e.recurso ?? "").trim();
    const ordem = (e.ordem ?? "").trim();
    if (!maquina || !ehOrdemReal(ordem)) continue;

    const k = chaveOp(maquina, ordem);
    let o = porOp.get(k);
    if (!o) {
      o = { minutos: 0, pecas: 0 };
      porOp.set(k, o);
    }
    if ((e.estado ?? "").toUpperCase() === "PRODUCAO") {
      const d = Number(e.duracao_min ?? 0);
      if (Number.isFinite(d) && d > 0) o.minutos += d;
    }
    const q = Number(e.qtde_boas ?? 0);
    if (pecasPlausiveis(q)) o.pecas += q;
  }

  const ruins = new Set<string>();
  for (const [k, o] of porOp) {
    if (o.minutos < MINIMO_MIN_PARA_JULGAR || o.pecas <= 0) continue;
    if (o.pecas / o.minutos > MAXIMO_M_POR_MIN) ruins.add(k);
  }
  return ruins;
}

export type Balde = "producao" | "desconexao" | "desconsiderado";

export type Motivo = {
  nome: string;
  tipo: string;
  minutos: number;
  ocorrencias: number;

  media: number;

  minutosPorOp: number;

  ops: number;
  balde: Balde;
};

export type ResumoMaquina = {
  maquina: string;
  descricao: string;
  motivos: Motivo[];
  minutosProducao: number;
  minutosDesconexao: number;
  minutosDesconsiderado: number;

  ocorrenciasProducao: number;

  pecas: number;

  pecasDescartados: number;

  opsApontadas: number;

  ops: number;

  minutosParadaPorOp: number;
};

export function baldeDe(p: ParadaMes): Balde {
  const tipo = (p.parada?.tipoParada?.nomeTipoParada ?? "").toLowerCase();
  const nome = (p.parada?.nomeParada ?? "").toLowerCase();
  const texto = `${tipo} ${nome}`;

  if (texto.includes("desconex")) return "desconexao";

  if (texto.includes("desconsiderado")) return "desconsiderado";

  return "producao";
}

function minutos(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function resumirParadas(dados: GrandezaMes[]): ResumoMaquina[] {
  const resumos: ResumoMaquina[] = [];

  for (const g of dados) {
    const motivos: Motivo[] = (g.paradas ?? []).map((p) => {
      const min = minutos(p.tempoTotal);
      const qtd = Number(p.qtdeTotal ?? 0) || 0;
      return {
        nome: p.parada?.nomeParada?.trim() || "(sem nome)",
        tipo: p.parada?.tipoParada?.nomeTipoParada?.trim() || "",
        minutos: min,
        ocorrencias: qtd,
        media: qtd > 0 ? min / qtd : 0,

        minutosPorOp: 0,
        ops: 0,
        balde: baldeDe(p),
      };
    });

    const doBalde = (b: Balde) =>
      motivos.filter((m) => m.balde === b).reduce((s, m) => s + m.minutos, 0);

    motivos.sort((a, b) => {

      const peso = (m: Motivo) => (m.balde === "producao" ? 0 : m.balde === "desconexao" ? 1 : 2);
      return peso(a) - peso(b) || b.minutos - a.minutos;
    });

    resumos.push({
      maquina: g.grandeza?.recurso?.nomeRecurso ?? "(sem nome)",
      descricao: g.grandeza?.recurso?.descricao?.trim() ?? "",
      motivos,
      minutosProducao: doBalde("producao"),
      minutosDesconexao: doBalde("desconexao"),
      minutosDesconsiderado: doBalde("desconsiderado"),
      ocorrenciasProducao: motivos
        .filter((m) => m.balde === "producao")
        .reduce((s, m) => s + m.ocorrencias, 0),

      pecas: 0,
      pecasDescartados: 0,
      opsApontadas: 0,
      ops: 0,
      minutosParadaPorOp: 0,
    });
  }

  return resumos.sort((a, b) => a.maquina.localeCompare(b.maquina, "pt-BR"));
}

export function resumirEventos(eventos: EventoGuardado[]): ResumoMaquina[] {

  const ruins = opsImplausiveis(eventos);

  type Acumulado = {
    motivos: Map<string, Motivo & { opsDoMotivo: Set<string> }>;
    ops: Set<string>;
    opsApontadas: Set<string>;
    pecas: number;
    pecasDescartados: number;
  };
  const porMaquina = new Map<string, Acumulado>();

  const doMaquina = (nome: string) => {
    if (!porMaquina.has(nome)) {
      porMaquina.set(nome, {
        motivos: new Map(),
        ops: new Set(),
        opsApontadas: new Set(),
        pecas: 0,
        pecasDescartados: 0,
      });
    }
    return porMaquina.get(nome)!;
  };

  for (const e of eventos) {
    const maquina = e.recurso ?? "(sem nome)";
    const acc = doMaquina(maquina);

    const ordem = ehOrdemReal(e.ordem) ? e.ordem!.trim() : null;
    if (ordem) acc.ops.add(ordem);

    const quantidade = Number(e.qtde_boas ?? 0);
    if (quantidade > 0) {
      const opRuim = ordem !== null && ruins.has(chaveOp(maquina, ordem));
      if (!opRuim && pecasPlausiveis(quantidade)) {
        acc.pecas += quantidade;
        if (ordem) acc.opsApontadas.add(ordem);
      } else {
        acc.pecasDescartados += quantidade;
      }
    }

    if ((e.estado ?? "").toUpperCase() !== "PARADA") continue;

    const nome = e.parada_nome?.trim() || "(sem motivo)";
    const tipo = e.parada_tipo?.trim() || "";

    if (!acc.motivos.has(nome)) {
      acc.motivos.set(nome, {
        nome,
        tipo,
        minutos: 0,
        ocorrencias: 0,
        media: 0,
        minutosPorOp: 0,
        ops: 0,
        opsDoMotivo: new Set(),
        balde: baldeDe({ parada: { nomeParada: nome, tipoParada: { nomeTipoParada: tipo } } }),
      });
    }

    const m = acc.motivos.get(nome)!;
    const dur = minutos(e.duracao_min);
    m.minutos += dur;

    if (dur >= MINIMO_PARA_CONTAR_MIN) {
      m.ocorrencias += 1;
      if (ordem) m.opsDoMotivo.add(ordem);
    }
  }

  const resumos: ResumoMaquina[] = [];
  for (const [maquina, acc] of porMaquina) {
    const lista = [...acc.motivos.values()];
    const totalOps = acc.ops.size;

    for (const m of lista) {
      m.media = m.ocorrencias > 0 ? m.minutos / m.ocorrencias : 0;
      m.ops = m.opsDoMotivo.size;
      m.minutosPorOp = totalOps > 0 ? m.minutos / totalOps : 0;
    }

    const doBalde = (b: Balde) =>
      lista.filter((m) => m.balde === b).reduce((s, m) => s + m.minutos, 0);

    lista.sort((a, b) => {
      const peso = (m: Motivo) => (m.balde === "producao" ? 0 : m.balde === "desconexao" ? 1 : 2);
      return peso(a) - peso(b) || b.minutos - a.minutos;
    });

    const minutosProducao = doBalde("producao");

    resumos.push({
      maquina,
      descricao: "",

      motivos: lista.map(({ opsDoMotivo: _, ...m }) => m),
      minutosProducao,
      minutosDesconexao: doBalde("desconexao"),
      minutosDesconsiderado: doBalde("desconsiderado"),
      ocorrenciasProducao: lista
        .filter((m) => m.balde === "producao")
        .reduce((s, m) => s + m.ocorrencias, 0),
      pecas: acc.pecas,
      pecasDescartados: acc.pecasDescartados,
      opsApontadas: acc.opsApontadas.size,
      ops: totalOps,
      minutosParadaPorOp: totalOps > 0 ? minutosProducao / totalOps : 0,
    });
  }

  return resumos.sort((a, b) => a.maquina.localeCompare(b.maquina, "pt-BR"));
}

export function horas(min: number): string {
  if (!Number.isFinite(min) || min <= 0) return "0min";
  const inteiro = Math.round(min);
  const h = Math.floor(inteiro / 60);
  const m = inteiro % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

export function periodo(fim: Date, dias: number): { inicio: string; fim: string } {
  const comeco = new Date(fim);
  comeco.setDate(comeco.getDate() - (dias - 1));
  const dia = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  return { inicio: `${dia(comeco)}T00:00:00`, fim: `${dia(fim)}T23:59:59` };
}
