"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";

import {
  conferirEscrita,
  mensagemErroBanco,
  cadastroIndisponivel,
  faltaColuna,
  CODIGO_SEM_PERMISSAO,
} from "@/lib/supabase/erros";
import { lerPaginado } from "@/lib/supabase/paginar";
import { PRIMEIRA_FICHA, PRIMEIRA_FICHA_INTERNA, nomeDaFicha, type Estado, type Ficha } from "./tipos";
import { entregaPrevista } from "./fila";
import { feriadosDoEngenharia } from "./feriados";
import { semHistorico } from "./corte";
import { linhaDaNovaVersao } from "./solicitacao";

import { aplicarVeredito, registrarEvento, type ExtraDoVeredito } from "./veredito";

export type LinhaParaOrdenar = { idReal: string; deOnde: "ficha" | "repeticao" };

export type ClienteDeProjetos = {
  id: string;
  nome: string;
  codigo: string | null;
  grupo: string | null;
  representante: string | null;
  uf: string | null;
  dias_uteis: number;
  ativo: boolean;

  marca?: string | null;
};

export type NovaFichaDados = {

  data_solicitada?: string | null;
  cliente: string;
  diasUteis: number;
  entrada_em: string;
  entrega_prevista: string | null;
  entrega_manual: boolean;
  urgente: boolean;
  marca: string | null;
  representante: string | null;
  solicitante: string | null;

  canal_venda: string | null;
  motivo: string;
  produto: string;
  geometria: string | null;

  familia_base: string | null;

  base_tipo?: string | null;

  variante_base?: string | null;
  variante_comercial: string;
  dp: string | null;
  qtd_prancheta: number | null;
  qtd_provas: number | null;
  tamanho_provas: string | null;

  qtd_pecas?: number | null;
  observacoes: string | null;

  ficha: number | null;
  versao: number;
  seq: number;

  serie?: "papel" | "interna";
};

export type EscopoProjetos = "nenhuma" | "trabalho" | "abertas" | "vocabulario" | "analises" | "tudo";

const ESTADOS_DE_TRABALHO: Estado[] = ["desenvolvendo", "aguardando"];
const ESTADOS_ABERTOS_LISTA: Estado[] = [
  "aguardando",
  "desenvolvendo",
  "aguardando_envio",
  "aguardando_retorno",
];

const COLUNAS_DO_VOCABULARIO =
  "id,estado,entrada_em,cliente,produto,geometria,familia_base,marca,canal_venda,representante" as const;

const COLUNAS_DAS_ANALISES =
  "id,ficha,versao,seq,estado,origem,entrada_em,entrega_prevista,enviada_em,retorno_em,cliente,marca,representante,canal_venda,motivo,motivo_situacao" as const;

async function proximaInterna(supabase: ReturnType<typeof criarClienteNavegador>): Promise<number> {
  const { data } = await supabase
    .from("projetos_ficha")
    .select("ficha")
    .gte("ficha", PRIMEIRA_FICHA_INTERNA)
    .order("ficha", { ascending: false })
    .limit(1);
  const maior = (data as { ficha: number }[] | null)?.[0]?.ficha ?? null;
  return maior === null ? PRIMEIRA_FICHA_INTERNA : maior + 1;
}

