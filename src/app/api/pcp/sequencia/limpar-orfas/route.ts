import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { autorizarCron } from "@/lib/integracoes/autorizarCron";
import { clienteDeServico, empresaUnica } from "@/lib/supabase/admin";
import { estadoDasOps } from "@/lib/pcp/estadoDasOps";
import {
  CHAVE_DA_ULTIMA_LIMPEZA,
  CONCLUIDA_FORA_DO_TXT,
  chavesDe,
  decidirOpsForaDoTxt,
  diasAntes,
  fotoDoCorte,
  fotosDeComparacao,
  guardaDaProgramacao,
  separarCandidatas,
  type LinhaDaFila,
  type MaquinaDaFoto,
  type UltimaLimpeza,
} from "@/lib/pcp/limparOrfas";

export const maxDuration = 120;

const SEM_CACHE = { "Cache-Control": "no-store, no-cache, must-revalidate" } as const;
const LOTE_UPDATE = 400;

const DIAS_DE_FOTOS = 40;
const ABERTAS = ["sequenciada", "nova"];

async function todas<T>(
  pagina: (de: number, ate: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>
): Promise<T[] | string> {
  const saida: T[] = [];
  for (let de = 0; ; de += 1000) {
    const r = await pagina(de, de + 999);
    if (r.error) return r.error.message;
    saida.push(...((r.data ?? []) as T[]));
    if ((r.data ?? []).length < 1000) break;
  }
  return saida;
}

type Contagem = Omit<UltimaLimpeza, "passadaEm">;

const vazia = (pulada: string | null, avisos: string[] = []): Contagem => ({
  pulada,
  porTxt: 0,
  porErp: 0,
  foraDoTxt: 0,
  aguardando: 0,
  foraDoAlcance: 0,
  fonte: null,
  avisos,
});

async function concluir(
  servico: SupabaseClient,
  empresaId: string,
  linhas: LinhaDaFila[],
  porQuem: string,
  agoraIso: string
): Promise<{ feitas: number; aviso: string | null; recusado: boolean }> {
  const ids = linhas.map((l) => l.id);
  let feitas = 0;
  let esperadas = 0;
  for (let i = 0; i < ids.length; i += LOTE_UPDATE) {
    const lote = ids.slice(i, i + LOTE_UPDATE);
    const u = await servico
      .from("sequencia_pcp")
      .update({ estado: "concluida", concluida_em: agoraIso, concluida_por: porQuem })
      .eq("empresa_id", empresaId)
      .in("id", lote)
      .in("estado", ABERTAS)
      .select("id");
    if (u.error) {

      const recusado = u.error.code === "23514";
      return {
        feitas,
        recusado,
        aviso: recusado
          ? `o banco ainda não aceita "${porQuem}" como quem concluiu (falta a migração do check de concluida_por): ${ids.length - feitas} etapa(s) ficaram na fila`
          : `não concluí as etapas "${porQuem}": ${u.error.message}`,
      };
    }
    feitas += (u.data ?? []).length;
    esperadas += lote.length;
  }
  return {
    feitas,
    recusado: false,
    aviso:
      feitas === esperadas
        ? null
        : `"${porQuem}": esperava concluir ${esperadas} e o banco mudou ${feitas} (as outras já tinham saído da fila, provavelmente por uma importação no meio)`,
  };
}

async function limpar(servico: SupabaseClient, empresaId: string, agora: number): Promise<Contagem> {
  const hoje = new Date(agora).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });

  const prog = await todas<{ centro: string; itens: unknown; importado_em: string | null }>((de, ate) =>
    servico.from("programacao_pcp").select("centro, itens, importado_em").eq("empresa_id", empresaId).order("centro").range(de, ate)
  );
  if (typeof prog === "string") return vazia(`não consegui ler a programação: ${prog}`);
  const atual: MaquinaDaFoto[] = prog.map((p) => ({ centro: String(p.centro), itens: p.itens }));
  const importadoEm = prog.reduce((mx, p) => (String(p.importado_em ?? "") > mx ? String(p.importado_em) : mx), "") || null;

  const fotos = await todas<{ referencia: string; importado_em: string | null }>((de, ate) =>
    servico
      .from("programacao_snapshot")
      .select("referencia, importado_em")
      .eq("empresa_id", empresaId)
      .gte("referencia", diasAntes(hoje, DIAS_DE_FOTOS))
      .order("referencia")
      .order("centro")
      .range(de, ate)
  );
  if (typeof fotos === "string") return vazia(`não consegui ler as fotos da programação: ${fotos}`);
  const { anterior } = fotosDeComparacao(
    fotos.map((f) => ({ referencia: String(f.referencia), importadoEm: f.importado_em })),
    importadoEm
  );
  let maquinasAnteriores: MaquinaDaFoto[] = [];
  if (anterior) {
    const r = await todas<{ centro: string; itens: unknown }>((de, ate) =>
      servico.from("programacao_snapshot").select("centro, itens").eq("empresa_id", empresaId).eq("referencia", anterior).order("centro").range(de, ate)
    );
    if (typeof r === "string") return vazia(`não consegui ler a foto anterior da programação: ${r}`);
    maquinasAnteriores = r.map((m) => ({ centro: String(m.centro), itens: m.itens }));
  }

  const guarda = guardaDaProgramacao({
    atual,
    importadoEm,
    anterior: anterior ? { referencia: anterior, maquinas: maquinasAnteriores } : null,
    agora,
  });
  if (!guarda.ok) return vazia(guarda.motivo);
  const avisos = guarda.maquinasDeFora.map((m) => `${m.centro} ficou de fora da limpeza: ${m.motivo}`);

  const fila = await todas<{ id: string; op: string; seq: number | string; centro: string }>((de, ate) =>
    servico
      .from("sequencia_pcp")
      .select("id, op, seq, centro")
      .eq("empresa_id", empresaId)
      .in("estado", ABERTAS)
      .order("id")
      .range(de, ate)
  );
  if (typeof fila === "string") return vazia(`não consegui ler a fila: ${fila}`, avisos);
  const candidatas = separarCandidatas(
    atual,
    fila.map((l) => ({ id: String(l.id), op: String(l.op), seq: l.seq, centro: String(l.centro) })),
    guarda.maquinasDeFora.map((m) => m.centro)
  );

  let vistas: Set<string> | null = null;
  const corte = fotoDoCorte(fotos.map((f) => String(f.referencia)), hoje);
  if (corte && candidatas.opForaDoTxt.length > 0) {
    const r = await todas<{ centro: string; itens: unknown }>((de, ate) =>
      servico
        .from("programacao_snapshot")
        .select("centro, itens")
        .eq("empresa_id", empresaId)
        .gte("referencia", corte)
        .order("referencia")
        .order("centro")
        .range(de, ate)
    );
    if (typeof r === "string") avisos.push(`a regra dos dias não rodou: não consegui ler as fotos (${r})`);
    else vistas = chavesDe(r.map((m) => ({ centro: String(m.centro), itens: m.itens })));
  } else if (!corte && candidatas.opForaDoTxt.length > 0) {
    avisos.push("a regra dos dias não rodou: não há foto da programação tão antiga");
  }

  let mapa: Map<string, string> | null = null;
  let fonte: Contagem["fonte"] = null;
  if (candidatas.opForaDoTxt.length > 0) {
    const est = await estadoDasOps(servico, empresaId, candidatas.opForaDoTxt.map((l) => l.op), agora);
    if (est.fonte) {
      mapa = est.mapa;
      fonte = est.fonte;
      if (est.fonte === "retrato") avisos.push(`o ERP não respondeu ao vivo (${est.semErp}); valeu o retrato guardado`);
    } else {
      avisos.push(est.motivo);
    }
  }
  const decisao = decidirOpsForaDoTxt(candidatas.opForaDoTxt, mapa, vistas);

  const agoraIso = new Date(agora).toISOString();
  const txt = await concluir(servico, empresaId, candidatas.porTxt, "txt", agoraIso);
  const erp = await concluir(servico, empresaId, decisao.porErp, "erp", agoraIso);
  const fora = await concluir(servico, empresaId, decisao.foraDoTxt, CONCLUIDA_FORA_DO_TXT, agoraIso);
  for (const a of [txt.aviso, erp.aviso, fora.aviso]) if (a) avisos.push(a);

  return {
    pulada: null,
    porTxt: txt.feitas,
    porErp: erp.feitas,
    foraDoTxt: fora.feitas,

    aguardando: decisao.aguardando.length + (fora.recusado ? decisao.foraDoTxt.length - fora.feitas : 0),
    foraDoAlcance: candidatas.foraDoAlcance,
    fonte,
    avisos,
  };
}

