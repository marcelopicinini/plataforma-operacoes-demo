"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { conferirEscrita } from "@/lib/supabase/erros";
import type { ItemClassificado } from "@/lib/dw/comercial";
import { chaveOp } from "@/lib/dw/producao";
import { chaveDoPedido, lerVinculos, type Vinculo, type VinculosLidos } from "./vinculos";
import { montarEntregasPendentes } from "./entregasPendentes";

export interface VinculoAutomatico {
  pedido: string;
  sequencia: number;
  cliente: string;
  pecas: number;
  entrega: string | null;
}

export const DISTRIBUIDORA = "DISTRIBUIDORA";

export function clienteDosPedidos(
  pedidos: readonly { cliente: string; canal: "venda_direta" | "distribuidora" | null; pecas: number }[]
): string | null {
  const maior = [...pedidos].filter((p) => p.pecas > 0).sort((a, b) => b.pecas - a.pecas)[0];
  if (!maior) return null;
  return maior.canal === "distribuidora" ? DISTRIBUIDORA : maior.cliente.trim() || null;
}

const hojeIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export interface CandidatoDeVinculo {
  pedido: string;
  sequencia: number;
  item: string;
  cliente: string;
  descricao: string;
  referencia: string;
  entrega: string | null;
  entrada: string | null;
  pendente: number;

  jaVinculado: number;

  falta: number;
}

export function ordenarCandidatos(lista: CandidatoDeVinculo[], saldoDaOp: number): CandidatoDeVinculo[] {
  return [...lista].sort((a, b) => {
    const fa = a.falta > 0 ? 0 : 1;
    const fb = b.falta > 0 ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const da = Math.abs(a.falta - saldoDaOp);
    const db = Math.abs(b.falta - saldoDaOp);
    if (da !== db) return da - db;
    return (a.entrega ?? "9999").localeCompare(b.entrega ?? "9999");
  });
}

