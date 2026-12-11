"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Janela from "@/components/ui/Janela";
import { usePergunta } from "@/components/ui/Pergunta";
import { Aviso, Carregando, botao } from "@/components/ui/base";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { dataBr, dataHoraBr } from "@/lib/formato";
import { EH_ADMIN_GESTOR_OU_MANUTENCAO } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { COLUNAS_COMPLETAS, converter, gravarMudanca } from "@/lib/manutencao/useChamadosVivos";
import { concluidoRecente, estaTravado, estaVivo, mudancaAoAssumir, type ChamadoVivo } from "@/lib/manutencao/chamadoVivo";
import GavetaDoFechamento, { useEquipamentosParaCorrigir, useQuemTrabalha } from "./GavetaDoFechamento";
import FotosDaNrNoChamado from "./FotosDaNrNoChamado";
import { FotosDoChamado } from "./FotosDoChamado";

const ESTADO: Record<string, string> = {
  aberto: "Aberto",
  em_andamento: "Em andamento",
  aguardando_peca: "Esperando peça",
  aguardando_fornecedor: "Esperando fornecedor",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

const iso = (d: Date | null) => (d ? d.toISOString() : null);

function Campo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{rotulo}</p>
      <div className="text-sm text-slate-800 dark:text-slate-100">{children}</div>
    </div>
  );
}

