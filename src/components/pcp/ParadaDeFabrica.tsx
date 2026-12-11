"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { botao } from "@/components/ui/base";
import { usePergunta } from "@/components/ui/Pergunta";
import type { ParadaDeFabrica as Parada } from "@/lib/pcp/useParadaDeFabrica";
import type { FeriadoTrabalhado } from "@/lib/pcp/useFeriadoTrabalhado";
import { DIAS_DE_ANTECEDENCIA_DO_LEMBRETE, quantoFalta, rotuloDoFeriado, type LembreteDeFeriado } from "@/lib/pcp/lembreteDeFeriado";

const DIA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
export function diaPorExtensoBr(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${DIA_SEMANA[d.getDay()]}, ${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1
  ).padStart(2, "0")}/${d.getFullYear()}`;
}

export default function ParadaDeFabrica({
  maquinas,
  porDia,
  faltaMigracao,
  erro,
  podeEditar,
  onMarcar,
  onDesmarcar,
  onDesmarcarDia,
  hoje,
  lembretes,
  trabalhados,
  trabalhoFaltaMigracao,
  trabalhoErro,
  onTrabalhar,
  onDesfazerTrabalho,
}: {
  maquinas: readonly { centro: string; descricao: string }[];
  porDia: ReadonlyMap<string, Parada[]>;
  faltaMigracao: boolean;
  erro: string | null;
  podeEditar: boolean;
  onMarcar: (dia: string, centros: string[], motivo: string | null) => Promise<string | null>;
  onDesmarcar: (id: string) => Promise<string | null>;
  onDesmarcarDia: (dia: string) => Promise<string | null>;

  hoje: string;

  lembretes: readonly LembreteDeFeriado[];

  trabalhados: readonly FeriadoTrabalhado[];
  trabalhoFaltaMigracao: boolean;
  trabalhoErro: string | null;
  onTrabalhar: (dia: string, nome: string, observacao: string | null) => Promise<string | null>;
  onDesfazerTrabalho: (id: string) => Promise<string | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const [dia, setDia] = useState("");
  const [escolhidas, setEscolhidas] = useState<Set<string>>(new Set());
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const pergunta = usePergunta();
  const quadro = useRef<HTMLDivElement>(null);

  function abrirParadaDoDia(d: string, nome: string | null) {
    setAberto(true);
    setDia(d);
    if (nome) setMotivo(rotuloDoFeriado(nome));
    setAviso(null);
    requestAnimationFrame(() => quadro.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const [diaDoEndereco, setDiaDoEndereco] = useState<string | null>(null);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("parada");
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d)) {
      setDiaDoEndereco(d);
      setAberto(true);
      setDia(d);
      requestAnimationFrame(() => quadro.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, []);

  useEffect(() => {
    if (!diaDoEndereco) return;
    const l = lembretes.find((x) => x.dia === diaDoEndereco);
    if (l) {
      setMotivo((atual) => atual || rotuloDoFeriado(l.nome));
      setDiaDoEndereco(null);
    }
  }, [diaDoEndereco, lembretes]);

  /* eslint-enable react-hooks/set-state-in-effect */
  async function trabalhar(l: LembreteDeFeriado) {
    const observacao = await pergunta.pedirTexto({
      titulo: "A fábrica vai trabalhar neste feriado?",
      texto:
        `${l.texto}.\n\n` +
        "Confirmar cala este lembrete. Nada muda no plano: o dia continua contando como dia de trabalho, " +
        "como já conta hoje. Se depois a fábrica decidir parar, marque a parada normalmente.",
      rotulo: "Por quê (opcional, aparece na lista)",
      placeholder: "feriado trocado para outra data, pedido urgente…",
      sim: "Vamos trabalhar",
    });
    if (observacao === null) return;
    setAviso(await onTrabalhar(l.dia, l.nome, observacao || null));
  }

  async function desfazerTrabalho(t: FeriadoTrabalhado) {
    const ok = await pergunta.confirmar({
      titulo: "Desfazer a decisão?",
      texto:
        `Desfazer "a fábrica vai trabalhar" em ${diaPorExtensoBr(t.dia)}? ` +
        `O lembrete volta a aparecer quando o feriado estiver a ${DIAS_DE_ANTECEDENCIA_DO_LEMBRETE} dias ou menos, até alguém marcar a parada ou decidir de novo.`,
      sim: "Desfazer",
      perigo: true,
    });
    if (!ok) return;
    setAviso(await onDesfazerTrabalho(t.id));
  }

  const trabalhadosAFrente = useMemo(() => trabalhados.filter((t) => t.dia >= hoje), [trabalhados, hoje]);

  const dias = useMemo(
    () => [...porDia.entries()].filter(([d]) => d >= hoje).sort((a, b) => a[0].localeCompare(b[0])),
    [porDia, hoje]
  );
  const nomeDoCentro = useMemo(() => {
    const m = new Map(maquinas.map((x) => [x.centro, x.descricao]));
    return (c: string) => m.get(c) ?? c;
  }, [maquinas]);

  const quantasParadas = dias.reduce((s, [, l]) => s + l.length, 0);

  function alternar(centro: string) {
    setEscolhidas((atual) => {
      const novo = new Set(atual);
      if (novo.has(centro)) novo.delete(centro);
      else novo.add(centro);
      return novo;
    });
  }

  async function marcar() {
    setSalvando(true);
    setAviso(null);
    const e = await onMarcar(dia, [...escolhidas], motivo.trim() || null);
    setSalvando(false);
    if (e) {
      setAviso(e);
      return;
    }

    setEscolhidas(new Set());
    setMotivo("");
  }

  return (
    <div ref={quadro} className="space-y-2">
      {pergunta.janela}

      {lembretes.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-500/10">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            {lembretes.length === 1 ? "Feriado sem decisão de parada" : `${lembretes.length} feriados sem decisão de parada`}
          </p>
          <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
            O feriado do calendário não para as máquinas sozinho: até alguém marcar a parada, o plano conta o
            dia como dia de trabalho. Se a fábrica vai trabalhar (feriado trocado de data, por exemplo),
            confirme e o lembrete se cala.
          </p>
          <ul className="mt-2 space-y-1.5">
            {lembretes.map((l) => (
              <li key={l.dia} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-amber-950 dark:text-amber-100">
                  <span
                    className={`mr-2 inline-block h-2 w-2 rounded-full ${l.urgencia === "agora" ? "bg-rose-500" : "bg-amber-500"}`}
                    aria-hidden="true"
                  />
                  {l.texto}
                  <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">
                    {quantoFalta(l.faltamDias)}
                    {l.fimDeSemana ? `; pesa só nas máquinas que rodam ${l.diaDaSemana}` : ""}
                  </span>
                </span>
                {podeEditar && (
                  <span className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={faltaMigracao}
                      onClick={() => abrirParadaDoDia(l.dia, l.nome)}
                      className={botao("atencao", "pequeno")}
                    >
                      marcar a parada
                    </button>
                    <button
                      type="button"
                      disabled={trabalhoFaltaMigracao}
                      title={
                        trabalhoFaltaMigracao
                          ? "Falta rodar a migração 232-feriado-trabalhado.sql no banco"
                          : "Cala o lembrete deste dia sem marcar parada; o plano não muda"
                      }
                      onClick={() => void trabalhar(l)}
                      className={botao("calmo", "pequeno")}
                    >
                      a fábrica vai trabalhar
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          {podeEditar && trabalhoFaltaMigracao && (
            <p className="mt-2 text-xs text-amber-800 dark:text-amber-300">
              Para registrar que a fábrica vai trabalhar, falta rodar a migração{" "}
              <code className="font-mono">232-feriado-trabalhado.sql</code> no banco. Até lá, o lembrete só
              se cala marcando a parada.
            </p>
          )}
          {trabalhoErro && (
            <p className="mt-2 text-xs text-rose-700 dark:text-rose-300">
              Não consegui ler os feriados em que a fábrica vai trabalhar ({trabalhoErro}): algum lembrete
              acima pode já ter sido decidido.
            </p>
          )}
        </div>
      )}

    <div className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left"
      >
        <span className="text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
          Parada de fábrica
          <span className="ml-2 text-xs font-normal normal-case tracking-normal text-slate-500 dark:text-slate-400">
            {quantasParadas === 0
              ? "nenhum dia marcado à frente"
              : `${dias.length} dia(s) · ${quantasParadas} máquina(s) paradas`}
          </span>
        </span>
        <span className="text-xs text-slate-400">{aberto ? "fechar" : "abrir"}</span>
      </button>

      {aberto && (
        <div className="space-y-4 border-t border-slate-200 px-4 py-3 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            O dia marcado <strong>deixa de contar como dia útil</strong> para as máquinas
            escolhidas, e a fila delas empurra para o dia seguinte. Serve para feriado e para
            parada forçada por falta de pedido. Vale na hora, em todas as telas que calculam:
            não precisa publicar.
          </p>

          {faltaMigracao && (
            <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
              <strong>Ainda não consigo guardar a parada.</strong> Falta rodar a migração{" "}
              <code className="font-mono">115-parada-de-fabrica.sql</code> no banco. Até lá, a
              plataforma calcula como calculava antes, e o que você marcar aqui não é gravado.
            </p>
          )}
          {erro && (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
              Não consegui ler as paradas ({erro}). Enquanto isso, <strong>as telas não
              calculam</strong>: sem saber quais dias a fábrica para, toda data prometida sairia
              otimista.
            </p>
          )}
          {aviso && (
            <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-500/10 dark:text-red-300">
              {aviso}
            </p>
          )}

          {podeEditar && !faltaMigracao && (
            <div className="space-y-3 rounded-md border border-slate-200 p-3 dark:border-slate-800">
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Dia da parada
                  </span>
                  <input
                    type="date"
                    value={dia}
                    onChange={(e) => setDia(e.target.value)}
                    className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
                <label className="flex min-w-56 flex-1 flex-col gap-0.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Por quê (aparece na tela)
                  </span>
                  <input
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="feriado nacional, poucos pedidos, inventário…"
                    className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                  />
                </label>
              </div>

              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Máquinas que param
                  </span>
                  <button
                    type="button"
                    onClick={() => setEscolhidas(new Set(maquinas.map((m) => m.centro)))}
                    className="text-[11px] text-teal-700 underline decoration-dotted dark:text-teal-400"
                  >
                    todas
                  </button>
                  <button
                    type="button"
                    onClick={() => setEscolhidas(new Set())}
                    className="text-[11px] text-slate-500 underline decoration-dotted dark:text-slate-400"
                  >
                    nenhuma
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {maquinas.map((m) => (
                    <button
                      key={m.centro}
                      type="button"
                      onClick={() => alternar(m.centro)}
                      className={`rounded-md border px-2 py-1 text-xs transition ${
                        escolhidas.has(m.centro)
                          ? "border-rose-500 bg-rose-50 font-medium text-rose-800 dark:bg-rose-500/15 dark:text-rose-300"
                          : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {m.descricao}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={salvando || dia === "" || escolhidas.size === 0}
                onClick={marcar}
                className={botao("ruim", "medio")}
              >
                {salvando
                  ? "marcando…"
                  : `marcar parada${escolhidas.size > 0 ? ` em ${escolhidas.size} máquina(s)` : ""}`}
              </button>
            </div>
          )}

          {dias.length === 0 ? (
            <p className="text-xs text-slate-400">Nenhuma parada marcada de hoje em diante.</p>
          ) : (
            <ul className="space-y-2">
              {dias.map(([d, lista]) => (
                <li key={d} className="rounded-md border border-slate-200 p-2.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      {diaPorExtensoBr(d)}
                      {lista[0]?.motivo && (
                        <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                          {lista[0].motivo}
                        </span>
                      )}
                    </span>
                    <span className="text-xs text-slate-400">
                      {lista.length === maquinas.length && maquinas.length > 0
                        ? "a fábrica inteira"
                        : `${lista.length} de ${maquinas.length} máquinas`}
                      {podeEditar && (
                        <button
                          type="button"
                          onClick={async () => setAviso(await onDesmarcarDia(d))}
                          className="ml-2 underline decoration-dotted hover:text-rose-600"
                        >
                          desmarcar o dia
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {lista.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 text-[0.7rem] text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        {nomeDoCentro(p.centro)}
                        {podeEditar && (
                          <button
                            type="button"
                            title="esta máquina volta a produzir neste dia"
                            onClick={async () => setAviso(await onDesmarcar(p.id))}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {trabalhadosAFrente.length > 0 && (
            <div>
              <p className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Feriados em que a fábrica vai trabalhar (o lembrete está calado; o plano conta o dia normalmente)
              </p>
              <ul className="space-y-1">
                {trabalhadosAFrente.map((t) => (
                  <li
                    key={t.id}
                    className="flex flex-wrap items-baseline justify-between gap-2 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-800"
                  >
                    <span className="text-slate-700 dark:text-slate-300">
                      <strong className="font-medium">{diaPorExtensoBr(t.dia)}</strong>
                      {t.nome ? ` · ${t.nome}` : ""}
                      {t.observacao ? <span className="text-slate-500 dark:text-slate-400"> · {t.observacao}</span> : null}
                    </span>
                    {podeEditar && (
                      <button
                        type="button"
                        onClick={() => void desfazerTrabalho(t)}
                        className="text-slate-400 underline decoration-dotted hover:text-rose-600"
                      >
                        desfazer
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
    </div>
  );
}
