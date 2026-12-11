"use client";

import { useEffect, useState } from "react";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { botaoMiudo } from "@/components/ui/base";
import { dataHoraBr, decimal } from "@/lib/formato";

const ROTULO_DO_CAMPO: Record<string, string> = {
  velocidade: "velocidade",
  setup_min: "mesma ferramenta",
  parada_min: "troca de ferramenta",
  hora_inicio: "início do turno",
  jornada_horas: "jornada (h)",
  inicio_de_dia_min: "início do dia",
  fim_de_dia_min: "fim do dia",
  intercala_intervalo: "intercala intervalo",
  intervalo_min: "intervalo",
  sabado_inicio: "sábado (início)",
  sabado_fim: "sábado (fim)",
  domingo_inicio: "domingo (início)",
  domingo_fim: "domingo (fim)",
  descricao: "nome",
};

const ROTULO_DA_ORIGEM: Record<string, string> = {
  tela: "pela tela",
  calibracao: "pela Calibração do plano",
  observatorio: "pelo Observatório",
  migracao: "ponto de partida",
};

interface Mudanca {
  id: string;
  quando: string;
  quem: string | null;
  origem: string | null;
  campos: { campo: string; de: unknown; para: unknown }[];

  cadastro: boolean;
}

const valor = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "vazio";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "number") return decimal(v, 1);
  return String(v);
};

export default function HistoricoDeParametros({ centro }: { centro: string }) {
  const [linhas, setLinhas] = useState<Mudanca[] | null>(null);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const sb = criarClienteNavegador();
      const r = await sb
        .from("parametros_maquina_historico")
        .select("id, antes, depois, campos, mudado_em, mudado_por, origem")
        .eq("centro", centro)
        .neq("origem", "migracao")
        .order("mudado_em", { ascending: false })
        .limit(12);
      if (!vivo) return;

      if (r.error) {
        setLinhas([]);
        return;
      }
      const brutas = (r.data ?? []) as Record<string, unknown>[];
      const ids = [...new Set(brutas.map((l) => l.mudado_por).filter((x): x is string => typeof x === "string"))];
      const nomes = new Map<string, string>();
      if (ids.length) {
        const p = await sb.from("perfis").select("id, nome").in("id", ids);
        if (!vivo) return;
        for (const l of (p.data ?? []) as { id: string; nome: string | null }[]) if (l.nome) nomes.set(l.id, l.nome);
      }
      const pegar = (obj: unknown, campo: string) => (obj && typeof obj === "object" ? (obj as Record<string, unknown>)[campo] : undefined);
      setLinhas(
        brutas.map((l) => ({
          id: String(l.id),
          quando: String(l.mudado_em),
          quem: typeof l.mudado_por === "string" ? (nomes.get(l.mudado_por) ?? null) : null,
          origem: (l.origem as string | null) ?? null,
          cadastro: l.antes === null || l.antes === undefined,
          campos: ((l.campos as string[] | null) ?? []).map((c) => ({ campo: c, de: pegar(l.antes, c), para: pegar(l.depois, c) })),
        }))
      );
    })();
    return () => {
      vivo = false;
    };
  }, [centro]);

  if (!linhas || linhas.length === 0) return null;

  return (
    <div className="border-t border-slate-100 px-4 py-1.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className={botaoMiudo(aberto)}
        title="Toda gravação dos tempos desta máquina fica registrada: o que mudou, de quanto para quanto, quem e quando. Serve para entender por que a fila mudou de horário."
      >
        quem mudou os tempos ({linhas.length}) {aberto ? "▴" : "▾"}
      </button>
      {aberto && (
        <ul className="mt-1.5 space-y-0.5">
          {linhas.map((l) => (
            <li key={l.id} className="tabular-nums">
              <span className="text-slate-400">{dataHoraBr(l.quando)}</span>
              {l.quem && <> · {l.quem}</>}
              {" · "}
              {l.cadastro
                ? "cadastro criado"
                : l.campos.map((c) => `${ROTULO_DO_CAMPO[c.campo] ?? c.campo} ${valor(c.de)} → ${valor(c.para)}`).join("; ") || "sem mudança de valor"}
              {l.origem && ROTULO_DA_ORIGEM[l.origem] && <span className="text-slate-400"> · {ROTULO_DA_ORIGEM[l.origem]}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
