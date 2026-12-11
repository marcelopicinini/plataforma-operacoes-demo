"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Aviso, Cartao, Chip, INPUT, Secao, botao, botaoMiudo } from "@/components/ui/base";
import { dataBr } from "@/lib/formato";
import { pautaDaReuniao, propostaVencida } from "@/lib/nr/regua";
import type { NrDaTela } from "@/lib/nr/useNr";
import type { Pendencia, Proposta } from "@/lib/nr/tipos";

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const ROTULO_DO_CAMPO: Record<string, string> = {
  status: "status",
  responsavel: "responsável",
  prazo: "prazo",
  proxima_etapa: "próxima etapa",
  proxima_etapa_em: "data da próxima etapa",
  concluida_em: "concluída em",
  decisao: "decisão",
  ordem_compra: "ordem de compra",
  anexo: "anexo",
  criada: "criada",
  apagada: "apagada",
};

export default function PautaNr({
  nr,
  hoje,
  podeEditar,
  cartaoDaProposta,
  onVerPendencia,
}: {
  nr: NrDaTela;
  hoje: string;
  podeEditar: boolean;

  cartaoDaProposta: (p: Proposta) => ReactNode;
  onVerPendencia: (codigo: string) => void;
}) {
  const { base } = nr;
  const pauta = useMemo(() => pautaDaReuniao(base, hoje), [base, hoje]);
  const [aberta, setAberta] = useState<string | null>(null);
  const responsaveis = useMemo(() => [...new Set(base.pendencias.map((p) => p.responsavel).filter((x): x is string => !!x))].sort(), [base.pendencias]);
  const equip = useMemo(() => new Map(base.equipamentos.map((e) => [e.id, e.nome])), [base.equipamentos]);
  const rotuloDe = (tabela: string, id: string) =>
    tabela === "nr_pendencia" ? base.pendencias.find((p) => p.id === id)?.codigo
    : tabela === "nr_proposta" ? base.propostas.find((p) => p.id === id)?.codigo
    : tabela === "nr_cronograma" ? base.cronograma.find((m) => m.id === id)?.nome
    : tabela === "nr_obrigacao_legal" ? base.obrigacoes.find((o) => o.id === id)?.codigo
    : undefined;

  const vencidas = pauta.decidir.filter((p) => propostaVencida(p, hoje)).length;
  const valorDecidir = pauta.decidir.reduce((s, p) => s + p.valorTotal, 0);

  function copiarAta() {
    const linhas = [
      `Reunião da Conformidade NR, ${dataBr(hoje)}`,
      "",
      ...pauta.feitoHoje.map((h) => `- ${rotuloDe(h.tabela, h.registroId) ?? h.tabela}: ${ROTULO_DO_CAMPO[h.campo] ?? h.campo} ${h.de ? `de "${h.de}" ` : ""}para "${h.para ?? "vazio"}"`),
    ];
    void navigator.clipboard.writeText(linhas.join("\n"));
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <Cartao titulo="Propostas para decidir" valor={pauta.decidir.length} sufixo={`${brl(valorDecidir)}${vencidas ? ` · ${vencidas} vencidas` : ""}`} tom={vencidas ? "atencao" : "neutro"} />
        <Cartao titulo="Risco alto sem dono" valor={pauta.darDono.length} sufixo="sem responsável ou sem prazo" tom={pauta.darDono.length ? "ruim" : "bom"} />
        <Cartao titulo="Para cobrar" valor={pauta.cobrar.length} sufixo="etapa ou prazo vencido ou nos próximos 30 dias" tom={pauta.cobrar.some((p) => p.quando < hoje) ? "ruim" : "neutro"} />
        <Cartao titulo="Decidido hoje" valor={pauta.feitoHoje.length} sufixo="mudanças registradas hoje" tom={pauta.feitoHoje.length ? "bom" : "neutro"} />
      </div>

      <Secao
        titulo={`1. Decidir: ${pauta.decidir.length} propostas aguardando`}
        explica="As de validade vencida primeiro (revalidar antes de aprovar), depois a de maior valor. Abra a proposta para decidir ou registrar a OC: é o mesmo cartão da sub-aba Orçamentos."
      >
        {pauta.decidir.length === 0 ? <p className="mt-2 text-xs text-slate-400">Nenhuma proposta aguardando decisão.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><th className="py-1 pr-2 font-medium">Proposta</th><th className="py-1 pr-2 font-medium">Fornecedor</th><th className="py-1 pr-2 text-right font-medium">Valor</th><th className="py-1 pr-2 font-medium">Validade</th><th className="py-1 pr-2 font-medium">Cobre</th><th /></tr></thead>
              <tbody>
                {pauta.decidir.map((p) => {
                  const vencida = propostaVencida(p, hoje);
                  return (
                    <Fragment key={p.id}>
                      <tr className="border-b border-slate-100 align-top dark:border-slate-900">
                        <td className="py-1.5 pr-2"><span className="font-mono text-slate-500">{p.codigo}</span> <span className="text-slate-800 dark:text-slate-100">{p.titulo}</span></td>
                        <td className="py-1.5 pr-2 text-slate-500">{base.fornecedores.find((f) => f.id === p.fornecedorId)?.nome ?? "—"}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">{brl(p.valorTotal)}</td>
                        <td className="py-1.5 pr-2">{vencida ? <Chip rotulo={`venceu ${dataBr(p.venceEm)}`} tom="ruim" /> : p.venceEm ? `até ${dataBr(p.venceEm)}` : <span className="text-slate-400">sem validade</span>}</td>
                        <td className="py-1.5 pr-2 text-slate-500">{p.pendenciaIds.length ? `${p.pendenciaIds.length} pendências` : p.equipamentoId ? equip.get(p.equipamentoId) ?? "—" : "—"}</td>
                        <td className="py-1.5 text-right"><button type="button" onClick={() => setAberta(aberta === p.id ? null : p.id)} className={botaoMiudo(aberta === p.id)}>{aberta === p.id ? "fechar" : "abrir"}</button></td>
                      </tr>
                      {aberta === p.id && <tr><td colSpan={6} className="py-2">{cartaoDaProposta(p)}</td></tr>}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Secao>

      <Secao
        titulo={`2. Dar dono: ${pauta.darDono.length} pendências de risco alto sem responsável ou sem prazo`}
        explica="Do maior HRN para o menor. Preencha responsável, prazo e a próxima etapa e grave a linha: ela sai daqui e passa a aparecer em 'cobrar' quando o prazo chegar perto."
      >
        {pauta.darDono.length === 0 ? <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">Todo risco alto tem responsável e prazo.</p> : (
          <div className="mt-2 overflow-x-auto">
            <datalist id="nr-pauta-responsaveis">{responsaveis.map((r) => <option key={r} value={r} />)}</datalist>
            <table className="w-full text-xs">
              <thead><tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800"><th className="py-1 pr-2 font-medium">Pendência</th><th className="py-1 pr-2 text-right font-medium">HRN</th><th className="py-1 pr-2 font-medium">Responsável</th><th className="py-1 pr-2 font-medium">Prazo</th><th className="py-1 pr-2 font-medium">Próxima etapa</th><th className="py-1 pr-2 font-medium">Até</th><th /></tr></thead>
              <tbody>{pauta.darDono.map((p) => <LinhaDeDono key={p.id} p={p} nr={nr} podeEditar={podeEditar} maquina={p.equipamentoId ? equip.get(p.equipamentoId) ?? null : null} onVer={() => onVerPendencia(p.codigo)} />)}</tbody>
            </table>
          </div>
        )}
      </Secao>

      <Secao titulo={`3. Cobrar: ${pauta.cobrar.length} com etapa ou prazo vencido ou nos próximos 30 dias`} explica="Da data mais antiga. Em vermelho o que já passou. Para mudar o status ou concluir (com data e evidência), abra a pendência.">
        {pauta.cobrar.length === 0 ? <p className="mt-2 text-xs text-slate-400">Nada a cobrar: ainda não há etapa ou prazo programado. É o efeito de dar dono no item 2.</p> : (
          <ul className="mt-2 space-y-1 text-xs">
            {pauta.cobrar.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2">
                <span className={`tabular-nums ${p.quando < hoje ? "font-semibold text-red-600 dark:text-red-400" : "text-slate-600 dark:text-slate-300"}`}>{dataBr(p.quando)}</span>
                <Chip rotulo={p.motivo === "etapa" ? "etapa" : "prazo"} tom={p.quando < hoje ? "ruim" : "espera"} />
                <button type="button" onClick={() => onVerPendencia(p.codigo)} className="font-mono text-teal-700 hover:underline dark:text-teal-400">{p.codigo}</button>
                <span className="text-slate-800 dark:text-slate-100">{p.titulo}</span>
                <span className="text-slate-500">{p.responsavel ?? "sem responsável"}{p.proximaEtapa ? ` · ${p.proximaEtapa}` : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </Secao>

      <Secao titulo={`4. Prazos da lei no próximo ano: ${pauta.prazosLegais.length}`} explica="Obrigações legais ainda abertas com prazo nos próximos 12 meses. O status muda na sub-aba Prédio e prazos.">
        {pauta.prazosLegais.length === 0 ? <p className="mt-2 text-xs text-slate-400">Nenhuma obrigação com prazo no próximo ano.</p> : (
          <ul className="mt-2 space-y-1 text-xs">
            {pauta.prazosLegais.map((o) => (
              <li key={o.id} className="flex flex-wrap gap-2">
                <span className="tabular-nums text-slate-600 dark:text-slate-300">{dataBr(o.prazo)}</span>
                <span className="text-slate-500">({o.diasRestantes} dias)</span>
                <span className="font-mono text-slate-500">{o.codigo}</span>
                <span className="text-slate-800 dark:text-slate-100">{o.descricao}</span>
              </li>
            ))}
          </ul>
        )}
      </Secao>

      <Secao
        titulo={`5. O que já foi decidido hoje: ${pauta.feitoHoje.length}`}
        explica="Tudo o que o histórico registrou hoje nesta tela. Serve de ata: o botão copia a lista para colar no e-mail ou no registro da reunião."
        acoes={pauta.feitoHoje.length > 0 ? <button type="button" onClick={copiarAta} className={botao("calmo", "medio")}>copiar a ata</button> : undefined}
      >
        {pauta.feitoHoje.length === 0 ? <p className="mt-2 text-xs text-slate-400">Nada registrado hoje ainda.</p> : (
          <ul className="mt-2 space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
            {pauta.feitoHoje.map((h) => (
              <li key={h.id}>
                <span className="tabular-nums text-slate-400">{new Date(h.quando).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>{" "}
                <span className="font-mono">{rotuloDe(h.tabela, h.registroId) ?? h.tabela}</span>: {ROTULO_DO_CAMPO[h.campo] ?? h.campo} {h.de ? <>de &ldquo;{h.de}&rdquo; </> : null}para &ldquo;{h.para ?? "vazio"}&rdquo;
              </li>
            ))}
          </ul>
        )}
      </Secao>
    </div>
  );
}

function LinhaDeDono({ p, nr, podeEditar, maquina, onVer }: { p: Pendencia; nr: NrDaTela; podeEditar: boolean; maquina: string | null; onVer: () => void }) {
  const [f, setF] = useState({ responsavel: p.responsavel ?? "", prazo: p.prazo ?? "", etapa: p.proximaEtapa ?? "", em: p.proximaEtapaEm ?? "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [gravando, setGravando] = useState(false);
  async function gravar() {
    if (!f.responsavel.trim() || !f.prazo) {
      setMsg("Responsável e prazo, os dois: é o que tira a pendência daqui.");
      return;
    }
    setGravando(true);
    const e = await nr.atualizarPendencia(p, { responsavel: f.responsavel.trim(), prazo: f.prazo, proximaEtapa: f.etapa.trim() || null, proximaEtapaEm: f.em || null });
    setGravando(false);
    setMsg(e);
  }
  return (
    <>
      <tr className="border-b border-slate-100 align-top dark:border-slate-900">
        <td className="py-1.5 pr-2 max-w-[22rem]">
          <button type="button" onClick={onVer} className="font-mono text-teal-700 hover:underline dark:text-teal-400">{p.codigo}</button> <span className="text-slate-800 dark:text-slate-100">{p.titulo}</span>
          {maquina && <span className="block text-[11px] text-slate-500">{maquina}</span>}
        </td>
        <td className="py-1.5 pr-2 text-right font-semibold tabular-nums text-red-700 dark:text-red-400">{p.hrn ?? "—"}</td>
        <td className="py-1.5 pr-2"><input list="nr-pauta-responsaveis" value={f.responsavel} onChange={(e) => setF({ ...f, responsavel: e.target.value })} disabled={!podeEditar} className={`${INPUT} !py-0.5 !text-xs w-32`} placeholder="quem" /></td>
        <td className="py-1.5 pr-2"><input type="date" value={f.prazo} onChange={(e) => setF({ ...f, prazo: e.target.value })} disabled={!podeEditar} className={`${INPUT} !py-0.5 !text-xs`} /></td>
        <td className="py-1.5 pr-2"><input value={f.etapa} onChange={(e) => setF({ ...f, etapa: e.target.value })} disabled={!podeEditar} className={`${INPUT} !py-0.5 !text-xs w-48`} placeholder="ex.: pedir orçamento" /></td>
        <td className="py-1.5 pr-2"><input type="date" value={f.em} onChange={(e) => setF({ ...f, em: e.target.value })} disabled={!podeEditar} className={`${INPUT} !py-0.5 !text-xs`} /></td>
        <td className="py-1.5 text-right">{podeEditar && <button type="button" disabled={gravando} onClick={() => void gravar()} className={botaoMiudo(false)}>{gravando ? "gravando…" : "gravar"}</button>}</td>
      </tr>
      {msg && <tr><td colSpan={7} className="pb-2"><Aviso tom="ruim" texto={msg} /></td></tr>}
    </>
  );
}
