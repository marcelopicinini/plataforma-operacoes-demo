"use client";

import { useMemo, useState } from "react";
import {
  lerCusto,
  lerHoras,
  problemasDoFechamento,
  type ChamadoVivo,
  type EstadoChamado,
} from "@/lib/manutencao/chamadoVivo";
import { chaveEquipamento } from "@/lib/manutencao/equipamentos";
import { useTecnicoAtual } from "@/lib/manutencao/useChamadosVivos";
import { useEquipamentos } from "@/lib/manutencao/useEquipamentos";
import { useTecnicos } from "@/lib/manutencao/useTecnicos";
import { tecnicoDoUsuario } from "@/lib/manutencao/minhasDemandas";
import { useSessao } from "@/lib/perfil/useSessao";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import type { Pergunta } from "@/components/ui/Pergunta";

export const MAXIMO_DE_APOIOS = 2;

export type FormDoFechamento = {

  apoios: string[];
  realizadoEm: string;
  servicoRealizado: string;
  custoEstimado: string;
  horasTrabalhadas: string;

  local: string;
};

const paraCampo = (n: number | null) => (n === null ? "" : String(n).replace(".", ","));

export function formDoChamado(c: ChamadoVivo): FormDoFechamento {
  const hojeIso = new Date().toISOString().slice(0, 10);
  if (c.estado === "concluido") {
    return {
      realizadoEm: c.realizadoEm ? c.realizadoEm.toISOString().slice(0, 10) : hojeIso,
      servicoRealizado: c.servicoRealizado ?? "",
      custoEstimado: paraCampo(c.custoEstimado),
      horasTrabalhadas: paraCampo(c.horasTrabalhadas),
      local: c.local,
      apoios: c.tecnicosApoio,
    };
  }
  return {
    apoios: c.tecnicosApoio,
    realizadoEm: hojeIso,
    servicoRealizado: "",
    custoEstimado: "",
    horasTrabalhadas: "",
    local: c.local,
  };
}

export function useQuemTrabalha() {
  const { tecnico: tecnicoDoSeletor, escolher, carregado } = useTecnicoAtual();
  const cadastro = useTecnicos();
  const { sessao } = useSessao();
  const tecnicoVinculado = useMemo(
    () => tecnicoDoUsuario(cadastro.tecnicos, sessao?.usuarioId),
    [cadastro.tecnicos, sessao?.usuarioId]
  );
  return {
    tecnico: tecnicoDoSeletor ?? tecnicoVinculado,
    tecnicoVinculado,
    escolher,
    carregado,
    cadastro,
  };
}

export function useEquipamentosParaCorrigir(chamados: ChamadoVivo[]): string[] {
  const { ativos, tabelaExiste } = useEquipamentos();
  return useMemo(() => {
    if (tabelaExiste && ativos.length > 0) return ativos;
    const contagem = new Map<string, { rotulo: string; n: number }>();
    for (const c of chamados) {
      const texto = c.local.trim();
      if (!texto) continue;
      const chave = chaveEquipamento(texto);
      const atual = contagem.get(chave);
      if (atual) atual.n++;
      else contagem.set(chave, { rotulo: texto, n: 1 });
    }
    return [...contagem.values()].sort((a, b) => b.n - a.n).map((x) => x.rotulo);
  }, [tabelaExiste, ativos, chamados]);
}