export default function ChamadoNaJanela({
  id,
  aoFechar,
  aoMudar,
  comGaveta = false,
}: {
  id: string;
  aoFechar: () => void;

  aoMudar?: () => void;

  comGaveta?: boolean;
}) {
  const [c, setC] = useState<ChamadoVivo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [gaveta, setGaveta] = useState(comGaveta);
  const pergunta = usePergunta();

  const acesso = useAcessoDaTela("manutencao.tecnico", EH_ADMIN_GESTOR_OU_MANUTENCAO);
  const quem = useQuemTrabalha();
  const tecnico = quem.tecnico;
  const equipamentos = useEquipamentosParaCorrigir(c ? [c] : []);

  const ler = useCallback(async () => {
    const { data, error } = await criarClienteNavegador()
      .from("manutencao_chamados")
      .select(COLUNAS_COMPLETAS)
      .eq("id", id)
      .maybeSingle();
    if (error) return { erro: error.message, chamado: null };
    if (!data) return { erro: "Chamado não encontrado (ou sem acesso a ele).", chamado: null };
    return { erro: null, chamado: converter(data as unknown as Parameters<typeof converter>[0]) };
  }, [id]);

  useEffect(() => {
    let vivo = true;
    void ler().then((r) => {
      if (!vivo) return;
      setErro(r.erro);
      setC(r.chamado);
    });
    return () => {
      vivo = false;
    };
  }, [ler]);

  async function executar(mudanca: Record<string, unknown>): Promise<string | null> {
    setSalvando(true);
    const falha = await gravarMudanca(id, mudanca);
    setAviso(falha);
    if (!falha) {
      const r = await ler();
      if (r.chamado) setC(r.chamado);
      aoMudar?.();
    }
    setSalvando(false);
    return falha;
  }

  async function assumir(chamado: ChamadoVivo) {
    if (!tecnico) {
      setAviso("Escolha quem você é antes de assumir um chamado.");
      return;
    }

    await executar(mudancaAoAssumir(chamado, tecnico, new Date()));
  }

  const podeMexer =
    !!c && acesso.carregado && acesso.podeVer && quem.carregado && (estaVivo(c) || concluidoRecente(c, new Date()));
  const meu = !!c && tecnico !== null && c.tecnico === tecnico;
  const { ativos: tecnicosAtivos, tabelaExiste: tabelaDeTecnicos } = quem.cadastro;

  return (
    <Janela
      titulo={c ? `${c.local.trim() || "sem local"}${c.setor ? ` · ${c.setor}` : ""}` : "Chamado"}
      aoFechar={aoFechar}
      largura="max-w-2xl"
      acoes={

        <Link
          href={`/manutencao/tecnico?chamado=${encodeURIComponent(id)}`}
          className="inline-flex min-h-10 items-center rounded-md border border-slate-300 px-3 text-xs text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Abrir no Controle de atividades
        </Link>
      }
    >
      {pergunta.janela}
      {erro ? (
        <p className="text-sm text-red-600 dark:text-red-400">{erro}</p>
      ) : !c ? (
        <Carregando oQue="o chamado" />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {ESTADO[c.estado] ?? c.estado}
            </span>
            {c.urgencia && (
              <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">urgência {c.urgencia}</span>
            )}
            {c.tipo && <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{c.tipo}</span>}
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">{c.descricao || "(sem descrição)"}</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
            <Campo rotulo="Aberto em">{dataHoraBr(iso(c.abertoEm))}</Campo>
            <Campo rotulo="Solicitante">{c.solicitante || "—"}</Campo>
            <Campo rotulo="Técnico">
              {c.tecnico || "sem dono"}
              {c.tecnicosApoio.length ? <span className="block text-xs text-slate-400">apoio: {c.tecnicosApoio.join(", ")}</span> : null}
            </Campo>
            {c.iniciadoEm && <Campo rotulo="Iniciado em">{dataHoraBr(iso(c.iniciadoEm))}</Campo>}
            {c.dataProgramada && <Campo rotulo="Programado para">{dataBr(iso(c.dataProgramada))}</Campo>}
            {estaTravado(c) && (
              <Campo rotulo={c.estado === "aguardando_peca" ? "Esperando peça" : "Esperando fornecedor"}>
                {c.aguardandoOQue || "—"}
                {c.aguardandoDesde && <span className="block text-xs text-slate-400">desde {dataHoraBr(iso(c.aguardandoDesde))}</span>}
              </Campo>
            )}
            {c.fechadoEm && <Campo rotulo="Fechado em">{dataHoraBr(iso(c.fechadoEm))}</Campo>}
          </div>
          {c.servicoRealizado && (
            <Campo rotulo="Serviço realizado">
              <p className="whitespace-pre-wrap">{c.servicoRealizado}</p>
            </Campo>
          )}

          {c.origemId?.startsWith("nr:") && <FotosDaNrNoChamado chamadoId={c.id} />}

          <FotosDoChamado chamadoId={c.id} podeEnviar podeApagar={acesso.podeEditar} />

          {podeMexer && (
            <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
              <Aviso tom="ruim" texto={aviso} />

              {!tecnico && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-amber-700 dark:text-amber-400">Quem está trabalhando?</span>
                  {tecnicosAtivos.map((n) => (
                    <button key={n} type="button" onClick={() => quem.escolher(n)} className={`min-h-10 ${botao("calmo", "medio")}`}>
                      {n}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-2">

                {c.estado !== "concluido" && !(c.estado === "em_andamento" && meu) && (
                  <button type="button" disabled={salvando} onClick={() => assumir(c)} className={`min-h-10 ${botao("firme", "medio")}`}>
                    {c.estado === "em_andamento" ? "Passar para mim" : c.tecnico === tecnico ? "Começar" : "Assumir"}
                  </button>
                )}
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => setGaveta((g) => !g)}
                  className={`min-h-10 ${botao("calmo", "medio")}`}
                >
                  {gaveta ? "Fechar" : c.estado === "concluido" ? "Corrigir" : "Concluir ou travar"}
                </button>
              </div>
              {gaveta && (
                <GavetaDoFechamento

                  key={c.estado}
                  c={c}
                  tecnico={tecnico}
                  salvando={salvando}
                  executar={executar}
                  avisar={setAviso}
                  pergunta={pergunta}
                  equipamentos={equipamentos}
                  apoiosPossiveis={tabelaDeTecnicos && tecnicosAtivos.length > 1 ? tecnicosAtivos : null}

                  aoTerminar={(falha) => {
                    if (!falha) setGaveta(false);
                  }}
                />
              )}
            </div>
          )}
        </div>
      )}
    </Janela>
  );
}