export function useVinculos() {
  const [vinculos, setVinculos] = useState<VinculosLidos | null>(null);
  const [itens, setItens] = useState<ItemClassificado[] | null>(null);

  const [previsoes, setPrevisoes] = useState<Record<string, string>>({});
  const [erroCarteira, setErroCarteira] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);

  const recarregarVinculos = useCallback(async () => {
    setVinculos(await lerVinculos(criarClienteNavegador()));
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    void recarregarVinculos();
    void (async () => {
      try {
        const r = await fetch("/api/comercial/previsao-das-ops");
        const corpo = (await r.json()) as { previsoes?: Record<string, string> };
        if (r.ok) setPrevisoes(corpo.previsoes ?? {});
      } catch {

      }
    })();
    void (async () => {
      try {
        const r = await fetch("/api/comercial/entregas");
        const corpo = (await r.json()) as { itens?: ItemClassificado[]; erro?: string; mensagem?: string };
        if (!r.ok) setErroCarteira(corpo.erro ?? `A rota respondeu ${r.status}.`);
        setItens(corpo.itens ?? []);
      } catch (e) {
        setErroCarteira(`Não consegui ler a carteira: ${(e as Error).message}`);
        setItens([]);
      }
    })();
  }, [recarregarVinculos]);

  /* eslint-enable react-hooks/set-state-in-effect */
  const itemDaOp = useMemo(() => {
    const m = new Map<string, string>();
    for (const i of itens ?? []) for (const o of i.ops) m.set(chaveOp(o.op), i.item);
    return m;
  }, [itens]);

  const saldoDaOp = useMemo(() => {
    const m = new Map<string, number>();
    for (const i of itens ?? []) for (const o of i.ops) m.set(chaveOp(o.op), o.saldo);
    return m;
  }, [itens]);

  const candidatosDaOp = useCallback(
    (op: string): CandidatoDeVinculo[] => {
      const k = chaveOp(op);
      const item = itemDaOp.get(k);
      if (!item || !itens) return [];
      const lista = itens
        .filter((i) => i.item === item && i.pendente > 0)
        .map((i) => {
          const jaVinculado = (vinculos?.porPedido.get(chaveDoPedido(i)) ?? []).reduce((s, v) => s + v.pecas, 0);
          return {
            pedido: i.pedido,
            sequencia: i.sequencia,
            item: i.item,
            cliente: i.cliente,
            descricao: i.descricao ?? "",
            referencia: i.referencia,
            entrega: i.entrega,
            entrada: i.entrada,
            pendente: i.pendente,
            jaVinculado,
            falta: Math.max(0, i.pendente - jaVinculado),
          };
        });
      return ordenarCandidatos(lista, saldoDaOp.get(k) ?? 0);
    },
    [itens, itemDaOp, saldoDaOp, vinculos]
  );

  const vincular = useCallback(
    async (c: Pick<CandidatoDeVinculo, "pedido" | "sequencia" | "item">, op: string, pecas: number): Promise<string | null> => {
      setGravando(true);
      const sb = criarClienteNavegador();
      const { data: quem } = await sb.auth.getUser();
      const r = await sb
        .from("pedido_op")
        .insert({ pedido: c.pedido, sequencia: c.sequencia, item: c.item, op: chaveOp(op), pecas, criado_por: quem?.user?.id ?? null })
        .select("id");
      setGravando(false);
      const problema = conferirEscrita(r, "vincular o pedido à OP");
      if (problema) return problema;
      await recarregarVinculos();
      return null;
    },
    [recarregarVinculos]
  );

  const desfazer = useCallback(
    async (v: Vinculo): Promise<string | null> => {
      setGravando(true);
      const r = await criarClienteNavegador().from("pedido_op").delete().eq("id", v.id).select("id");
      setGravando(false);
      const problema = conferirEscrita(r, "desfazer o vínculo");
      if (problema) return problema;
      await recarregarVinculos();
      return null;
    },
    [recarregarVinculos]
  );

  const automaticos = useMemo(() => {
    const m = new Map<string, VinculoAutomatico[]>();
    if (!itens) return m;
    const lista = montarEntregasPendentes(itens, (op) => previsoes[chaveOp(op)] ?? null, hojeIso(), vinculos?.porPedido);
    for (const e of lista) {
      for (const o of e.ops) {
        if (o.origem !== "estimativa" || o.pecas <= 0) continue;
        const k = chaveOp(o.op);
        m.set(k, [...(m.get(k) ?? []), { pedido: e.pedido, sequencia: e.sequencia, cliente: e.cliente, pecas: o.pecas, entrega: e.entrega }]);
      }
    }
    return m;
  }, [itens, previsoes, vinculos]);
  const automaticosDaOp = useCallback((op: string) => automaticos.get(chaveOp(op)) ?? [], [automaticos]);

  const itemDoPedido = useMemo(() => {
    const m = new Map<string, ItemClassificado>();
    for (const i of itens ?? []) m.set(chaveDoPedido(i), i);
    return m;
  }, [itens]);

  const clienteDaOp = useCallback(
    (op: string): string | null => {
      const gravados = vinculos?.porOp.get(chaveOp(op)) ?? [];
      const lista = gravados.length
        ? gravados.map((v) => ({ chave: chaveDoPedido(v), pecas: v.pecas }))
        : (automaticos.get(chaveOp(op)) ?? []).map((a) => ({ chave: chaveDoPedido(a), pecas: a.pecas }));
      return clienteDosPedidos(
        lista.map((x) => {
          const i = itemDoPedido.get(x.chave);
          return { cliente: i?.cliente ?? "", canal: i?.canal ?? null, pecas: x.pecas };
        })
      );
    },
    [vinculos, automaticos, itemDoPedido]
  );

  return {
    carregado: vinculos !== null && itens !== null,
    automaticosDaOp,
    clienteDaOp,
    vinculos,
    semTabela: vinculos?.semTabela ?? false,
    erro: vinculos?.erro ?? erroCarteira,
    itemDaOp,
    saldoDaOp,
    candidatosDaOp,
    vincular,
    desfazer,
    gravando,
    recarregar: recarregarVinculos,
  };
}
