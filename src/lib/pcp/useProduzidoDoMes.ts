"use client";

import { useCallback, useEffect, useState } from "react";
import type { CorpoProduzidoDoMes } from "@/app/api/dw/produzido-do-mes/route";
import type { ResumoFamilia } from "@/lib/dw/reuniao";
import { juntarTotais, type PerdaAberta, type TotaisDePerda } from "@/lib/producao/perda";

export interface SegmentoProduzido extends PerdaAberta {
  id: "seriados" | "tecnico";
  rotulo: string;

  pecas: number;
  ops: number;

  refugo: number;
  fora: number | null;

  loteMedio: number | null;
}

const totaisDe = (r: ResumoFamilia): TotaisDePerda => ({
  bom: r.aprovado,
  refugo: r.refugado,
  fora: r.fora ?? 0,
  ops: r.ops,
  perda: r.perda,
  perdaRefugo: r.perdaRefugo ?? null,
  perdaFora: r.perdaFora ?? null,
});

export function segmentoProduzido(r: ResumoFamilia): Omit<SegmentoProduzido, "id" | "rotulo"> {
  return {
    pecas: Math.round(r.aprovado),
    ops: r.ops,
    refugo: r.refugado,
    fora: typeof r.fora === "number" ? r.fora : null,
    perda: r.perda,
    perdaRefugo: r.perdaRefugo ?? null,
    perdaFora: r.perdaFora ?? null,
    loteMedio: r.loteMedio,
  };
}

export function juntarTecnico(esp: ResumoFamilia, chapa: ResumoFamilia): Omit<SegmentoProduzido, "id" | "rotulo"> {
  const t = juntarTotais(totaisDe(esp), totaisDe(chapa));
  const cheiasE = esp.ops - esp.lotesDeLoteParcial;
  const cheiasT = chapa.ops - chapa.lotesDeLoteParcial;
  const somaLotes = (esp.loteMedio ?? 0) * (esp.loteMedio === null ? 0 : cheiasE) + (chapa.loteMedio ?? 0) * (chapa.loteMedio === null ? 0 : cheiasT);
  const lotes = (esp.loteMedio === null ? 0 : cheiasE) + (chapa.loteMedio === null ? 0 : cheiasT);
  return {
    pecas: Math.round(t.bom),
    ops: t.ops,
    refugo: t.refugo,
    fora: typeof esp.fora === "number" && typeof chapa.fora === "number" ? t.fora : null,
    perda: t.perda,
    perdaRefugo: t.perdaRefugo,
    perdaFora: t.perdaFora,
    loteMedio: lotes > 0 ? Math.round(somaLotes / lotes) : null,
  };
}

export function useProduzidoDoMes() {
  const [corpo, setCorpo] = useState<(CorpoProduzidoDoMes & { cache?: unknown }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    let vivo = true;
    fetch("/api/dw/produzido-do-mes", { cache: "no-store" })
      .then(async (r) => {
        const j = (await r.json()) as CorpoProduzidoDoMes & { cache?: unknown; erro?: string };
        if (!vivo) return;
        if (!r.ok) {

          setErro(r.status === 401 || r.status === 403 ? null : (j.erro ?? `HTTP ${r.status}`));
          setCorpo(null);
          return;
        }
        setCorpo(j);
        setErro(null);
      })
      .catch((e: unknown) => {
        if (vivo) setErro(e instanceof Error ? e.message : "sem conexão");
      });
    return () => {
      vivo = false;
    };
  }, [pedido]);

  const recarregar = useCallback(() => setPedido((n) => n + 1), []);

  const ok = corpo?.ok === true ? corpo : null;
  const segmentos: SegmentoProduzido[] | null = ok
    ? [
        { id: "seriados", rotulo: "Componentes seriados", ...segmentoProduzido(ok.resumo.seriados) },
        { id: "tecnico", rotulo: "Componentes técnicos", ...juntarTecnico(ok.resumo.tecnico, ok.resumo.chapa) },
      ]
    : null;

  return {
    corpo,
    geral: ok?.resumo.geral ?? null,
    segmentos,

    chapa: ok ? segmentoProduzido(ok.resumo.chapa) : null,
    de: ok?.de ?? null,
    ate: ok?.ate ?? null,
    falha: corpo && corpo.ok === false ? corpo.mensagem : erro,
    recarregar,
  };
}
