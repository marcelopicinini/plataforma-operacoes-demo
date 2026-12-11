import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { conferirEscrita } from "@/lib/supabase/erros";
import { explicacaoSemRetrato, type MarcadorDaColeta } from "./semRetrato";
import { empacotar, lerDadoGuardado } from "./compressao";
import { lembrarRetrato, lerRetratoDaTabela, mesmaData, renovarDataNaMemoria } from "./memoriaDeRetratos";

const TABELA = "cache_consulta";

export type DoCache<T> = {
  dado: T;

  gravadoEm: string;

  daTabela: boolean;

  vencido: boolean;

  atualizando: boolean;

  atualizacaoFalhou: boolean;

  falhaAtual?: T;

  deChaveIrma?: string;

  aviso?: string;

  aguardandoColeta?: boolean;
};

export const JANELA_DE_ATUALIZACAO_MS = 2 * 60 * 1000;

export const VALIDADES_ATE_SERVIR_VENCIDO = 6;

export function naVercel(): boolean {
  return false;
}

export const MOTIVO_DA_VERCEL =
  "o ERP simulado não respondeu";

export const familiaDaVersao = (chave: string): string => chave.replace(/v\d+$/, "");

export const irmaComListas =
  (...campos: string[]) =>
  (dado: unknown): boolean => {
    if (!dado || typeof dado !== "object") return false;
    const d = dado as Record<string, unknown>;
    return d.ok !== false && campos.every((c) => Array.isArray(d[c]));
  };

export const hashDoRetrato = (texto: string): string => createHash("sha256").update(texto).digest("base64url");

export const chaveDoHash = (chave: string) => `hash.${chave}`;

export function chavesSubstituidas(
  chave: string,
  existentes: string[],
  familiaExclusiva?: string
): string[] {
  const alvos = new Set<string>();
  const m = /^(.*)\.v(\d+)$/.exec(chave);
  for (const outra of existentes) {
    if (outra === chave || CHAVES_PERMANENTES.includes(outra)) continue;
    if (outra.endsWith(".atualizando")) continue;
    if (m) {
      const mo = /^(.*)\.v(\d+)$/.exec(outra);
      if (mo && mo[1] === m[1] && Number(mo[2]) < Number(m[2])) alvos.add(outra);
    }
    if (familiaExclusiva && outra.startsWith(familiaExclusiva) && !chave.startsWith(outra + ".")) alvos.add(outra);
  }
  const comVizinhas = new Set<string>();
  for (const a of alvos) {
    comVizinhas.add(a);
    comVizinhas.add(`${a}.atualizando`);
    comVizinhas.add(chaveDoHash(a));
  }
  return [...comVizinhas].sort();
}