export function useProjetos(escopo: EscopoProjetos = "tudo") {

  const [todasAsFichas, setFichas] = useState<Ficha[]>([]);

  const fichas = useMemo(() => semHistorico(todasAsFichas), [todasAsFichas]);

  const [maiorFicha, setMaiorFicha] = useState<number | null>(null);
  const [clientes, setClientes] = useState<ClienteDeProjetos[]>([]);
  const [feriados, setFeriados] = useState<string[]>([]);
  const [tabelasExistem, setTabelasExistem] = useState(true);

  const [cadastroOk, setCadastroOk] = useState(true);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    const supabase = criarClienteNavegador();

    const lido = escopo === "nenhuma"
      ? ({ ok: true as const, linhas: [] as Ficha[], truncou: false })
      : await lerPaginado<Ficha>((de, ate, contar) => {
      const contagem = contar ? ({ count: "exact" } as const) : undefined;

      let q =
        escopo === "vocabulario"
          ? supabase.from("projetos_ficha").select(COLUNAS_DO_VOCABULARIO, contagem)
          : escopo === "analises"
            ? supabase.from("projetos_ficha").select(COLUNAS_DAS_ANALISES, contagem)
            : supabase.from("projetos_ficha").select("*", contagem);
      if (escopo === "trabalho") q = q.in("estado", ESTADOS_DE_TRABALHO);
      if (escopo === "abertas") q = q.in("estado", ESTADOS_ABERTOS_LISTA);

      return q
        .order(escopo === "vocabulario" ? "id" : "ficha", { ascending: false })
        .range(de, ate) as unknown as PromiseLike<{
        data: Ficha[] | null;
        error: { code?: string; message: string } | null;
        count: number | null;
      }>;
    });
    const todas: Ficha[] = lido.ok ? lido.linhas : [];
    const erroFichas = lido.ok ? null : lido.erro;

    if (erroFichas) {
      if (cadastroIndisponivel(erroFichas.code)) setTabelasExistem(false);
      else setErro(mensagemErroBanco(erroFichas, "Falha ao ler as fichas"));
      setCarregado(true);
      return;
    }

    const [c, h, m] = await Promise.all([
      supabase.from("projetos_cliente").select("*").order("nome"),
      supabase.from("projetos_feriado").select("dia"),

      supabase.from("projetos_ficha").select("ficha").lt("ficha", PRIMEIRA_FICHA_INTERNA).order("ficha", { ascending: false }).limit(1),
    ]);

    const topo = (m.data as { ficha: number }[] | null)?.[0]?.ficha ?? null;
    setMaiorFicha(m.error ? null : topo);

    setTabelasExistem(true);
    setFichas(todas);

    const falhas: string[] = [];

    if (lido.ok && lido.truncou) {
      falhas.push("a leitura das fichas bateu no teto de páginas e está incompleta: as contagens desta tela não valem");
    }
    if (c.error) falhas.push(mensagemErroBanco(c.error, "não consegui ler o prazo dos clientes"));
    if (h.error) falhas.push(mensagemErroBanco(h.error, "não consegui ler os feriados"));
    setClientes((c.data ?? []) as ClienteDeProjetos[]);

    setFeriados(h.error ? [] : feriadosDoEngenharia((h.data ?? []) as { dia: string }[]));
    setCadastroOk(!c.error && !h.error);
    setErro(falhas.length > 0 ? falhas.join(" · ") : null);
    setCarregado(true);
  }, [escopo]);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    recarregar();
  }, [recarregar]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const feriadosSet = useMemo(() => new Set(feriados), [feriados]);

  const prazoDoCliente = useCallback(
    (nome: string): number => {
      const alvo = nome.trim().toUpperCase();
      return clientes.find((c) => c.nome.trim().toUpperCase() === alvo)?.dias_uteis ?? 5;
    },
    [clientes]
  );

  const calcularEntrega = useCallback(
    (entrada: string, dias: number) => entregaPrevista(entrada, dias, feriadosSet),
    [feriadosSet]
  );

  const proximaFicha = useCallback((): number => {

    return Math.max(PRIMEIRA_FICHA, (maiorFicha ?? 0) + 1);
  }, [maiorFicha]);

  const registrar = useCallback(
    (fichaId: string, evento: string, detalhe: string | null = null) =>
      registrarEvento(fichaId, evento, detalhe),
    []
  );

  const criar = useCallback(
    async (d: NovaFichaDados): Promise<{ erro: string | null; ficha?: number; id?: string }> => {
      const supabase = criarClienteNavegador();

      let numero = d.serie === "interna" ? await proximaInterna(supabase) : (d.ficha ?? proximaFicha());

      const jaTem = clientes.find(
        (c) => c.nome.trim().toUpperCase() === d.cliente.trim().toUpperCase()
      );
      if (!jaTem) {
        await supabase.from("projetos_cliente").insert({
          nome: d.cliente.trim(),
          representante: d.representante,
          dias_uteis: d.diasUteis,
        });
      } else if (jaTem.dias_uteis !== d.diasUteis) {
        await supabase.from("projetos_cliente").update({ dias_uteis: d.diasUteis }).eq("id", jaTem.id);
      }

      const dados = {
        ficha: numero,
        versao: d.versao,
        seq: d.seq,
        entrada_em: d.entrada_em,
        data_solicitada: d.data_solicitada ?? null,
        entrega_prevista: d.entrega_prevista,
        entrega_manual: d.entrega_manual,
        urgente: d.urgente,
        cliente: d.cliente.trim(),
        marca: d.marca,
        representante: d.representante,
        solicitante: d.solicitante,
        canal_venda: d.canal_venda,
        motivo: d.motivo,
        produto: d.produto,
        geometria: d.geometria,
        familia_base: d.familia_base,
        base_tipo: d.base_tipo ?? null,
        variante_base: d.variante_base ?? null,
        variante_comercial: d.variante_comercial,
        dp: d.dp,
        qtd_prancheta: d.qtd_prancheta,
        qtd_provas: d.qtd_provas,
        tamanho_provas: d.tamanho_provas,
        observacoes: d.observacoes,
        estado: "aguardando",

        ...(d.qtd_pecas ? { qtd_pecas: d.qtd_pecas } : {}),
      };
      const { error } = await supabase.from("projetos_ficha").insert(dados);

      const faltaColuna =
        error && /urgente/i.test(error.message) && /column|coluna|schema/i.test(error.message);
      if (faltaColuna) {
        const semUrgente = { ...dados };
        delete (semUrgente as Record<string, unknown>).urgente;
        const retry = await supabase.from("projetos_ficha").insert(semUrgente);
        if (!retry.error) {
          await recarregar();
          return {
            ficha: numero,
            erro: d.urgente
              ? "A ficha foi gravada, mas a marca de URGENTE não: falta rodar a migração 74 no Supabase."
              : null,
          };
        }
      }

      let falha = error;
      if (falha && d.serie === "interna" && falha.message.includes("duplicate")) {

        numero = await proximaInterna(supabase);
        falha = (await supabase.from("projetos_ficha").insert({ ...dados, ficha: numero })).error;
      }
      if (falha && /qtd_pecas/.test(falha.message ?? "")) {
        return { erro: "Não gravou: a quantidade precisa da migração 269 (supabase/269-solicitacao-com-itens-e-quantidade.sql). Rode o SQL ou tire as peças." };
      }
      if (falha) {
        return {
          erro: falha.message.includes("duplicate")
            ? `A ficha ${numero}/${d.versao}-${d.seq} já existe. Confira o número, a versão e a sequência.`
            : mensagemErroBanco(falha, "Não consegui gravar a ficha"),
        };
      }

      const { data: nova } = await supabase
        .from("projetos_ficha")
        .select("id")
        .eq("ficha", numero)
        .eq("versao", d.versao)
        .eq("seq", d.seq)
        .maybeSingle();
      if (nova?.id) await registrar(nova.id as string, "criada");
      await recarregar();
      return { erro: null, ficha: numero, id: nova?.id ? String(nova.id) : undefined };
    },
    [clientes, proximaFicha, recarregar, registrar]
  );

  const novaVersao = useCallback(
    async (f: Ficha, motivo: string | null): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const agora = new Date().toISOString();
      const { data: sessao } = await supabase.auth.getUser();
      if (!sessao.user) return "Você precisa estar logado para pedir a nova versão.";

      const { error: erroNova } = await supabase
        .from("projetos_solicitacao")
        .insert(linhaDaNovaVersao(f, motivo, { criadoPor: sessao.user.id, email: sessao.user.email ?? null }));

      if (erroNova) {

        if (faltaColuna(erroNova.code)) {
          return "Falta rodar a migração 147 (supabase/147-variantes-nova-versao-vira-solicitacao.sql) para a nova versão passar pela aba Solicitações.";
        }
        if (erroNova.code === CODIGO_SEM_PERMISSAO) {
          return "Seu grupo não pode abrir o pedido de nova versão. Precisa de editar em Validação de entrega ou na Fila da engenharia (e da migração 147).";
        }
        return mensagemErroBanco(erroNova, "Não consegui abrir o pedido de nova versão");
      }

      const { error: erroAntiga } = await supabase
        .from("projetos_ficha")
        .update({
          estado: "reprovado",
          eng_veredito: "reprovada",
          motivo_situacao: motivo?.trim() || "pedido de repetição",
          veredito_em: agora,
          atualizado_em: agora,
        })
        .eq("id", f.id);
      if (erroAntiga) {
        return mensagemErroBanco(
          erroAntiga,
          "O pedido de nova versão foi para Solicitações, mas não consegui fechar a versão atual"
        );
      }

      await registrar(
        f.id,
        "nova_versao",
        `pedido de versão ${f.versao + 1} enviado para Solicitações${motivo?.trim() ? `: ${motivo.trim()}` : ""}`
      );
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  const confirmarRetornoEng = useCallback(
    async (
      f: Ficha,
      quem: string | null,
      itens?: { cheia: string | null; loteParcial: string | null }
    ): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const agora = new Date().toISOString();
      const campos: Record<string, unknown> = {
        retorno_eng_em: quem ? agora : null,
        retorno_eng_por: quem?.trim() || null,
        atualizado_em: agora,
      };
      if (itens !== undefined) {
        campos.item = itens.cheia;
        campos.item_meia = itens.loteParcial;
      }
      const { error } = await supabase.from("projetos_ficha").update(campos).eq("id", f.id);
      if (error) {

        if (faltaColuna(error.code) && /retorno_eng/.test(error.message ?? "")) {
          return "Falta rodar a migracao 82 (supabase/82-variantes-cadastro-e-retorno.sql).";
        }
        return mensagemErroBanco(error, "Falha ao confirmar o retorno");
      }
      await registrar(
        f.id,
        quem ? "retorno_conferido" : "retorno_desfeito",
        quem
          ? [
              itens?.cheia ? `item cheia ${itens.cheia}` : null,
              itens?.loteParcial ? `item parcial ${itens.loteParcial}` : null,
              quem,
            ]
              .filter(Boolean)
              .join(" · ")
          : null
      );
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  const mudarEstado = useCallback(
    async (f: Ficha, novo: Estado, extra: ExtraDoVeredito = {}): Promise<string | null> => {
      const erro = await aplicarVeredito(f, novo, extra);
      if (erro) return erro;
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const programar = useCallback(
    async (f: Ficha, dia: string | null, hora = "17h"): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("projetos_ficha")
        .update({
          programada_para: dia,
          programada_hora: dia ? hora : null,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", f.id);
      if (error) return mensagemErroBanco(error, "Não consegui mudar a programação");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const gravarItensDaFicha = useCallback(
    async (f: Ficha, itens: { cheia: string | null; loteParcial: string | null }): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("projetos_ficha")
        .update({ item: itens.cheia, item_meia: itens.loteParcial, atualizado_em: new Date().toISOString() })
        .eq("id", f.id);
      if (error) return mensagemErroBanco(error, "Falha ao gravar o item");
      await registrar(
        f.id,
        "itens_completados",
        [itens.cheia ? `item cheia ${itens.cheia}` : null, itens.loteParcial ? `item parcial ${itens.loteParcial}` : null]
          .filter(Boolean)
          .join(" · ") || "itens apagados"
      );
      return null;
    },
    [registrar]
  );

  const marcarEntregaNoDia = useCallback(
    async (f: Ficha, hora: string | null): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { data, error } = await supabase
        .from("projetos_ficha")
        .update({ entrega_no_dia: hora !== null, entrega_hora: hora, atualizado_em: new Date().toISOString() })
        .eq("id", f.id)
        .select("id");
      if (error) {
        if (faltaColuna(error.code)) {
          return "Falta rodar a migração 146 (supabase/146-variantes-entrega-no-dia.sql).";
        }
        return mensagemErroBanco(error, "Não consegui marcar a entrega");
      }
      if (!data || data.length === 0) return "A ficha não foi alterada: seu grupo não tem permissão de editar aqui.";
      await registrar(f.id, "entrega", hora ? `entrega no mesmo dia, até ${hora}` : "entrega volta ao padrão (dia útil seguinte até 08:30)");
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  const marcarEntregaAPartirDe = useCallback(
    async (f: Ficha, dia: string | null): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { data, error } = await supabase
        .from("projetos_ficha")
        .update({ entrega_a_partir_de: dia, atualizado_em: new Date().toISOString() })
        .eq("id", f.id)
        .select("id");
      if (error) {
        if (faltaColuna(error.code)) return "Falta rodar a migração 251 (supabase/251-repeticao-de-outro-cliente-e-entrega-a-partir-de.sql).";
        return mensagemErroBanco(error, "Não consegui marcar a data");
      }
      if (!data || data.length === 0) return "A ficha não foi alterada: seu grupo não tem permissão de editar aqui.";
      await registrar(f.id, "entrega", dia ? `entregar a partir de ${dia.split("-").reverse().join("/")}` : "entrega volta a seguir a fila");
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  const marcarSemData = useCallback(
    async (f: Ficha, motivo: string | null): Promise<string | null> => {
      const limpo = motivo?.trim() || null;
      const supabase = criarClienteNavegador();
      const campos: Record<string, unknown> = { sem_data_motivo: limpo, atualizado_em: new Date().toISOString() };

      if (limpo) {
        campos.programada_para = null;
        campos.programada_hora = null;
      } else {
        campos.prioridade = null;
      }
      const r = await supabase.from("projetos_ficha").update(campos).eq("id", f.id).select("id");
      if (r.error) {
        if (faltaColuna(r.error.code)) {
          return "Falta rodar a migração 175 (supabase/175-ficha-sem-data.sql).";
        }
        return mensagemErroBanco(r.error, "Não consegui marcar a ficha");
      }
      const problema = conferirEscrita(r, "marcar a ficha como sem data");
      if (problema) return problema;
      await registrar(f.id, "editada", limpo ? `sem data: ${limpo}` : "voltou a ter data");
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  const priorizar = useCallback(
    async (f: Ficha, prioridade: number | null): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("projetos_ficha")
        .update({ prioridade, atualizado_em: new Date().toISOString() })
        .eq("id", f.id);
      if (error) return mensagemErroBanco(error, "Não consegui mudar a prioridade");
      await recarregar();
      return null;
    },
    [recarregar]
  );

  const reordenar = useCallback(
    async (
      linhas: readonly LinhaParaOrdenar[],
      entregas?: ReadonlyMap<string, { dia: string; hora: string | null }>,

      publicarRepeticoes?: (
        rs: readonly { idReal: string; prioridade: number; entrega?: { dia: string; hora: string | null } }[]
      ) => Promise<string | null>
    ): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const agora = new Date().toISOString();
      const daFicha = linhas
        .map((l, i) => ({ l, posicao: i + 1 }))
        .filter((x) => x.l.deOnde !== "repeticao");
      const daRepeticao = linhas
        .map((l, i) => ({ l, posicao: i + 1 }))
        .filter((x) => x.l.deOnde === "repeticao");

      const respostas = await Promise.all(
        daFicha.map(({ l, posicao }) => {
          const campos: Record<string, unknown> = { prioridade: posicao, atualizado_em: agora };

          const e = entregas?.get(l.idReal);
          if (e) {
            campos.programada_para = e.dia;
            campos.programada_hora = e.hora;
          }
          return supabase.from("projetos_ficha").update(campos).eq("id", l.idReal).select("id");
        })
      );

      const erroDasRepeticoes =
        daRepeticao.length > 0 && publicarRepeticoes
          ? await publicarRepeticoes(
              daRepeticao.map(({ l, posicao }) => ({
                idReal: l.idReal,
                prioridade: posicao,
                entrega: entregas?.get(l.idReal),
              }))
            )
          : null;

      const comErro = respostas.find((r) => r.error);
      const semLinha = daFicha.filter((_, i) => !respostas[i].error && (respostas[i].data?.length ?? 0) === 0);
      let problema: string | null = null;
      if (comErro?.error) {
        problema = mensagemErroBanco(comErro.error, "Não consegui salvar a ordem inteira");
      } else if (semLinha.length > 0) {

        const nomes = new Map(todasAsFichas.map((f) => [f.id, nomeDaFicha(f)]));
        const quais = semLinha.map(({ l, posicao }) => nomes.get(l.idReal) ?? `posição ${posicao}`).join(", ");
        problema =
          `Não deu para publicar a ordem inteira: de ${daFicha.length} fichas, ${semLinha.length} ` +
          `${semLinha.length === 1 ? "não mudou" : "não mudaram"} (${quais}). O banco aceitou o pedido e ` +
          "não gravou nada nelas — acontece quando a linha não é sua para editar ou quando ela mudou de " +
          "estado com a tela aberta. A ordem que você montou continua aqui: recarregue e publique de novo.";
      } else {
        problema = erroDasRepeticoes;
      }

      const primeiraFicha = daFicha[0]?.l.idReal;
      if (!problema && primeiraFicha)
        await registrar(
          primeiraFicha,
          "sequenciada",
          `${linhas.length} na ordem${daRepeticao.length ? ` (${daRepeticao.length} repetição/ões)` : ""}${entregas?.size ? `, com a entrega prometida de ${entregas.size}` : ""}`
        );
      await recarregar();
      return problema;
    },
    [recarregar, registrar, todasAsFichas]
  );

  const assumir = useCallback(
    async (f: Ficha, responsavel: string | null): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const { error } = await supabase
        .from("projetos_ficha")
        .update({
          eng_responsavel: responsavel?.trim() || null,
          atualizado_em: new Date().toISOString(),
        })
        .eq("id", f.id);
      if (error) return mensagemErroBanco(error, "Não consegui gravar o responsável");
      await registrar(f.id, "projetista", responsavel?.trim() || "(removido)");
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  const definirVarianteDeBase = useCallback(
    async (f: Ficha, cor: string | null): Promise<string | null> => {
      const supabase = criarClienteNavegador();
      const limpa = cor?.trim() || null;

      const r = await supabase
        .from("projetos_ficha")
        .update({ variante_base: limpa, atualizado_em: new Date().toISOString() })
        .eq("id", f.id)
        .select("id");
      const problema = conferirEscrita(r, "gravar a variante de base");
      if (problema) return problema;

      await registrar(
        f.id,
        "base",
        `variante de base: ${f.variante_base?.trim() || f.familia_base?.trim() || "(a definir)"} → ${limpa ?? "(a definir)"}`
      );
      await recarregar();
      return null;
    },
    [recarregar, registrar]
  );

  return {
    fichas,
    todasAsFichas,
    clientes,
    feriados: feriadosSet,
    carregado,
    tabelasExistem,
    cadastroOk,
    erro,
    prazoDoCliente,
    calcularEntrega,
    proximaFicha,
    criar,
    mudarEstado,
    novaVersao,
    confirmarRetornoEng,
    gravarItensDaFicha,
    marcarEntregaNoDia,
    marcarEntregaAPartirDe,
    marcarSemData,
    priorizar,
    reordenar,
    assumir,
    definirVarianteDeBase,
    programar,
    recarregar,
  };
}