export default function GavetaDoFechamento({
  c,
  tecnico,
  salvando,
  executar,
  avisar,
  pergunta,
  equipamentos,
  apoiosPossiveis,
  aoTerminar,
}: {
  c: ChamadoVivo;

  tecnico: string | null;
  salvando: boolean;

  executar: (mudanca: Record<string, unknown>) => Promise<string | null>;

  avisar: (texto: string) => void;
  pergunta: Pergunta;
  equipamentos: string[];

  apoiosPossiveis: string[] | null;

  aoTerminar: (erro: string | null) => void;
}) {

  const [form, setForm] = useState<FormDoFechamento>(() => formDoChamado(c));

  async function travar(estado: EstadoChamado) {

    const oQue = await pergunta.pedirTexto({
      titulo: estado === "aguardando_peca" ? "Aguardando peça" : "Aguardando fornecedor",
      texto: estado === "aguardando_peca" ? "Qual peça está faltando?" : "Qual fornecedor?",
      sim: "Travar chamado",
    });
    if (oQue === null) return;
    const erro = await executar({
      estado,
      aguardando_o_que: oQue.trim() || null,
      aguardando_desde: new Date().toISOString(),
      tecnico: tecnico ?? c.tecnico,
    });

    aoTerminar(erro);
  }

  async function salvarFechamento() {
    const jaConcluido = c.estado === "concluido";

    const autor = jaConcluido ? c.tecnico ?? tecnico : tecnico;

    const problemas = problemasDoFechamento({ ...form, tecnico: autor ?? "" }, new Date());
    if (problemas.length > 0) {
      avisar(problemas.join(" "));
      return;
    }

    const erro = await executar({

      ...(jaConcluido ? {} : { estado: "concluido", fechado_em: new Date().toISOString() }),
      realizado_em: form.realizadoEm,
      servico_realizado: form.servicoRealizado.trim(),
      custo_estimado: lerCusto(form.custoEstimado),
      horas_trabalhadas: lerHoras(form.horasTrabalhadas),

      tecnicos_apoio: form.apoios.filter((n) => n && n !== autor).slice(0, MAXIMO_DE_APOIOS),

      ...(form.local.trim() && form.local.trim() !== c.local ? { local: form.local.trim() } : {}),
      tecnico: autor,
    });

    if (!jaConcluido) {
      fetch("/api/manutencao/avisar-conclusao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id }),
      }).catch(() => {});
    }

    aoTerminar(erro);
  }

  const executor = c.tecnico ?? tecnico;

  return (
    <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">

      <label className="mb-3 block text-sm">
        <span className="text-slate-600 dark:text-slate-400">
          Equipamento <span className="text-slate-400">(corrija se veio errado)</span>
        </span>
        <div className="mt-1">
          <CampoComSugestao
            valor={form.local}
            onChange={(v) => setForm((f) => ({ ...f, local: v }))}
            opcoes={equipamentos}
            placeholder="Clique para ver a lista"
          />
        </div>
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">
          <span className="text-slate-600 dark:text-slate-400">Data do serviço</span>
          <input
            type="date"
            value={form.realizadoEm}
            onChange={(e) => setForm((f) => ({ ...f, realizadoEm: e.target.value }))}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>

        <label className="text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            Horas trabalhadas <span className="text-slate-400">(0 vale)</span>
          </span>
          <input
            inputMode="decimal"
            value={form.horasTrabalhadas}
            onChange={(e) => setForm((f) => ({ ...f, horasTrabalhadas: e.target.value }))}
            placeholder="1,5"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
        <label className="text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            Custo estimado <span className="text-slate-400">(0 vale)</span>
          </span>
          <input
            inputMode="decimal"
            value={form.custoEstimado}
            onChange={(e) => setForm((f) => ({ ...f, custoEstimado: e.target.value }))}
            placeholder="0,00"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      </div>
      <label className="mt-3 block text-sm">
        <span className="text-slate-600 dark:text-slate-400">O que foi feito</span>
        <textarea
          value={form.servicoRealizado}
          onChange={(e) => setForm((f) => ({ ...f, servicoRealizado: e.target.value }))}
          rows={3}
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
        />
      </label>

      {apoiosPossiveis && (
        <div className="mt-3 text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            Executou junto? <span className="text-slate-400">(opcional, até {MAXIMO_DE_APOIOS})</span>
          </span>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {apoiosPossiveis
              .filter((nome) => nome !== executor)
              .map((nome) => {
                const escolhido = form.apoios.includes(nome);
                const cheio = form.apoios.length >= MAXIMO_DE_APOIOS;
                return (
                  <button
                    key={nome}
                    type="button"
                    aria-pressed={escolhido}
                    disabled={!escolhido && cheio}
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        apoios: escolhido ? f.apoios.filter((n) => n !== nome) : [...f.apoios, nome],
                      }))
                    }
                    className={`rounded-full border px-3 py-1 text-xs transition ${
                      escolhido
                        ? "border-teal-500 bg-teal-50 font-medium text-teal-800 dark:bg-teal-500/10 dark:text-teal-300"
                        : "border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {escolhido ? "✓ " : ""}
                    {nome}
                  </button>
                );
              })}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {form.apoios.length === 0
              ? `Serviço só de ${executor ?? "quem fechar"}.`
              : `${1 + form.apoios.length} executores: ${[executor, ...form.apoios].filter(Boolean).join(", ")}.`}
          </p>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={salvando}
          onClick={salvarFechamento}
          className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700 disabled:opacity-40"
        >
          {salvando ? "Gravando…" : c.estado === "concluido" ? "Salvar correção" : "Concluir chamado"}
        </button>
        {c.estado !== "concluido" && c.estado !== "aguardando_peca" && (
          <button
            type="button"
            disabled={salvando}
            onClick={() => travar("aguardando_peca")}
            className="rounded-md border border-amber-400 px-3 py-2 text-sm text-amber-700 transition hover:bg-amber-50 disabled:opacity-40 dark:text-amber-400 dark:hover:bg-amber-500/10"
          >
            Aguardando peça
          </button>
        )}
        {c.estado !== "concluido" && c.estado !== "aguardando_fornecedor" && (
          <button
            type="button"
            disabled={salvando}
            onClick={() => travar("aguardando_fornecedor")}
            className="rounded-md border border-amber-400 px-3 py-2 text-sm text-amber-700 transition hover:bg-amber-50 disabled:opacity-40 dark:text-amber-400 dark:hover:bg-amber-500/10"
          >
            Aguardando fornecedor
          </button>
        )}
      </div>
    </div>
  );
}