export async function comCache<T>(
  servico: SupabaseClient,
  opcoes: {
    empresaId: string;
    chave: string;
    validadeMs: number;
    recalcular?: boolean;

    guardarSe?: (dado: T, anterior: T | null) => boolean;

    servirVencido?: boolean;

    familiaDaChave?: string;

    aceitarIrma?: (dado: unknown) => boolean;

    apagarIrmasAoGravar?: boolean;

    minimoServirVencidoMs?: number;

    emSegundoPlano?: (tarefa: () => Promise<void>) => void;

    calculaNaVercel?: boolean;

    semRetrato?: (mensagem: string) => T;

    anteriorSoSentinela?: boolean;
  },

  calcular: (anterior: T | null) => Promise<T>
): Promise<DoCache<T>> {
  const {
    empresaId,
    chave,
    validadeMs,
    recalcular = false,
    guardarSe,
    servirVencido = false,
    familiaDaChave,
    aceitarIrma,
    apagarIrmasAoGravar = false,
    minimoServirVencidoMs = 0,
    emSegundoPlano,
    calculaNaVercel = false,
    semRetrato,
    anteriorSoSentinela = false,
  } = opcoes;
  const semNovidade = { vencido: false, atualizando: false, atualizacaoFalhou: false } as const;
  const soServeOGuardado = naVercel() && !calculaNaVercel;

  const guardarSeUsaAnterior = (guardarSe?.length ?? 0) > 1;

  const anteriorLeve = anteriorSoSentinela && !guardarSeUsaAnterior;
  const precisaDoAnterior = (calcular.length > 0 && !anteriorLeve) || guardarSeUsaAnterior;
  const soCarimbo = recalcular && !precisaDoAnterior && !soServeOGuardado;

  const lerLinha = async (
    qual: string,
    colunas: "dado, gravado_em" | "gravado_em" = "dado, gravado_em"
  ): Promise<{ dado?: string; gravado_em: string } | null> => {
    try {
      const r = await servico
        .from(TABELA)
        .select(colunas)
        .eq("empresa_id", empresaId)
        .eq("chave", qual)
        .maybeSingle();
      const linha = r.data as { dado?: string; gravado_em: string } | null;
      return !r.error && linha ? linha : null;
    } catch {

      return null;
    }
  };

  const lerIrma = async (prefixo: string): Promise<{ dado: T; gravadoEm: string; chave: string } | null> => {
    try {
      const r = await servico
        .from(TABELA)
        .select("chave, gravado_em")
        .eq("empresa_id", empresaId)
        .like("chave", `${prefixo}%`)
        .order("gravado_em", { ascending: false })
        .limit(20);
      if (r.error || !r.data) return null;

      const candidatas = (r.data as { chave: string; gravado_em: string }[]).filter(
        (l) => l.chave.startsWith(prefixo) && !l.chave.endsWith(".atualizando") && l.chave !== chave
      );
      for (const c of candidatas.slice(0, 4)) {
        const linha = await lerRetratoDaTabela(servico, empresaId, c.chave);
        if (typeof linha?.texto !== "string") continue;
        try {
          const dado = JSON.parse(linha.texto) as T;
          if (aceitarIrma && !aceitarIrma(dado)) continue;
          return { dado, gravadoEm: linha.gravadoEm, chave: c.chave };
        } catch {
          continue;
        }
      }
      return null;
    } catch {
      return null;
    }
  };

  const idadeDe = (gravadoEm: string): number => Date.now() - Date.parse(gravadoEm);

  let guardado: { dado: T; gravadoEm: string } | null = null;

  let deChaveIrma: string | undefined;

  let carimbo: string | null = null;

  let textoGuardado: string | null = null;
  let carregado = false;

  const carregarGuardado = async () => {
    if (carregado) return;
    carregado = true;

    const linha = await lerRetratoDaTabela(servico, empresaId, chave, { conferir: !soServeOGuardado });
    if (linha) carimbo = linha.gravadoEm;
    if (typeof linha?.texto === "string") {
      try {
        guardado = { dado: JSON.parse(linha.texto) as T, gravadoEm: linha.gravadoEm };
        textoGuardado = linha.texto;
      } catch {
        guardado = null;
      }
    }

    if (!guardado && familiaDaChave) {
      const irma = await lerIrma(familiaDaChave);
      if (irma) {
        guardado = { dado: irma.dado, gravadoEm: irma.gravadoEm };
        deChaveIrma = irma.chave;
      }
    }
  };

  let hashLido: Promise<{ h: string; em: string; s?: unknown } | null> | null = null;
  const lerHash = (): Promise<{ h: string; em: string; s?: unknown } | null> => {
    hashLido ??= (async () => {
      const l = await lerLinha(chaveDoHash(chave));
      if (typeof l?.dado !== "string") return null;
      try {
        const v = lerDadoGuardado<{ h?: unknown; em?: unknown; s?: unknown }>(l.dado);
        return typeof v.h === "string" && typeof v.em === "string" ? { h: v.h, em: v.em, s: v.s } : null;
      } catch {
        return null;
      }
    })();
    return hashLido;
  };

  let anteriorDoHash: T | null = null;

  if (soCarimbo) {
    carimbo = (await lerLinha(chave, "gravado_em"))?.gravado_em ?? null;
    if (anteriorLeve && carimbo) {

      const h = await lerHash();
      if (h && h.s !== undefined && mesmaData(h.em, carimbo)) anteriorDoHash = { sentinela: h.s } as unknown as T;
      else await carregarGuardado();
    }
  } else {
    await carregarGuardado();
  }

  const lido = guardado as { dado: T; gravadoEm: string } | null;
  if (lido && !recalcular) {
    const idade = idadeDe(lido.gravadoEm);
    if (Number.isFinite(idade) && idade >= 0 && idade < validadeMs) {
      return { dado: lido.dado, gravadoEm: lido.gravadoEm, daTabela: true, ...semNovidade };
    }
  }

  const janelaDoVencido = Math.max(validadeMs * VALIDADES_ATE_SERVIR_VENCIDO, minimoServirVencidoMs);

  if (soServeOGuardado) {
    if (guardado) {
      const g = guardado as { dado: T; gravadoEm: string };
      const idade = idadeDe(g.gravadoEm);
      const dentro = !recalcular && Number.isFinite(idade) && idade < janelaDoVencido;
      return {
        dado: g.dado,
        gravadoEm: g.gravadoEm,
        daTabela: true,
        vencido: !(Number.isFinite(idade) && idade < validadeMs),
        atualizando: false,
        atualizacaoFalhou: !dentro,
        aviso: dentro ? undefined : MOTIVO_DA_VERCEL,
        deChaveIrma,
      };
    }
    const falha = semRetrato ? semRetrato(MOTIVO_DA_VERCEL) : ({ ok: false, mensagem: MOTIVO_DA_VERCEL } as unknown as T);
    const explicado = await explicarSemRetrato(servico, empresaId, chave, falha);
    return { dado: explicado, gravadoEm: new Date().toISOString(), daTabela: false, ...semNovidade, aguardandoColeta: true };
  }

  const gravarHash = async (h: string, em: string, s?: unknown) => {
    try {
      const valor = anteriorSoSentinela && s !== undefined ? { h, em, s } : { h, em };
      await servico
        .from(TABELA)
        .upsert({ empresa_id: empresaId, chave: chaveDoHash(chave), dado: JSON.stringify(valor), gravado_em: em }, { onConflict: "empresa_id,chave" })
        .select("chave");
    } catch {

    }
  };

  const apagarSubstituidas = async () => {
    const m = /^(.*)\.v(\d+)$/.exec(chave);
    const prefixos = [m ? `${m[1]}.v` : null, apagarIrmasAoGravar && familiaDaChave ? familiaDaChave : null].filter(
      (p): p is string => Boolean(p)
    );
    if (!prefixos.length) return;
    try {
      const existentes: string[] = [];
      for (const p of prefixos) {
        const r = await servico.from(TABELA).select("chave").eq("empresa_id", empresaId).like("chave", `${p}%`).limit(200);
        if (r.error || !Array.isArray(r.data)) continue;
        for (const l of r.data as { chave: string }[]) if (l.chave.startsWith(p)) existentes.push(l.chave);
      }
      const alvos = chavesSubstituidas(chave, existentes, apagarIrmasAoGravar ? familiaDaChave : undefined);
      if (!alvos.length) return;
      const r = await servico.from(TABELA).delete().eq("empresa_id", empresaId).in("chave", alvos).select("chave");
      const problema = conferirEscrita(r, "apagar as versões substituídas do cache");
      const apagadas = ((r.data as { chave: string }[] | null) ?? []).map((a) => a.chave);
      if (apagadas.length) console.log(`[cache] ${chave} substituiu: ${apagadas.join(", ")}`);
      else if (problema && r.error) console.warn(`[cache] ${problema}`);
    } catch {

    }
  };

  const gravarRetrato = async (texto: string, gravadoEm: string, sentinela?: unknown): Promise<string | null> => {
    const hash = hashDoRetrato(texto);
    const existia = carimbo !== null;
    let igual = false;
    if (existia) {
      if (textoGuardado !== null) igual = textoGuardado === texto;
      else {
        const h = await lerHash();

        igual = h !== null && h.h === hash && mesmaData(h.em, carimbo);
      }
    }
    if (igual) {
      try {
        const r = await servico
          .from(TABELA)
          .update({ gravado_em: gravadoEm })
          .eq("empresa_id", empresaId)
          .eq("chave", chave)
          .select("chave");
        if (!conferirEscrita(r, "renovar a data do retrato")) {
          carimbo = gravadoEm;
          renovarDataNaMemoria(servico, empresaId, chave, gravadoEm);
          await gravarHash(hash, gravadoEm, sentinela);
          return null;
        }
      } catch {

      }
    }
    let problema: string | null;
    try {
      const r = await servico
        .from(TABELA)

        .upsert({ empresa_id: empresaId, chave, dado: empacotar(texto), gravado_em: gravadoEm }, { onConflict: "empresa_id,chave" })
        .select("chave");
      problema = conferirEscrita(r, "guardar o retrato");
    } catch (e) {
      problema = `não deu para guardar o retrato: ${e instanceof Error ? e.message : String(e)}`;
    }
    if (problema) {
      console.warn(`[cache] ${chave}: ${problema}`);
      return problema;
    }
    carimbo = gravadoEm;
    lembrarRetrato(servico, empresaId, chave, texto, gravadoEm, hash);
    await gravarHash(hash, gravadoEm, sentinela);
    if (!existia) await apagarSubstituidas();
    await varrerAbandonadas(servico, empresaId);
    return null;
  };

  const recalcularAgora = async (): Promise<{ dado: T; gravadoEm: string; aceito: boolean; erroAoGuardar: string | null }> => {

    const anterior = deChaveIrma ? null : ((guardado as { dado: T } | null)?.dado ?? anteriorDoHash);
    const dado = await calcular(anterior);
    const gravadoEm = new Date().toISOString();
    if (guardarSe && !guardarSe(dado, anterior)) return { dado, gravadoEm, aceito: false, erroAoGuardar: null };
    const erroAoGuardar = await gravarRetrato(JSON.stringify(dado), gravadoEm, (dado as { sentinela?: unknown } | null)?.sentinela);
    return { dado, gravadoEm, aceito: true, erroAoGuardar };
  };

  if (servirVencido && guardado && !recalcular) {
    const g = guardado as { dado: T; gravadoEm: string };
    const idade = idadeDe(g.gravadoEm);
    const aindaServe = Number.isFinite(idade) && idade < janelaDoVencido;
    if (aindaServe) {

      const marcador = `${chave}.atualizando`;
      const emCurso = await lerLinha(marcador);
      const jaAtualizando = emCurso !== null && idadeDe(emCurso.gravado_em) < JANELA_DE_ATUALIZACAO_MS;
      if (!jaAtualizando) {
        try {
          await servico
            .from(TABELA)
            .upsert({ empresa_id: empresaId, chave: marcador, dado: '"em curso"', gravado_em: new Date().toISOString() }, { onConflict: "empresa_id,chave" });
        } catch {

        }
        const tarefa = async () => {
          try {
            await recalcularAgora();
          } catch {

          }
        };
        if (emSegundoPlano) emSegundoPlano(tarefa);
        else void tarefa();
      }
      return {
        dado: g.dado,
        gravadoEm: g.gravadoEm,
        daTabela: true,
        vencido: true,
        atualizando: true,
        atualizacaoFalhou: false,
        deChaveIrma,
      };
    }
  }

  const oGuardado = (extra: { falhaAtual?: T; aviso?: string }): DoCache<T> | null => {
    const g = guardado as { dado: T; gravadoEm: string } | null;
    if (!g) return null;
    return { dado: g.dado, gravadoEm: g.gravadoEm, daTabela: true, vencido: true, atualizando: false, atualizacaoFalhou: true, deChaveIrma, ...extra };
  };

  let resultado: Awaited<ReturnType<typeof recalcularAgora>>;
  try {
    resultado = await recalcularAgora();
  } catch (e) {

    await carregarGuardado();
    const r = oGuardado({});
    if (r) return r;
    throw e;
  }
  if (!resultado.aceito) {

    await carregarGuardado();
    const r = oGuardado({ falhaAtual: resultado.dado });
    if (r) return r;

    return { dado: resultado.dado, gravadoEm: resultado.gravadoEm, daTabela: false, ...semNovidade };
  }
  if (resultado.erroAoGuardar) {

    await carregarGuardado();
    const aviso = `a leitura do ERP foi feita, mas não foi guardada (${resultado.erroAoGuardar})`;
    const r = oGuardado({ aviso });
    if (r) return { ...r, vencido: !(idadeDe(r.gravadoEm) < validadeMs) };
    return { dado: resultado.dado, gravadoEm: resultado.gravadoEm, daTabela: false, ...semNovidade, aviso };
  }

  return { dado: resultado.dado, gravadoEm: resultado.gravadoEm, daTabela: false, ...semNovidade };
}

