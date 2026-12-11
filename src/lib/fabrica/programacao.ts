import type { SupabaseClient } from "@supabase/supabase-js";
import type { ItemProgramacao } from "@/lib/pcp/parse";
import type { RoteiroEscolhido } from "@/lib/pcp/roteiroDoItem";
import { HORAS_ATRAS_DO_UTC, ITENS, LINHAS, ehDiaDeTrabalho, hojeLocal, msDoDia, type OpSimulada, type Simulacao } from "./modelo";
import { EMPRESA_DEMO, simulacaoAtual } from "./servidor";

const MIN = 60_000;
const DIAS_DE_HISTORICO = 60;
const VALIDADE_MS = 30 * MIN;

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
function ddmmHora(msLocal: number): string {
  const d = new Date(msLocal).toISOString();
  return `${ddmm(d.slice(0, 10))} ${d.slice(11, 16)}`;
}

function minutosDaOp(op: OpSimulada): number {
  const velocidade = op.item.familia.padrao * op.linha.fator * 0.72;
  return Math.max(30, Math.round(op.pecasLinha / Math.max(1, velocidade)));
}

export function programacaoNoInstante(sim: Simulacao, msLocal: number) {
  return LINHAS.map((linha) => {
    const abertas = sim.ops
      .filter((o) => o.linha.recurso === linha.recurso && msDoDia(o.liberada) <= msLocal && (o.fimLinha === null || o.fimLinha > msLocal))
      .sort((a, b) => (a.inicioLinha ?? Infinity) - (b.inicioLinha ?? Infinity) || a.op - b.op);
    let cursor = msLocal;
    const itens: ItemProgramacao[] = abertas.map((o, i) => {
      const inicio = o.inicioLinha !== null && o.inicioLinha <= msLocal ? o.inicioLinha : cursor;
      const fim = Math.max(inicio + minutosDaOp(o) * MIN, cursor + 20 * MIN);
      cursor = fim;
      return {
        cliente: o.cliente,
        op: String(o.op),
        seq: String((i + 1) * 10),
        dtTermino: ddmm(o.prazo),
        item: o.item.descricao.slice(0, 35).trimEnd(),
        ferramenta: String(o.item.matriz),
        referencia: o.item.cor,
        qtdPrev: o.qtdOrdem,
        erpInicio: ddmmHora(inicio),
        erpFim: ddmmHora(fim),
      };
    });
    return { centro: linha.centro, descricao: linha.nome, itens };
  });
}

let sincronizadoEm = 0;

export async function sincronizarProgramacao(sb: SupabaseClient, forcar = false): Promise<void> {
  if (!forcar && Date.now() - sincronizadoEm < VALIDADE_MS) return;
  sincronizadoEm = Date.now();
  const sim = await simulacaoAtual();
  const agoraIso = new Date().toISOString();
  const agoraLocal = Date.now() - HORAS_ATRAS_DO_UTC * 3_600_000;

  const atual = programacaoNoInstante(sim, agoraLocal).map((m) => ({
    empresa_id: EMPRESA_DEMO,
    ...m,
    importado_em: agoraIso,
    publicado_em: agoraIso,
  }));
  await sb.from("programacao_pcp").upsert(atual, { onConflict: "empresa_id,centro" });
  await sb.from("erp_item_custo").upsert(
    ITENS.map((i) => ({ empresa_id: EMPRESA_DEMO, item: i.codigo, descricao: i.descricao, unidade: "M", grupo: "70", familia: i.familia.nome })),
    { onConflict: "empresa_id,item" }
  );
  await sb.from("parametros_maquina").upsert(
    LINHAS.map((l) => ({
      empresa_id: EMPRESA_DEMO,
      centro: l.centro,
      descricao: l.nome,
      velocidade: Math.round(16 * l.fator),
      setup_min: 20,
      parada_min: 30,
      hora_inicio: "05:00",
      jornada_horas: 17.5,
      intervalo_min: 60,
    })),
    { onConflict: "empresa_id,centro", ignoreDuplicates: true }
  );
  await sb.from("gestao_meta_tempo").upsert(
    LINHAS.map((l) => ({
      empresa_id: EMPRESA_DEMO,
      maquina: l.nome,
      velocidade_m_min: Math.round(16 * l.fator * 1.05 * 10) / 10,
      setup_op_min: 15,
      troca_matriz_min: 25,
      outras: [],
      modo_velocidade: "maquina",
    })),
    { onConflict: "empresa_id,maquina", ignoreDuplicates: true }
  );

  const { data: feitos } = await sb
    .from("programacao_snapshot")
    .select("referencia")
    .eq("empresa_id", EMPRESA_DEMO)
    .gte("referencia", new Date(Date.now() - DIAS_DE_HISTORICO * 86_400_000).toISOString().slice(0, 10));
  const jaTem = new Set((feitos ?? []).map((f) => String(f.referencia)));
  const hoje = hojeLocal();
  const linhas: Record<string, unknown>[] = [];
  for (let d = DIAS_DE_HISTORICO; d >= 0; d--) {
    const iso = new Date(msDoDia(hoje) - d * 86_400_000).toISOString().slice(0, 10);
    if (!ehDiaDeTrabalho(iso) || jaTem.has(iso)) continue;
    const instante = msDoDia(iso) + 5 * 3_600_000;
    for (const m of programacaoNoInstante(sim, instante)) {
      linhas.push({
        empresa_id: EMPRESA_DEMO,
        referencia: iso,
        ...m,
        gerado_em: new Date(instante + HORAS_ATRAS_DO_UTC * 3_600_000).toISOString(),
        importado_em: agoraIso,
      });
    }
  }
  for (let i = 0; i < linhas.length; i += 40) {
    await sb.from("programacao_snapshot").upsert(linhas.slice(i, i + 40), { onConflict: "empresa_id,referencia,centro" });
  }
}

export async function roteiroDaFabrica(descricao: string): Promise<RoteiroEscolhido | null> {
  const d = descricao.trim().toUpperCase();
  const item = ITENS.find((i) => i.descricao.toUpperCase() === d);
  if (!item) return null;
  const sim = await simulacaoAtual();
  const votos = new Map<string, number>();
  for (const o of sim.ops) if (o.item.familia.nome === item.familia.nome) votos.set(o.linha.centro, (votos.get(o.linha.centro) ?? 0) + 1);
  const centro = [...votos].sort((a, b) => b[1] - a[1])[0]?.[0] ?? LINHAS[0].centro;
  const linha = LINHAS.find((l) => l.centro === centro) ?? LINHAS[0];
  return {
    fonte: "familia",
    etapas: [{ seq: 10, centro: linha.centro, maquina: linha.nome, ferramenta: String(item.matriz) }],
    origem: [],
    frase: `Roteiro da família ${item.familia.nome} no cadastro da fábrica: passa pela ${linha.nome}, onde a família mais rodou.`,
    foraDaConta: [],
  };
}
