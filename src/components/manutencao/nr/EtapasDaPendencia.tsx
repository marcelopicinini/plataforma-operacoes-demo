"use client";

import { useState } from "react";
import ComboBox from "@/components/ui/ComboBox";
import { Aviso, Campo, INPUT, botao } from "@/components/ui/base";
import { classificarAcao, etapasPorPendencia, valorDaEtapa, type EtapaDaPendencia, type TipoDeEtapa } from "@/lib/nr/etapas";
import { STATUS_PENDENCIA, type Pendencia, type StatusPendencia } from "@/lib/nr/tipos";
import type { NrDaTela } from "@/lib/nr/useNr";
import { numeroDigitado, valorEmTexto } from "./PainelDaPendencia";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const OPCOES_DE_STATUS = STATUS_PENDENCIA.map((s) => ({ value: s.id, label: s.rotulo }));
const NOME: Record<TipoDeEtapa, { titulo: string; ajuda: string }> = {
  fisica: { titulo: "1ª etapa · física", ajuda: "o que anda sozinho: proteção, anti-dedos, retenção, guarda-corpo, placa" },
  eletrica: { titulo: "2ª etapa · elétrica", ajuda: "o que espera a adequação elétrica da máquina" },
};

export default function EtapasDaPendencia({ p, nr, hoje, podeEditar }: { p: Pendencia; nr: NrDaTela; hoje: string; podeEditar: boolean }) {
  if (nr.base.etapasDisponivel === false) return null;
  const etapas = etapasPorPendencia(nr.base.etapasDasPendencias ?? []).get(p.id) ?? {};
  const sugestao = classificarAcao(p.acaoProposta);
  const duas = !!etapas.fisica && !!etapas.eletrica;
  const uma = !duas && (!!etapas.fisica || !!etapas.eletrica);
  return (
    <div className="rounded-md border border-slate-200 p-3 dark:border-slate-800">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="font-medium text-slate-700 dark:text-slate-200">{duas ? "As duas etapas" : uma ? "Etapa única" : "Etapas"}</p>

        {duas && podeEditar && <JuntarEtapas fisica={etapas.fisica!} eletrica={etapas.eletrica!} nr={nr} />}
      </div>
      <div className="space-y-3">
        {(["fisica", "eletrica"] as const).map((tipo) => {
          const e = etapas[tipo];
          return e ? (
            <FormDaEtapa key={e.id} e={e} nr={nr} hoje={hoje} podeEditar={podeEditar} />
          ) : uma ? (
            <div key={tipo} className="flex flex-wrap items-center gap-2 text-slate-500">
              {podeEditar && (
                <CriarEtapa
                  tipo={tipo}
                  pendenciaId={p.id}
                  nr={nr}
                  rotulo={`separar: criar a etapa ${tipo === "fisica" ? "física" : "elétrica"}`}
                  oQue={(tipo === "fisica" ? sugestao.fisicas : sugestao.eletricas).join(" + ")}
                  horas={tipo === "fisica" && sugestao.fisicas.length ? sugestao.horas : null}
                  material={tipo === "fisica" && sugestao.fisicas.length ? sugestao.material : null}
                />
              )}
            </div>
          ) : (
            <div key={tipo} className="flex flex-wrap items-center gap-2 text-slate-500">
              <span className="font-medium text-slate-600 dark:text-slate-300">{NOME[tipo].titulo}:</span> não tem.
              {podeEditar && (
                <CriarEtapa
                  tipo={tipo}
                  pendenciaId={p.id}
                  nr={nr}
                  oQue={(tipo === "fisica" ? sugestao.fisicas : sugestao.eletricas).join(" + ")}
                  horas={tipo === "fisica" && sugestao.fisicas.length ? sugestao.horas : null}
                  material={tipo === "fisica" && sugestao.fisicas.length ? sugestao.material : null}
                />
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        {uma
          ? "Etapa única: a pendência fecha quando ela estiver concluída. "
          : "A pendência só fecha quando as duas etapas estiverem concluídas (ou não se aplicarem). "}
        O valor físico é só o material (estimativa até entrar a cotação). As horas são da equipe interna e não entram como custo.
      </p>
    </div>
  );
}

function JuntarEtapas({ fisica, eletrica, nr }: { fisica: EtapaDaPendencia; eletrica: EtapaDaPendencia; nr: NrDaTela }) {
  const [aberto, setAberto] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  const juntar = async (fica: EtapaDaPendencia, sai: EtapaDaPendencia) => {
    setGravando(true);
    setMsg(await nr.removerEtapa(sai, fica));
    setGravando(false);
  };
  if (!aberto)
    return (
      <button type="button" className={botao("calmo", "pequeno")} onClick={() => setAberto(true)} title="Quando não dá para fazer em duas vezes: as duas viram uma etapa só.">
        juntar numa etapa só
      </button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2 text-slate-500">
      <span>Fica qual?</span>
      <button type="button" disabled={gravando} className={botao("firme", "pequeno")} onClick={() => void juntar(fisica, eletrica)} title="A elétrica entra na física: a pendência anda no plano da 1ª etapa, sem a chip 'a elétrica vem depois'.">
        a física (com a elétrica dentro)
      </button>
      <button type="button" disabled={gravando} className={botao("firme", "pequeno")} onClick={() => void juntar(eletrica, fisica)} title="A física entra na elétrica: a pendência vai junto com a adequação elétrica da máquina.">
        a elétrica (com a física dentro)
      </button>
      <button type="button" className={botao("calmo", "pequeno")} onClick={() => setAberto(false)}>
        cancelar
      </button>
      {msg && <Aviso tom="ruim" texto={msg} />}
    </div>
  );
}

function RemoverEtapa({ e, nr }: { e: EtapaDaPendencia; nr: NrDaTela }) {
  const [confirmando, setConfirmando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!confirmando)
    return (
      <button type="button" className={botao("calmo", "pequeno")} onClick={() => setConfirmando(true)}>
        remover esta etapa
      </button>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-slate-500">
      Remover a etapa {e.tipo === "fisica" ? "física" : "elétrica"} e o que está escrito nela?
      <button type="button" className={botao("firme", "pequeno")} onClick={async () => setMsg(await nr.removerEtapa(e, null))}>
        remover
      </button>
      <button type="button" className={botao("calmo", "pequeno")} onClick={() => setConfirmando(false)}>
        cancelar
      </button>
      {msg && <Aviso tom="ruim" texto={msg} />}
    </span>
  );
}

function CriarEtapa({ tipo, pendenciaId, nr, oQue, horas, material, rotulo }: { tipo: TipoDeEtapa; pendenciaId: string; nr: NrDaTela; oQue: string; horas: number | null; material: number | null; rotulo?: string }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <>
      <button
        type="button"
        className={botao("calmo", "pequeno")}
        title={oQue ? `Nasce com: ${oQue}` : "Nasce em branco: escreva o que fazer."}
        onClick={async () => setMsg(await nr.salvarEtapa({ pendenciaId, tipo }, { oQue, horas, material }))}
      >
        {rotulo ?? `criar a etapa ${tipo === "fisica" ? "física" : "elétrica"}`}
      </button>
      {msg && <Aviso tom="ruim" texto={msg} />}
    </>
  );
}

function FormDaEtapa({ e, nr, hoje, podeEditar }: { e: EtapaDaPendencia; nr: NrDaTela; hoje: string; podeEditar: boolean }) {
  const inicial = () => ({
    oQue: e.oQue,
    status: e.status,
    responsavel: e.responsavel ?? "",
    prazo: e.prazo ?? "",
    horas: e.horas === null ? "" : String(e.horas).replace(".", ","),
    material: valorEmTexto(e.material),
    valor: valorEmTexto(e.valor),
    concluidaEm: e.concluidaEm ?? "",
    observacao: e.observacao ?? "",
  });
  const [f, setF] = useState(inicial);
  const [msg, setMsg] = useState<{ tom: "ok" | "ruim"; texto: string } | null>(null);
  const so = !podeEditar;
  const fisica = e.tipo === "fisica";
  const horas = numeroDigitado(f.horas);
  const material = numeroDigitado(f.material);
  const valor = numeroDigitado(f.valor);
  const estimado = valorDaEtapa({ valor: Number.isNaN(valor as number) ? null : valor, horas: Number.isNaN(horas as number) ? null : horas, material: Number.isNaN(material as number) ? null : material });

  async function gravar() {
    if ([horas, material, valor].some((v) => Number.isNaN(v))) return setMsg({ tom: "ruim", texto: "Horas, metal e valor precisam ser números (ex.: 12,5 e 1.200,00)." });
    const mudanca = {
      oQue: f.oQue.trim(),
      status: f.status as StatusPendencia,
      responsavel: f.responsavel.trim() || null,
      prazo: f.prazo || null,
      horas,
      material,
      valor,
      concluidaEm: f.status === "concluido" ? f.concluidaEm || hoje : f.concluidaEm || null,
      observacao: f.observacao.trim() || null,
    };
    const so: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(mudanca)) if (String(v ?? "") !== String((e as unknown as Record<string, unknown>)[k] ?? "")) so[k] = v;
    if (!Object.keys(so).length) return setMsg({ tom: "ok", texto: "Nada mudou." });
    const erro = await nr.salvarEtapa(e, so);
    setMsg(erro ? { tom: "ruim", texto: erro } : { tom: "ok", texto: "Etapa gravada." });
  }

  return (
    <div className="rounded border border-slate-100 p-2 dark:border-slate-800/60">
      <p className="mb-1 font-medium text-slate-600 dark:text-slate-300">
        {NOME[e.tipo].titulo} <span className="font-normal text-slate-400">({NOME[e.tipo].ajuda})</span>
      </p>
      <Campo rotulo="O que fazer">
        <textarea value={f.oQue} onChange={(x) => setF({ ...f, oQue: x.target.value })} className={`${INPUT} min-h-[3rem]`} disabled={so} />
      </Campo>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <Campo rotulo="Status">
          <ComboBox opcoes={OPCOES_DE_STATUS} valor={f.status} onChange={(v) => setF({ ...f, status: v as StatusPendencia, concluidaEm: v === "concluido" && !f.concluidaEm ? hoje : f.concluidaEm })} disabled={so} />
        </Campo>
        <Campo rotulo="Responsável">
          <input list="nr-responsaveis" value={f.responsavel} onChange={(x) => setF({ ...f, responsavel: x.target.value })} className={INPUT} disabled={so} />
        </Campo>
        <Campo rotulo="Prazo">
          <input type="date" value={f.prazo} onChange={(x) => setF({ ...f, prazo: x.target.value })} className={INPUT} disabled={so} />
        </Campo>
        {fisica && (
          <>
            <Campo rotulo="Horas de mecânico">
              <input value={f.horas} onChange={(x) => setF({ ...f, horas: x.target.value })} className={INPUT} inputMode="decimal" disabled={so} />
            </Campo>
            <Campo rotulo="Metal e peças (R$)">
              <input value={f.material} onChange={(x) => setF({ ...f, material: x.target.value })} className={INPUT} inputMode="decimal" disabled={so} />
            </Campo>
          </>
        )}
        <Campo rotulo={fisica ? "Valor da cotação (R$)" : "Valor (R$)"} ajuda={fisica ? "se houver: vale no lugar da estimativa" : "a parte elétrica, se cotada à parte"}>
          <input value={f.valor} onChange={(x) => setF({ ...f, valor: x.target.value })} className={INPUT} inputMode="decimal" disabled={so} placeholder="sem cotação" />
        </Campo>
        <Campo rotulo="Concluída em">
          <input type="date" value={f.concluidaEm} onChange={(x) => setF({ ...f, concluidaEm: x.target.value })} className={INPUT} disabled={so} />
        </Campo>
        <div className="sm:col-span-2">
          <Campo rotulo="Observação">
            <input value={f.observacao} onChange={(x) => setF({ ...f, observacao: x.target.value })} className={INPUT} disabled={so} />
          </Campo>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {podeEditar && (
          <button type="button" onClick={() => void gravar()} className={botao("firme", "pequeno")}>
            gravar a etapa
          </button>
        )}
        {podeEditar && <RemoverEtapa e={e} nr={nr} />}
        {fisica && estimado !== null && (
          <span className="text-slate-500">
            {valor !== null && !Number.isNaN(valor) ? "cotação" : `material estimado${horas ? ` · ${horas.toLocaleString("pt-BR")} h internas` : ""}`} = <strong>{brl(estimado)}</strong>
          </span>
        )}
      </div>
      {msg && <div className="mt-2"><Aviso tom={msg.tom} texto={msg.texto} /></div>}
    </div>
  );
}