const marcadorSemRetrato = (chave: string) => `semRetrato.${chave}`;

async function explicarSemRetrato<T>(servico: SupabaseClient, empresaId: string, chave: string, dado: T): Promise<T> {
  const d = dado as unknown as { ok?: unknown; mensagem?: unknown };
  if (!d || d.ok !== false || typeof d.mensagem !== "string") return dado;
  try {
    const qual = marcadorSemRetrato(chave);
    const [marca, coleta] = await Promise.all([
      servico.from(TABELA).select("gravado_em").eq("empresa_id", empresaId).eq("chave", qual).maybeSingle(),
      servico.from(TABELA).select("dado, gravado_em").eq("empresa_id", empresaId).eq("chave", "erp.coletor").maybeSingle(),
    ]);
    let desde = (marca.data as { gravado_em?: string } | null)?.gravado_em ?? null;
    if (!desde) {
      desde = new Date().toISOString();
      await servico.from(TABELA).upsert({ empresa_id: empresaId, chave: qual, dado: '"esperando a coleta"', gravado_em: desde }, { onConflict: "empresa_id,chave" });
    }
    let marcador: MarcadorDaColeta | null = null;
    const linha = coleta.data as { dado?: unknown; gravado_em?: string } | null;
    if (linha) {
      const bruto = lerDadoGuardado(linha.dado);
      const b = (bruto ?? {}) as { passadaEm?: string; intervaloMin?: number };
      marcador = { passadaEm: b.passadaEm ?? linha.gravado_em ?? "", intervaloMin: Number(b.intervaloMin) || 30 };
    }
    const { mensagem } = explicacaoSemRetrato(desde, marcador, d.mensagem);
    return { ...(dado as object), mensagem, oQueFazer: undefined } as T;
  } catch {
    return dado;
  }
}