export async function POST(req: Request) {
  const porteiro = autorizarCron(req);
  if (!porteiro.ok) return porteiro.resposta;
  const servico = clienteDeServico();
  if (!servico) return NextResponse.json({ ok: false, mensagem: "sem a chave de serviço" }, { status: 503, headers: SEM_CACHE });
  const empresa = await empresaUnica(servico);
  if (!empresa.id) return NextResponse.json({ ok: false, mensagem: empresa.erro }, { status: 200, headers: SEM_CACHE });

  const agora = Date.now();
  const contagem = await limpar(servico, empresa.id, agora);
  const carimbo: UltimaLimpeza = { passadaEm: new Date(agora).toISOString(), ...contagem };

  const c = await servico
    .from("cache_consulta")
    .upsert(
      { empresa_id: empresa.id, chave: CHAVE_DA_ULTIMA_LIMPEZA, dado: JSON.stringify(carimbo), gravado_em: carimbo.passadaEm },
      { onConflict: "empresa_id,chave" }
    )
    .select("chave");
  if (c.error || (c.data ?? []).length === 0) {
    carimbo.avisos.push(`o carimbo da limpeza não foi gravado: ${c.error?.message ?? "o banco não devolveu a linha"}`);
  }

  return NextResponse.json({ ok: true, ...carimbo }, { headers: SEM_CACHE });
}
