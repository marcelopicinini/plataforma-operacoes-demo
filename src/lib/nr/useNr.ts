"use client";

import { useCallback, useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import type { LeituraDaApr } from "./importarApr";
import { chaveDaMaquina, maquinaDoBanco, ORIGEM_TELA, type MaquinaDoCronograma } from "./cronograma";
import { juntarEtapas, type EtapaDaPendencia, type TipoDeEtapa } from "./etapas";
import type { AnexoNr, BaseNr, Decisao, Documento, Equipamento, Etapa, EtapaDaProposta, Fornecedor, Historico, Investimento, Local, ObrigacaoLegal, Pendencia, Proposta } from "./tipos";

function momentoDoAnexo(x: Record<string, unknown>): "antes" | "depois" | null {
  if (x.momento === "antes" || x.momento === "depois") return x.momento;
  const m = /^(ANTES|DEPOIS) · /.exec(String(x.nome ?? ""));
  return m ? (m[1].toLowerCase() as "antes" | "depois") : null;
}

const ESPACO = "nr-anexos";

export type CamposDaMaquina = Pick<MaquinaDoCronograma, "nome" | "setor" | "patrimonio" | "tag" | "temApr" | "investimentoRealizado" | "planoDeAcao" | "prazoInicial" | "status"> & { orcamento: MaquinaDoCronograma["orcamento"] };

const SEM_TABELA = new Set(["42P01", "PGRST205"]);
const n = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const s = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const lista = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

const VAZIA: BaseNr = { cronograma: [], cronogramaDisponivel: true, locais: [], fornecedores: [], equipamentos: [], pendencias: [], propostas: [], etapas: [], investimentos: [], obrigacoes: [], documentos: [], historico: [] };

export type MudancaDePendencia = Partial<Pick<Pendencia, "status" | "responsavel" | "prazo" | "proximaEtapa" | "proximaEtapaEm" | "concluidaEm" | "evidenciaUrl" | "observacao" | "valorEstimado" | "origemValor" | "competenciaValor" | "acaoProposta">>;

export type CamposDaProposta = Pick<Proposta, "titulo" | "fornecedorId" | "numero" | "emitidaEm" | "validadeDias" | "valorTotal" | "composicao" | "escopoResumo" | "ressalva" | "equipamentoId" | "referencia" | "bloco">;

export function useNr() {
  const [carregado, setCarregado] = useState(false);
  const [faltaMigracao, setFaltaMigracao] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [base, setBase] = useState<BaseNr>(VAZIA);

  const recarregar = useCallback(async () => {
    const sb = criarClienteNavegador();

    const cr = await sb.from("nr_cronograma").select("*").order("nome");
    const cronogramaDisponivel = !(cr.error && SEM_TABELA.has(cr.error.code));

    const an = await sb.from("nr_anexo").select("*").order("enviado_em");
    const anexosDisponivel = !(an.error && SEM_TABELA.has(an.error.code));

    const ep = await sb.from("nr_pendencia_etapa").select("*");
    const etapasDisponivel = !(ep.error && SEM_TABELA.has(ep.error.code));
    const [lo, fo, eq, pe, pr, vi, et, inv, ob, doc, hi] = await Promise.all([
      sb.from("nr_local").select("*").order("nome"),
      sb.from("nr_fornecedor").select("*").order("nome"),
      sb.from("nr_equipamento").select("*").order("nome"),
      sb.from("nr_pendencia").select("*").order("codigo"),
      sb.from("nr_proposta").select("*").order("codigo"),
      sb.from("nr_proposta_pendencia").select("proposta_id, pendencia_id"),
      sb.from("nr_etapa_proposta").select("*").order("ocorrida_em"),
      sb.from("nr_investimento").select("*").order("bloco"),
      sb.from("nr_obrigacao_legal").select("*").order("prazo"),
      sb.from("nr_documento").select("*").order("documento"),
      sb.from("nr_historico").select("*").order("quando", { ascending: false }).limit(2000),
    ]);
    const todas = [lo, fo, eq, pe, pr, vi, et, inv, ob, doc, hi];
    if (todas.some((r) => r.error && SEM_TABELA.has(r.error.code))) {
      setFaltaMigracao(true);
      setCarregado(true);
      return;
    }
    const falhou = todas.find((r) => r.error);
    if (falhou?.error) {
      setErro(falhou.error.message);
      setCarregado(true);
      return;
    }
    setFaltaMigracao(false);
    type R = Record<string, unknown>;
    const cronograma = cronogramaDisponivel && !cr.error ? ((cr.data ?? []) as R[]).map(maquinaDoBanco) : [];
    const vinculos = new Map<string, string[]>();
    for (const v of (vi.data ?? []) as R[]) vinculos.set(String(v.proposta_id), [...(vinculos.get(String(v.proposta_id)) ?? []), String(v.pendencia_id)]);
    const empresaId = [pe, eq, pr].map((r) => ((r.data ?? []) as R[])[0]?.empresa_id).find((x) => x) ?? null;
    setBase({
      cronograma,
      cronogramaDisponivel,
      anexosDisponivel,
      empresaId: empresaId ? String(empresaId) : null,
      etapasDisponivel,
      etapasDasPendencias: etapasDisponivel && !ep.error ? ((ep.data ?? []) as R[]).map((x): EtapaDaPendencia => ({
        id: String(x.id), pendenciaId: String(x.pendencia_id), tipo: s(x.tipo) as TipoDeEtapa, oQue: String(x.o_que ?? ""), status: (s(x.status) as Pendencia["status"]) ?? "pendente",
        responsavel: s(x.responsavel), prazo: s(x.prazo)?.slice(0, 10) ?? null, horas: n(x.horas), material: n(x.material), valor: n(x.valor),
        concluidaEm: s(x.concluida_em)?.slice(0, 10) ?? null, observacao: s(x.observacao), atualizadoEm: s(x.atualizado_em),
      })) : [],
      anexos: anexosDisponivel && !an.error ? ((an.data ?? []) as R[]).map((x): AnexoNr => ({ id: String(x.id), tabela: s(x.tabela) as AnexoNr["tabela"], registroId: String(x.registro_id), nome: String(x.nome ?? ""), caminho: String(x.caminho), tipo: s(x.tipo), tamanho: n(x.tamanho), enviadoEm: String(x.enviado_em ?? ""), momento: momentoDoAnexo(x) })) : [],
      locais: ((lo.data ?? []) as R[]).map((x): Local => ({ id: String(x.id), codigo: String(x.codigo), nome: String(x.nome ?? ""), tipo: s(x.tipo), areaM2: n(x.area_m2), dominio: (s(x.dominio) as Local["dominio"]) ?? null, observacao: s(x.observacao) })),
      fornecedores: ((fo.data ?? []) as R[]).map((x): Fornecedor => ({ id: String(x.id), codigo: String(x.codigo), nome: String(x.nome ?? ""), responsavelTecnico: s(x.responsavel_tecnico), crea: s(x.crea), formalidadeOk: x.formalidade_ok !== false, observacao: s(x.observacao) })),
      equipamentos: ((eq.data ?? []) as R[]).map((x): Equipamento => ({
        id: String(x.id), chave: String(x.chave), nome: String(x.nome ?? ""), tag: s(x.tag), patrimonio: s(x.patrimonio), setor: s(x.setor), localId: s(x.local_id), grupo: (s(x.grupo) as Equipamento["grupo"]) ?? "maquina_com_apr",
        quantidade: n(x.quantidade) ?? 1, aprEmitidaEm: s(x.apr_emitida_em)?.slice(0, 10) ?? null, secoesNr12NaoAtende: lista(x.secoes_nr12_nao_atende), secoesNr12Parciais: n(x.secoes_nr12_parciais),
        valorMaterial: n(x.valor_material), valorMaoDeObra: n(x.valor_mao_de_obra), valorTotal: n(x.valor_total), categoriaSeguranca: s(x.categoria_seguranca), performanceLevel: s(x.performance_level), normaCategoria: s(x.norma_categoria),
      })),
      pendencias: ((pe.data ?? []) as R[]).map((x): Pendencia => ({
        id: String(x.id), codigo: String(x.codigo), categoria: s(x.categoria) as Pendencia["categoria"], titulo: String(x.titulo ?? ""), descricaoRisco: s(x.descricao_risco), acaoProposta: s(x.acao_proposta),
        equipamentoId: s(x.equipamento_id), localId: s(x.local_id), cenario: s(x.cenario), normas: lista(x.normas), hrn: n(x.hrn), classeRisco: (s(x.classe_risco) as Pendencia["classeRisco"]) ?? null,
        criticidade: (s(x.criticidade) as Pendencia["criticidade"]) ?? null, valorEstimado: n(x.valor_estimado), origemValor: (s(x.origem_valor) as Pendencia["origemValor"]) ?? null, competenciaValor: s(x.competencia_valor)?.slice(0, 10) ?? null,
        alternativaDe: s(x.alternativa_de), status: (s(x.status) as Pendencia["status"]) ?? "pendente", responsavel: s(x.responsavel), areaResponsavel: s(x.area_responsavel), prazo: s(x.prazo)?.slice(0, 10) ?? null,
        proximaEtapa: s(x.proxima_etapa), proximaEtapaEm: s(x.proxima_etapa_em)?.slice(0, 10) ?? null, concluidaEm: s(x.concluida_em)?.slice(0, 10) ?? null, evidenciaUrl: s(x.evidencia_url), fonte: String(x.fonte ?? ""), observacao: s(x.observacao), atualizadoEm: s(x.atualizado_em),
      })),
      propostas: ((pr.data ?? []) as R[]).map((x): Proposta => ({
        id: String(x.id), codigo: String(x.codigo), titulo: String(x.titulo ?? ""), fornecedorId: s(x.fornecedor_id), numero: s(x.numero), emitidaEm: s(x.emitida_em)?.slice(0, 10) ?? null, validadeDias: n(x.validade_dias), venceEm: s(x.vence_em)?.slice(0, 10) ?? null,
        referencia: s(x.referencia), escopoResumo: s(x.escopo_resumo), composicao: s(x.composicao), valorTotal: n(x.valor_total) ?? 0, ressalva: s(x.ressalva), equipamentoId: s(x.equipamento_id), bloco: (s(x.bloco) as Proposta["bloco"]) ?? "maquinas_altura",
        decisao: (s(x.decisao) as Decisao) ?? "pendente", decididoPor: s(x.decidido_por), decididoEm: s(x.decidido_em)?.slice(0, 10) ?? null, motivoDecisao: s(x.motivo_decisao), ordemCompra: s(x.ordem_compra), ordemCompraEm: s(x.ordem_compra_em)?.slice(0, 10) ?? null, ordemCompraValor: n(x.ordem_compra_valor),
        pendenciaIds: vinculos.get(String(x.id)) ?? [],
      })),
      etapas: ((et.data ?? []) as R[]).map((x): EtapaDaProposta => ({ id: String(x.id), propostaId: String(x.proposta_id), etapa: s(x.etapa) as Etapa, ocorridaEm: String(x.ocorrida_em ?? "").slice(0, 10), responsavel: String(x.responsavel ?? ""), cargo: s(x.cargo), parecer: s(x.parecer) })),
      investimentos: ((inv.data ?? []) as R[]).map((x): Investimento => ({ id: String(x.id), serie: s(x.serie) as Investimento["serie"], periodo: String(x.periodo ?? ""), bloco: String(x.bloco ?? ""), competencia: s(x.competencia)?.slice(0, 10) ?? null, descricao: String(x.descricao ?? ""), valor: n(x.valor) ?? 0, fonte: String(x.fonte ?? ""), conciliado: x.conciliado === true, observacao: s(x.observacao) })),
      obrigacoes: ((ob.data ?? []) as R[]).map((x): ObrigacaoLegal => ({ id: String(x.id), codigo: String(x.codigo), norma: String(x.norma ?? ""), dispositivo: String(x.dispositivo ?? ""), descricao: String(x.descricao ?? ""), prazo: s(x.prazo)?.slice(0, 10) ?? null, vigencia: s(x.vigencia), aplicavel: x.aplicavel !== false, status: (s(x.status) as ObrigacaoLegal["status"]) ?? "pendente", observacao: s(x.observacao) })),
      documentos: ((doc.data ?? []) as R[]).map((x): Documento => ({ id: String(x.id), documento: String(x.documento ?? ""), norma: s(x.norma), status: (s(x.status) as Documento["status"]) ?? "pendente", observacao: s(x.observacao) })),
      historico: ((hi.data ?? []) as R[]).map((x): Historico => ({ id: String(x.id), tabela: String(x.tabela), registroId: String(x.registro_id), campo: String(x.campo), de: s(x.de), para: s(x.para), quem: s(x.quem), quando: String(x.quando ?? "") })),
    });
    setErro(null);
    setCarregado(true);
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const mensagemDeErro = (e: { code?: string; message: string }): string => {
    if (e.code === "42501") return "Sem permissão para gravar: a matriz de acesso precisa liberar EDITAR em Conformidade NR (Manutenção).";
    if (e.code === "23514") return "O banco recusou: concluir exige a data de conclusão.";
    if (e.code && SEM_TABELA.has(e.code)) return "Falta rodar a migração supabase/157-conformidade-nr.sql.";
    return e.message;
  };

  async function registrar(sb: ReturnType<typeof criarClienteNavegador>, tabela: string, registroId: string, antes: Record<string, unknown>, depois: Record<string, unknown>, quem: string | null) {
    const linhas = Object.keys(depois)
      .filter((c) => String(antes[c] ?? "") !== String(depois[c] ?? ""))
      .map((c) => ({ tabela, registro_id: registroId, campo: c, de: antes[c] === null || antes[c] === undefined ? null : String(antes[c]), para: depois[c] === null || depois[c] === undefined ? null : String(depois[c]), quem }));
    if (linhas.length) await sb.from("nr_historico").insert(linhas);
  }

  const atualizarPendencia = useCallback(async (p: Pendencia, mudanca: MudancaDePendencia): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const depois: Record<string, unknown> = {};
    const antes: Record<string, unknown> = {};
    const mapa: Record<keyof MudancaDePendencia, string> = { status: "status", responsavel: "responsavel", prazo: "prazo", proximaEtapa: "proxima_etapa", proximaEtapaEm: "proxima_etapa_em", concluidaEm: "concluida_em", evidenciaUrl: "evidencia_url", observacao: "observacao", valorEstimado: "valor_estimado", origemValor: "origem_valor", competenciaValor: "competencia_valor", acaoProposta: "acao_proposta" };
    for (const k of Object.keys(mudanca) as (keyof MudancaDePendencia)[]) {
      depois[mapa[k]] = mudanca[k] === "" ? null : mudanca[k];
      antes[mapa[k]] = p[k];
    }
    const r = await sb.from("nr_pendencia").update({ ...depois, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", p.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `mudar a pendência ${p.codigo}`);
    if (problema) return problema;
    await registrar(sb, "nr_pendencia", p.id, antes, depois, quem);
    await recarregar();
    return null;
  }, [recarregar]);

  const programarVarias = useCallback(async (pendencias: Pendencia[], etapa: string, em: string | null, responsavel: string | null): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    for (const p of pendencias) {
      const depois: Record<string, unknown> = { proxima_etapa: etapa || null, proxima_etapa_em: em || null };
      if (responsavel) depois.responsavel = responsavel;
      const r = await sb.from("nr_pendencia").update({ ...depois, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", p.id).select("id");
      if (r.error) return mensagemDeErro(r.error);
      const problema = conferirEscrita(r, `programar a etapa de ${p.codigo}`);
      if (problema) return problema;
      await registrar(sb, "nr_pendencia", p.id, { proxima_etapa: p.proximaEtapa, proxima_etapa_em: p.proximaEtapaEm, responsavel: p.responsavel }, depois, quem);
    }
    await recarregar();
    return null;
  }, [recarregar]);

  const decidirProposta = useCallback(async (p: Proposta, decisao: Decisao, quemDecidiu: string, cargo: string | null, motivo: string | null, etapa: Etapa): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const hoje = new Date().toISOString().slice(0, 10);
    const r = await sb.from("nr_proposta").update({ decisao, decidido_por: quemDecidiu, decidido_em: hoje, motivo_decisao: motivo, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", p.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `registrar a decisão da proposta ${p.codigo}`);
    if (problema) return problema;
    await registrar(sb, "nr_proposta", p.id, { decisao: p.decisao }, { decisao }, quem);
    const e = await sb.from("nr_etapa_proposta").insert({ proposta_id: p.id, etapa, ocorrida_em: hoje, responsavel: quemDecidiu, cargo, parecer: motivo, criado_por: quem });
    if (e.error) return mensagemDeErro(e.error);
    if (p.pendenciaIds.length && (decisao === "aprovado" || decisao === "reprovado")) {
      const novo = decisao === "aprovado" ? "aprovado" : "pendente";

      const u = await sb.from("nr_pendencia").update({ status: novo, atualizado_em: new Date().toISOString(), atualizado_por: quem }).in("id", p.pendenciaIds).in("status", ["pendente", "orcado", "aprovado"]);
      if (u.error) return mensagemDeErro(u.error);
    }
    await recarregar();
    return null;
  }, [recarregar]);

  const emitirOrdemDeCompra = useCallback(async (p: Proposta, numero: string, em: string, valor: number | null, quemEmitiu: string): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const r = await sb.from("nr_proposta").update({ ordem_compra: numero, ordem_compra_em: em, ordem_compra_valor: valor, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", p.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `registrar a ordem de compra da proposta ${p.codigo}`);
    if (problema) return problema;
    await registrar(sb, "nr_proposta", p.id, { ordem_compra: p.ordemCompra }, { ordem_compra: numero }, quem);
    const e = await sb.from("nr_etapa_proposta").insert({ proposta_id: p.id, etapa: "ordem_compra", ocorrida_em: em, responsavel: quemEmitiu, parecer: `OC ${numero}${valor !== null ? ` · R$ ${valor.toLocaleString("pt-BR")}` : ""}`, criado_por: quem });
    if (e.error) return mensagemDeErro(e.error);
    if (p.pendenciaIds.length) {

      const u = await sb.from("nr_pendencia").update({ status: "em_execucao", atualizado_em: new Date().toISOString(), atualizado_por: quem }).in("id", p.pendenciaIds).in("status", ["pendente", "orcado", "aprovado"]);
      if (u.error) return mensagemDeErro(u.error);
    }
    await recarregar();
    return null;
  }, [recarregar]);

  const conciliarBloco = useCallback(async (bloco: string, observacao: string): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const r = await sb.from("nr_investimento").update({ conciliado: true, observacao, atualizado_em: new Date().toISOString(), atualizado_por: sessao.user?.id ?? null }).eq("bloco", bloco).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `conciliar o bloco ${bloco}`);
    if (problema) return problema;
    await recarregar();
    return null;
  }, [recarregar]);

  const atualizarObrigacao = useCallback(async (o: ObrigacaoLegal, status: ObrigacaoLegal["status"], observacao: string | null): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const r = await sb.from("nr_obrigacao_legal").update({ status, observacao, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", o.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `mudar a obrigação ${o.codigo}`);
    if (problema) return problema;
    await registrar(sb, "nr_obrigacao_legal", o.id, { status: o.status }, { status }, quem);
    await recarregar();
    return null;
  }, [recarregar]);

  const atualizarDocumento = useCallback(async (d: Documento, status: Documento["status"], observacao: string | null): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const r = await sb.from("nr_documento").update({ status, observacao, atualizado_em: new Date().toISOString(), atualizado_por: sessao.user?.id ?? null }).eq("id", d.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `mudar o documento "${d.documento}"`);
    if (problema) return problema;
    await recarregar();
    return null;
  }, [recarregar]);

  const importarApr = useCallback(async (leitura: LeituraDaApr): Promise<string | null> => {
    if (leitura.erros.length) return "A leitura tem erros: corrija antes de gravar.";
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const m = leitura.maquina;

    let equipamentoId = m.equipamentoId;
    const campos = {
      nome: m.nome,
      patrimonio: m.patrimonio,
      setor: m.setor,
      grupo: "maquina_com_apr",
      quantidade: 1,
      apr_emitida_em: m.aprEmitidaEm,
      secoes_nr12_nao_atende: m.secoesNr12NaoAtende,
      secoes_nr12_parciais: m.secoesNr12Parciais,
      categoria_seguranca: m.categoriaSeguranca,
      performance_level: m.performanceLevel,
      norma_categoria: m.normaCategoria,
    };
    if (equipamentoId) {
      const r = await sb.from("nr_equipamento").update(campos).eq("id", equipamentoId).select("id");
      if (r.error) return mensagemDeErro(r.error);
      const problema = conferirEscrita(r, `atualizar a máquina ${m.nome}`);
      if (problema) return problema;
    } else {
      const r = await sb.from("nr_equipamento").insert({ ...campos, chave: `apr:${Date.now()}` }).select("id").single();
      if (r.error) return mensagemDeErro(r.error);
      equipamentoId = String(r.data.id);
    }

    const porCodigo = new Map(base.pendencias.map((p) => [p.codigo.trim().toUpperCase(), p]));
    const gravar = async (codigo: string, conteudo: Record<string, unknown>) => {
      const ja = porCodigo.get(codigo.trim().toUpperCase());
      if (ja) {
        const r = await sb.from("nr_pendencia").update({ ...conteudo, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", ja.id).select("id");
        if (r.error) return mensagemDeErro(r.error);
        const problema = conferirEscrita(r, `atualizar a pendência ${codigo}`);
        if (problema) return problema;
        await sb.from("nr_historico").insert([{ tabela: "nr_pendencia", registro_id: ja.id, campo: "apr", de: "texto anterior", para: `relido da APR de ${m.nome}`, quem }]);
        return null;
      }
      const r = await sb.from("nr_pendencia").insert({ ...conteudo, codigo, equipamento_id: equipamentoId, status: "pendente" }).select("id").single();
      if (r.error) return mensagemDeErro(r.error);
      await sb.from("nr_historico").insert([{ tabela: "nr_pendencia", registro_id: String(r.data.id), campo: "criada", de: null, para: `APR de ${m.nome}`, quem }]);
      return null;
    };

    for (const c of leitura.cenarios) {
      const erro = await gravar(c.codigo, {
        categoria: "risco_maquina",
        titulo: c.titulo,
        descricao_risco: c.descricaoRisco,
        acao_proposta: c.acaoProposta,
        normas: c.normas,
        hrn: c.hrn,
        cenario: c.cenario,
        fonte: c.fonte,
      });
      if (erro) return erro;
    }
    for (const d of leitura.documentos) {
      const erro = await gravar(d.codigo, {
        categoria: "documento_maquina",
        titulo: d.titulo,
        normas: d.norma ? [d.norma] : ["NR-12"],
        fonte: d.fonte,
      });
      if (erro) return erro;
    }

    await recarregar();
    return null;
  }, [base.pendencias, recarregar]);

  const salvarProposta = useCallback(async (p: Proposta | null, c: CamposDaProposta, cobrir: string[] = []): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    if (!c.titulo.trim()) return "A proposta precisa de um título.";
    if (!(c.valorTotal >= 0)) return "O valor precisa ser um número.";
    const campos: Record<string, unknown> = {
      titulo: c.titulo.trim(), fornecedor_id: c.fornecedorId, numero: c.numero?.trim() || null, emitida_em: c.emitidaEm || null,
      validade_dias: c.validadeDias, valor_total: c.valorTotal, composicao: c.composicao?.trim() || null, escopo_resumo: c.escopoResumo?.trim() || null,
      ressalva: c.ressalva?.trim() || null, equipamento_id: c.equipamentoId, referencia: c.referencia?.trim() || null, bloco: c.bloco,
      atualizado_em: new Date().toISOString(), atualizado_por: quem,
    };
    let id = p?.id ?? null;
    if (p) {
      const r = await sb.from("nr_proposta").update(campos).eq("id", p.id).select("id");
      if (r.error) return mensagemDeErro(r.error);
      const problema = conferirEscrita(r, `mudar a proposta ${p.codigo}`);
      if (problema) return problema;
      await registrar(sb, "nr_proposta", p.id,
        { titulo: p.titulo, numero: p.numero, emitida_em: p.emitidaEm, validade_dias: p.validadeDias, valor_total: p.valorTotal, composicao: p.composicao, escopo_resumo: p.escopoResumo, ressalva: p.ressalva, fornecedor_id: p.fornecedorId, equipamento_id: p.equipamentoId },
        { titulo: campos.titulo, numero: campos.numero, emitida_em: campos.emitida_em, validade_dias: campos.validade_dias, valor_total: campos.valor_total, composicao: campos.composicao, escopo_resumo: campos.escopo_resumo, ressalva: campos.ressalva, fornecedor_id: campos.fornecedor_id, equipamento_id: campos.equipamento_id }, quem);
    } else {
      const codigo = `O-tela-${Date.now().toString(36)}`;
      const r = await sb.from("nr_proposta").insert({ ...campos, codigo, decisao: "pendente" }).select("id").single();
      if (r.error) return mensagemDeErro(r.error);
      id = String(r.data.id);
      await sb.from("nr_historico").insert([{ tabela: "nr_proposta", registro_id: id, campo: "criada", de: null, para: `proposta ${campos.titulo} criada na tela`, quem }]);
    }
    const ja = new Set(p?.pendenciaIds ?? []);
    const novos = cobrir.filter((x) => !ja.has(x));
    if (id && novos.length) {
      const v = await sb.from("nr_proposta_pendencia").insert(novos.map((pendencia_id) => ({ proposta_id: id, pendencia_id })));
      if (v.error) return mensagemDeErro(v.error);

      await sb.from("nr_pendencia").update({ status: "orcado", atualizado_em: new Date().toISOString(), atualizado_por: quem }).in("id", novos).eq("status", "pendente");
    }
    await recarregar();
    return null;
  }, [recarregar]);

  const enviarAnexo = useCallback(async (tabela: AnexoNr["tabela"], registroId: string, arquivo: File, momento: "antes" | "depois" | null = null): Promise<string | null> => {
    if (!base.empresaId) return "Não sei a empresa das linhas lidas: recarregue a tela.";
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const limpo = arquivo.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.\-]+/g, "_").slice(-120);
    const caminho = `${base.empresaId}/${tabela}/${registroId}/${Date.now()}-${limpo}`;
    const up = await sb.storage.from(ESPACO).upload(caminho, arquivo, { contentType: arquivo.type || undefined, upsert: false });
    if (up.error) {
      if (/bucket not found/i.test(up.error.message)) return "O espaço dos anexos ainda não existe: rode a migração supabase/237-nr-anexos.sql.";
      if (/mime|type/i.test(up.error.message)) return `"${arquivo.name}" não é de um tipo aceito: PDF, imagem, Word ou Excel.`;
      if (/size|large/i.test(up.error.message)) return `"${arquivo.name}" passa de 25 MB.`;
      return `Não subi "${arquivo.name}": ${up.error.message}`;
    }
    const linha: Record<string, unknown> = { tabela, registro_id: registroId, nome: arquivo.name, caminho, tipo: arquivo.type || null, tamanho: arquivo.size, enviado_por: quem };
    let r = await sb.from("nr_anexo").insert(momento ? { ...linha, momento } : linha);

    if (r.error && momento && (r.error.code === "PGRST204" || r.error.code === "42703")) {
      r = await sb.from("nr_anexo").insert({ ...linha, nome: `${momento.toUpperCase()} · ${arquivo.name}` });
    }
    if (r.error) {
      await sb.storage.from(ESPACO).remove([caminho]);
      return mensagemDeErro(r.error);
    }
    await sb.from("nr_historico").insert([{ tabela, registro_id: registroId, campo: "anexo", de: null, para: arquivo.name, quem }]);
    await recarregar();
    return null;
  }, [base.empresaId, recarregar]);

  const linkDoAnexo = useCallback(async (a: AnexoNr): Promise<string | null> => {
    const { data } = await criarClienteNavegador().storage.from(ESPACO).createSignedUrl(a.caminho, 300);
    return data?.signedUrl ?? null;
  }, []);

  const apagarAnexo = useCallback(async (a: AnexoNr): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const r = await sb.from("nr_anexo").delete().eq("id", a.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `apagar o anexo "${a.nome}"`);
    if (problema) return problema;
    await sb.storage.from(ESPACO).remove([a.caminho]);
    await sb.from("nr_historico").insert([{ tabela: a.tabela, registro_id: a.registroId, campo: "anexo", de: a.nome, para: null, quem: sessao.user?.id ?? null }]);
    await recarregar();
    return null;
  }, [recarregar]);

  const salvarMaquina = useCallback(async (m: MaquinaDoCronograma | null, c: CamposDaMaquina): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const campos: Record<string, unknown> = {
      nome: c.nome.trim(),
      setor: c.setor?.trim() || null,
      patrimonio: c.patrimonio?.trim() || null,
      tag: c.tag?.trim() || null,
      tem_apr: c.temApr,
      investimento_realizado: c.investimentoRealizado,
      plano_de_acao: c.planoDeAcao?.trim() || null,
      prazo_inicial: c.prazoInicial?.trim() || null,
      status: c.status,
      orcamento: c.orcamento.tipo,
      investimento_a_realizar: c.orcamento.tipo === "orcada" ? c.orcamento.valor : null,
      origem_arquivo: ORIGEM_TELA,
      atualizado_em: new Date().toISOString(),
    };
    if (!campos.nome) return "A máquina precisa de um nome.";
    if (m?.id) {
      const r = await sb.from("nr_cronograma").update(campos).eq("id", m.id).select("id");
      if (r.error) return mensagemDeErro(r.error);
      const problema = conferirEscrita(r, `mudar a máquina ${m.nome}`);
      if (problema) return problema;
      const antes: Record<string, unknown> = { nome: m.nome, setor: m.setor, patrimonio: m.patrimonio, tag: m.tag, tem_apr: m.temApr, investimento_realizado: m.investimentoRealizado, plano_de_acao: m.planoDeAcao, prazo_inicial: m.prazoInicial, status: m.status, orcamento: m.orcamento.tipo, investimento_a_realizar: m.orcamento.tipo === "orcada" ? m.orcamento.valor : null };

      const depois = Object.fromEntries(Object.entries(campos).filter(([k]) => k !== "origem_arquivo" && k !== "atualizado_em"));
      await registrar(sb, "nr_cronograma", m.id, antes, depois, quem);
    } else {
      const chave = chaveDaMaquina({ nome: String(campos.nome), tag: campos.tag as string | null, patrimonio: campos.patrimonio as string | null, setor: campos.setor as string | null });
      const r = await sb.from("nr_cronograma").insert({ ...campos, chave, quantidade: 1 }).select("id").single();
      if (r.error) return r.error.code === "23505" ? "Já existe uma máquina com esse nome, TAG, patrimônio e setor." : mensagemDeErro(r.error);
      await sb.from("nr_historico").insert([{ tabela: "nr_cronograma", registro_id: String(r.data.id), campo: "criada", de: null, para: `máquina ${campos.nome} criada na tela`, quem }]);
    }
    await recarregar();
    return null;
  }, [recarregar]);

  const apagarMaquina = useCallback(async (m: MaquinaDoCronograma): Promise<string | null> => {
    if (!m.id) return "Esta máquina não tem id no banco.";
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const r = await sb.from("nr_cronograma").delete().eq("id", m.id).select("id");
    if (r.error) return mensagemDeErro(r.error);
    const problema = conferirEscrita(r, `tirar a máquina ${m.nome} do cronograma`);
    if (problema) return problema;
    await sb.from("nr_historico").insert([{ tabela: "nr_cronograma", registro_id: m.id, campo: "apagada", de: `${m.nome}${m.setor ? ` (${m.setor})` : ""}${m.patrimonio ? `, patrimônio ${m.patrimonio}` : ""}`, para: null, quem: sessao.user?.id ?? null }]);
    await recarregar();
    return null;
  }, [recarregar]);

  const salvarEtapa = useCallback(async (
    e: EtapaDaPendencia | { pendenciaId: string; tipo: TipoDeEtapa },
    mudanca: Partial<Pick<EtapaDaPendencia, "oQue" | "status" | "responsavel" | "prazo" | "horas" | "material" | "valor" | "concluidaEm" | "observacao">>
  ): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const mapa: Record<string, string> = { oQue: "o_que", status: "status", responsavel: "responsavel", prazo: "prazo", horas: "horas", material: "material", valor: "valor", concluidaEm: "concluida_em", observacao: "observacao" };
    const depois: Record<string, unknown> = {};
    const antes: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(mudanca)) {
      depois[mapa[k]] = v === "" ? null : v;
      antes[mapa[k]] = "id" in e ? (e as unknown as Record<string, unknown>)[k] : null;
    }
    if (depois.status === "concluido" && !depois.concluida_em && !("id" in e && e.concluidaEm)) return "Concluir a etapa pede a data de conclusão.";
    const rotulo = e.tipo === "fisica" ? "física" : "elétrica";
    if ("id" in e) {
      const r = await sb.from("nr_pendencia_etapa").update({ ...depois, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", e.id).select("id");
      if (r.error) return r.error.code && SEM_TABELA.has(r.error.code) ? "Falta rodar a migração supabase/248-nr-etapas-fisica-e-eletrica.sql." : mensagemDeErro(r.error);
      const problema = conferirEscrita(r, `mudar a etapa ${rotulo}`);
      if (problema) return problema;
    } else {
      const r = await sb.from("nr_pendencia_etapa").insert({ pendencia_id: e.pendenciaId, tipo: e.tipo, ...depois }).select("id").single();
      if (r.error) return r.error.code && SEM_TABELA.has(r.error.code) ? "Falta rodar a migração supabase/248-nr-etapas-fisica-e-eletrica.sql." : mensagemDeErro(r.error);
    }
    const prefixado = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`${rotulo} · ${k.replace("_", " ")}`, v]));
    await registrar(sb, "nr_pendencia", e.pendenciaId, prefixado(antes), prefixado(depois), quem);
    await recarregar();
    return null;
  }, [recarregar]);

  const removerEtapa = useCallback(async (sai: EtapaDaPendencia, juntarEm: EtapaDaPendencia | null): Promise<string | null> => {
    const sb = criarClienteNavegador();
    const { data: sessao } = await sb.auth.getUser();
    const quem = sessao.user?.id ?? null;
    const rotulo = (t: TipoDeEtapa) => (t === "fisica" ? "física" : "elétrica");
    if (juntarEm) {
      const campos = juntarEtapas(juntarEm, sai);
      const mapa: Record<string, string> = { oQue: "o_que", horas: "horas", material: "material", valor: "valor", observacao: "observacao" };
      const depois = Object.fromEntries(Object.entries(campos).map(([k, v]) => [mapa[k], v]));
      if (Object.keys(depois).length) {
        const r = await sb.from("nr_pendencia_etapa").update({ ...depois, atualizado_em: new Date().toISOString(), atualizado_por: quem }).eq("id", juntarEm.id).select("id");
        if (r.error) return mensagemDeErro(r.error);
        const problema = conferirEscrita(r, `levar o que fazer para a etapa ${rotulo(juntarEm.tipo)}`);
        if (problema) return problema;
      }
    }
    const d = await sb.from("nr_pendencia_etapa").delete().eq("id", sai.id).select("id");
    if (d.error) return mensagemDeErro(d.error);
    const problema = conferirEscrita(d, `tirar a etapa ${rotulo(sai.tipo)}`);
    if (problema) return problema.includes("não mudou nada") ? `${problema} Se ainda não rodou, rode a migração supabase/266-nr-etapa-pode-sair.sql.` : problema;
    await registrar(
      sb,
      "nr_pendencia",
      sai.pendenciaId,
      { etapas: "física e elétrica" },
      { etapas: juntarEm ? `uma só (a ${rotulo(sai.tipo)} juntada na ${rotulo(juntarEm.tipo)})` : `sem a ${rotulo(sai.tipo)} (removida)` },
      quem
    );
    await recarregar();
    return null;
  }, [recarregar]);

  return { carregado, faltaMigracao, erro, base, recarregar, salvarEtapa, removerEtapa, atualizarPendencia, programarVarias, decidirProposta, emitirOrdemDeCompra, conciliarBloco, atualizarObrigacao, atualizarDocumento, importarApr, enviarAnexo, linkDoAnexo, apagarAnexo, salvarMaquina, apagarMaquina, salvarProposta };
}

export type NrDaTela = ReturnType<typeof useNr>;