export const LIMPAR_APOS_DIAS = 60;

export const CHAVES_PERMANENTES: readonly string[] = [
  "mes.versao",

  "erp.coletor",

  "pcp.limpezaDaFila",
];

export function versoesMortas(chaves: string[]): string[] {
  const maiorPorFamilia = new Map<string, number>();
  const comVersao: { chave: string; familia: string; versao: number }[] = [];

  for (const chave of chaves) {
    const m = /^(.*)\.v(\d+)$/.exec(chave);
    if (!m) continue;
    const familia = m[1];
    const versao = Number(m[2]);
    if (!Number.isFinite(versao)) continue;
    comVersao.push({ chave, familia, versao });
    const maior = maiorPorFamilia.get(familia);
    if (maior === undefined || versao > maior) maiorPorFamilia.set(familia, versao);
  }

  return comVersao
    .filter((c) => c.versao < (maiorPorFamilia.get(c.familia) ?? c.versao))

    .filter((c) => !CHAVES_PERMANENTES.includes(c.chave))
    .map((c) => c.chave)
    .sort();
}

export async function varrerAbandonadas(
  servico: SupabaseClient,
  empresaId: string
): Promise<number> {
  const corte = new Date(Date.now() - LIMPAR_APOS_DIAS * 24 * 60 * 60 * 1000).toISOString();
  try {
    const r = await servico
      .from(TABELA)
      .delete()
      .eq("empresa_id", empresaId)
      .lt("gravado_em", corte)
      .not("chave", "in", `(${CHAVES_PERMANENTES.map((c) => `"${c}"`).join(",")})`)
      .select("chave");
    const apagadas = (r.data as { chave: string }[] | null) ?? [];
    if (apagadas.length) {
      console.log(
        `[cache] ${apagadas.length} chave(s) abandonada(s) apagada(s): ${apagadas.map((a) => a.chave).join(", ")}`
      );
    }
    return apagadas.length;
  } catch {

    return 0;
  }
}
