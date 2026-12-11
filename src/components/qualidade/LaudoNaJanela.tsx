"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { mensagemErroBanco } from "@/lib/supabase/erros";
import type { EnsaioRealizado, ResultadoTeste } from "@/lib/qualidade/types";
import DetalheEnsaio from "@/components/qualidade/DetalheEnsaio";
import Janela from "@/components/ui/Janela";
import { Carregando } from "@/components/ui/base";

const COLUNAS =
  "id, numero, familia, produto, op, outras_ops, tipo_material, fornecedor, cliente, data_texto, criado_em, arquivo, testes, observacoes_qualidade, caixa, testado, resultado_geral";

function paraEnsaio(r: Record<string, unknown>): EnsaioRealizado {
  return {
    id: r.id as string,
    numero: r.numero as string,
    familia: r.familia as string | null,
    produto: r.produto as string | null,
    op: r.op as string | null,
    tipoMaterial: (r.tipo_material as string | null) ?? null,
    fornecedor: (r.fornecedor as string | null) ?? null,
    cliente: (r.cliente as string | null) ?? null,
    outrasOps: (r.outras_ops as string[] | null) ?? [],
    data: (r.data_texto as string | null) ?? null,
    arquivo: (r.arquivo as string | null) ?? undefined,
    testes: (r.testes as ResultadoTeste[]) ?? [],
    observacoesQualidade: (r.observacoes_qualidade as string | null) ?? null,
    caixa: (r.caixa as string | null) ?? null,
    testado: (r.testado as boolean | null) ?? true,
    resultadoGeral: (r.resultado_geral as string | null) ?? null,
    criadoEm: (r.criado_em as string | null) ?? null,
  };
}

export default function LaudoNaJanela({
  id,
  rotulo,
  aoFechar,
  aoSalvar,
}: {
  id: string;

  rotulo: string;
  aoFechar: () => void;

  aoSalvar?: (ensaio: EnsaioRealizado) => void;
}) {
  const [ensaio, setEnsaio] = useState<EnsaioRealizado | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const r = await criarClienteNavegador().from("ensaios").select(COLUNAS).eq("id", id).maybeSingle();
      if (!vivo) return;
      if (r.error) setErro(mensagemErroBanco(r.error, "Não consegui abrir o laudo"));
      else if (!r.data) setErro("Este laudo não existe mais (foi excluído depois de a lista ser montada).");
      else setEnsaio(paraEnsaio(r.data as Record<string, unknown>));
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  return (
    <Janela
      titulo={ensaio ? `Laudo ${ensaio.numero}${ensaio.produto ? ` · ${ensaio.produto}` : ""}` : rotulo}
      aoFechar={aoFechar}
      acoes={
        <Link
          href={`/qualidade/consulta?ensaio=${encodeURIComponent(id)}`}
          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          title="Abrir este laudo na Consulta, com os vizinhos da lista"
        >
          Abrir na Consulta
        </Link>
      }
    >
      {erro ? (
        <p className="py-8 text-center text-sm text-rose-600 dark:text-rose-400">{erro}</p>
      ) : !ensaio ? (
        <Carregando oQue="o laudo" />
      ) : (
        <DetalheEnsaio
          ensaio={ensaio}
          onSalvo={(atualizado) => {
            setEnsaio(atualizado);
            aoSalvar?.(atualizado);
          }}
          onExcluido={() => {
            aoFechar();
            if (ensaio) aoSalvar?.(ensaio);
          }}
        />
      )}
    </Janela>
  );
}
