"use client";

import { Carregando, Secao } from "@/components/ui/base";
import { useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useRepeticoes } from "@/lib/projetos/useRepeticoes";
import { ESTADOS, nomeDaFicha, type Estado, type Ficha, nomeCompletoDoItem } from "@/lib/projetos/tipos";
import { textoDoMaterialSemVariante } from "@/lib/projetos/material";
import { diasUteisEntre, hojeLocal, ordenarFila, situacaoDoPrazo } from "@/lib/projetos/fila";
import { Cartao, Historia, MarcaUrgente, TOM_PRAZO, combina, dataBr, oQueProduzir } from "./comuns";

export default function Validacao() {
  const acesso = useAcessoDaTela("projetos.validacao", ["admin"]);
  const { fichas, feriados, carregado, tabelasExistem, mudarEstado, novaVersao } =
    useProjetos("abertas");

  const reps = useRepeticoes();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  const [decidindo, setDecidindo] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const hoje = hojeLocal();
  const aberto = (e: Estado) => ESTADOS[e].aberto;

  const aValidar = useMemo(
    () =>
      ordenarFila(fichas.filter((f) => f.estado === "aguardando_envio")).sort(
        (a, b) => Number(Boolean(b.urgente)) - Number(Boolean(a.urgente))
      ),
    [fichas]
  );
  const visiveis = useMemo(() => aValidar.filter((f) => combina(f, busca)), [aValidar, busca]);

  const resumo = useMemo(
    () => ({
      total: aValidar.length,
      urgentes: aValidar.filter((f) => f.urgente).length,
      atrasadas: aValidar.filter((f) => situacaoDoPrazo(f, hoje, aberto) === "atrasada").length,

      paradas3d: aValidar.filter(
        (f) => f.eng_fim && diasUteisEntre(f.eng_fim.slice(0, 10), hoje, feriados) >= 3
      ).length,
    }),
    [aValidar, hoje, feriados]
  );

  async function decidir(f: Ficha, saida: "aprovado" | "nova_versao") {
    setSalvando(f.id);
    setAviso(null);
    let erro: string | null = null;
    if (saida === "aprovado") {

      erro = await mudarEstado(f, "aguardando_retorno");
    } else {
      erro = await novaVersao(f, motivo.trim() || null);
    }
    setSalvando(null);
    if (erro) return setAviso(erro);
    setDecidindo(null);
    setMotivo("");
    setAviso(
      saida === "aprovado"
        ? "Variante aprovada. A ficha foi para Aguardando retorno cliente."
        : `Pedido de nova versão enviado para a aba Solicitações. Lá o comercial ajusta observação, fichas e peças ` +
          `e cria a versão ${f.versao + 1} da ficha ${f.ficha}. O sequencial não é consumido: mesmo número, versão nova.`
    );
  }

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        A validação de entrega é do comercial.
      </p>
    );
  }
  if (!tabelasExistem) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        Rode <code className="font-mono">63-engenharia-de-variantes.sql</code> no SQL Editor do
        Supabase.
      </p>
    );
  }

  const podeMexer = acesso.podeEditar;

  return (
    <div className="space-y-4">
      {aviso && (
        <p className="rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-800 dark:bg-teal-500/10 dark:text-teal-300">
          {aviso}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Cartao titulo="A validar" valor={resumo.total} sufixo="variantes" />
        <Cartao
          titulo="Paradas 3+ dias"
          valor={resumo.paradas3d}
          sufixo="esperando o comercial"
          tom={resumo.paradas3d > 0 ? "ruim" : "neutro"}
        />
        <Cartao
          titulo="Urgentes"
          valor={resumo.urgentes}
          sufixo="variantes"
          tom={resumo.urgentes > 0 ? "urgente" : "neutro"}
        />
        <Cartao
          titulo="Atrasadas"
          valor={resumo.atrasadas}
          sufixo="variantes"
          tom={resumo.atrasadas > 0 ? "ruim" : "neutro"}
        />
      </div>

      {reps.prontas.length > 0 && (
        <Secao
          titulo={`${reps.prontas.length} repetição(ões) pronta(s) na engenharia`}
          explica={
            <>
              A <strong>mesma variante</strong> já aprovada pelo cliente, refeita para referência. Não há veredito a
              pedir: o que falta é confirmar que a peça piloto <strong>saiu</strong>.
            </>
          }
        >
          <div className="mt-3 space-y-2">
            {reps.prontas.map((r) => {
              const mae = reps.maes.find((m) => m.ficha === r.ficha && m.versao === r.versao && m.seq === r.seq);
              return (
                <div key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <span className="font-mono text-sm tabular-nums text-slate-800 dark:text-slate-200">
                    {r.ficha}/{r.versao}-{r.seq}
                    <span className="ml-1 text-xs text-slate-400">{r.numero}ª rep.</span>
                  </span>
                  {mae && (
                    <>
                      <span className="text-sm text-slate-700 dark:text-slate-300">{mae.cliente}</span>
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{mae.variante_comercial}</span>
                      <span className="text-xs text-slate-500">{textoDoMaterialSemVariante(mae)}</span>
                    </>
                  )}
                  <span className="text-xs text-slate-400">
                    {[r.qtd_prancheta ? `${r.qtd_prancheta} prancheta${r.qtd_prancheta === 1 ? "" : "s"}` : null,
                      r.qtd_provas ? `${r.qtd_provas} peça${r.qtd_provas === 1 ? "" : "s"} ${r.tamanho_provas ?? ""}`.trim() : null,
                    ].filter(Boolean).join(" · ")}
                  </span>
                  {r.eng_responsavel && <span className="text-xs text-slate-400">projetista {r.eng_responsavel}</span>}
                  <button
                    type="button"
                    disabled={salvando === r.id || !acesso.podeEditar}
                    onClick={async () => {
                      setSalvando(r.id);
                      setAviso(null);

                      const erro = await reps.entregarRepeticao({ idReal: r.id });
                      setSalvando(null);
                      if (erro) setAviso(erro);
                    }}
                    className="ml-auto rounded-md bg-teal-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
                  >
                    {salvando === r.id ? "…" : "A peça piloto saiu"}
                  </button>
                </div>
              );
            })}
          </div>
        </Secao>
      )}

      {aValidar.length > 3 && (
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="filtrar…"
          className="w-full max-w-md rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      )}

      {visiveis.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm dark:border-slate-800 dark:bg-slate-950">
          <p className="font-medium text-slate-800 dark:text-slate-200">
            {aValidar.length === 0
              ? "Nenhuma variante esperando validação."
              : `Nenhuma das ${aValidar.length} casa com “${busca}”.`}
          </p>
          {aValidar.length === 0 && (
            <p className="mt-2 text-slate-500 dark:text-slate-400">
              Quando a engenharia der uma variante como <strong>finalizada</strong> na Programação Engenharia,
              ela aparece aqui para o comercial conferir antes de a peça piloto ir ao cliente.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visiveis.map((f) => {
            const s = situacaoDoPrazo(f, hoje, aberto);
            const parada = f.eng_fim
              ? diasUteisEntre(f.eng_fim.slice(0, 10), hoje, feriados)
              : null;
            return (

              <div
                key={f.id}
                className={`rounded-lg border bg-white p-4 dark:bg-slate-950 ${
                  f.urgente
                    ? "border-rose-300 dark:border-rose-800"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                      {nomeDaFicha(f)}
                    </span>
                    <MarcaUrgente urgente={f.urgente} />
                    <span className="ml-2 text-sm text-slate-700 dark:text-slate-300">
                      {f.cliente}
                      {f.marca ? ` · ${f.marca}` : ""}
                    </span>
                  </div>

                  <span className={`text-sm tabular-nums ${TOM_PRAZO[s]}`}>
                    pedida para {dataBr(f.data_solicitada ?? f.entrega_prevista)}
                  </span>
                </div>

                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  {textoDoMaterialSemVariante(f) || nomeCompletoDoItem(f)}
                </p>
                <p className="text-base font-medium text-slate-900 dark:text-slate-100">
                  {f.variante_comercial}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {oQueProduzir(f)}
                  {f.eng_responsavel ? ` · projetista ${f.eng_responsavel}` : ""}
                </p>

                {parada !== null && parada >= 3 && (
                  <p className="mt-1 text-xs font-medium text-rose-700 dark:text-rose-400">
                    Finalizada há {parada} dias úteis e ainda não validada.
                  </p>
                )}

                {f.observacoes?.trim() && (
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-medium">obs:</span> {f.observacoes}
                  </p>
                )}

                <p className="mt-1.5">
                  <Historia f={f} />
                </p>

                {podeMexer && decidindo !== f.id && (
                  <button
                    type="button"
                    onClick={() => {
                      setDecidindo(f.id);
                      setMotivo("");
                    }}
                    className="mt-3 rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
                  >
                    Validar esta variante
                  </button>
                )}

                {decidindo === f.id && (
                  <div className="mt-3 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900">
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      A engenharia entregou esta variante. O que o comercial decide?
                    </p>

                    <input
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      placeholder="motivo (opcional, mas ajuda quem refizer)"
                      className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-950"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={salvando === f.id}
                        onClick={() => decidir(f, "aprovado")}
                        className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
                        title="A variante serve. A peça piloto vai ao cliente e a ficha passa a esperar o retorno."
                      >
                        {salvando === f.id ? "…" : "Aprovado, enviar ao cliente"}
                      </button>
                      <button
                        type="button"
                        disabled={salvando === f.id}
                        onClick={() => decidir(f, "nova_versao")}
                        className="rounded-md border border-amber-500 px-3 py-2 text-sm font-medium text-amber-800 transition hover:bg-amber-50 disabled:opacity-40 dark:text-amber-300 dark:hover:bg-amber-500/10"
                        title="A versão atual fica registrada como reprovada e o pedido de versão nova vai para a aba Solicitações, onde o comercial ajusta e cria a ficha."
                      >
                        Reprovado internamente, fazer nova versão
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecidindo(null)}
                        className="px-2 py-2 text-sm text-slate-500 underline dark:text-slate-400"
                      >
                        cancelar
                      </button>
                    </div>

                    <p className="text-[0.7rem] text-slate-500 dark:text-slate-400">
                      <strong>Precisa de repetição</strong> cria a versão{" "}
                      {(f.versao ?? 1) + 1} desta ficha e manda de volta à engenharia — a versão
                      atual fica no histórico, com o motivo. <strong>Encerra</strong> não tem volta.
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="text-xs text-slate-400">
        Esta tela é o <strong>ok do comercial</strong> sobre o que a engenharia entregou — e a data
        desse ok fica registrada. O veredito do <strong>cliente</strong> (aprovou, reprovou) é
        depois, na aba <strong>Aguardando retorno cliente</strong>.
      </p>
    </div>
  );
}
