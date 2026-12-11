"use client";

import { useEffect, useMemo, useState } from "react";
import ComboBox from "@/components/ui/ComboBox";
import Ordenavel from "@/components/ui/Ordenavel";
import { Aviso, Campo, Carregando, Cartao, Chip, INPUT, Secao, ThOrdenavel, Vazio, botao } from "@/components/ui/base";
import { dataHoraBr, decimal, inteiro } from "@/lib/formato";

interface ItemDaLista {
  codigo: string;
  descricao: string;
}

interface Afetada {
  op: string;
  item: string;
  cliente: string;
  dtTermino: string;
  fimAntes: string;
  fimDepois: string;
  fimDepoisMs: number | null;
  diasDeslocado: number;
  folgaDepois: number | null;
  quebrou: boolean;
  jaAtrasada: boolean;
}

interface Material {
  item: string;
  descricao: string;
  unidade: string;
  categoria: string;
  precisa: number;
  disponivel: number | null;
  outrasOps: number | null;
  situacao: "ok" | "pouco" | "compra-a-tempo" | "aguarda-op" | "falta" | "nao-conferido";
  porque: string;
}

interface Resposta {
  ok: boolean;
  mensagem?: string;
  oQueFazer?: string;
  semRoteiro?: boolean;
  item?: ItemDaLista;
  roteiro?: { fonte: "item" | "cadastro" | "familia"; frase: string; origem: string[]; foraDaConta: string[] };
  pecasPedidos?: number;
  pecasDaOp?: number;
  margem?: string;
  etapas?: { seq: number; maquina: string; naFrente: number; horasDeMaquina: number; inicio: string; fim: string; inicioMs: number; fimMs: number; esperaDias: number }[];
  semHorario?: { seq: number; centro: string; maquina: string }[];
  prontaEm?: string;
  entrega?: string;
  dataDesejada?: string;
  cabeSemFurar?: boolean | null;
  folgaDiasUteis?: number | null;
  furando?: {
    nivel: number | null;
    rotulo: string | null;
    prontaEm: string;
    entrega: string;
    impossivel: boolean;
    quebras: Afetada[];
    afetadas: Afetada[];
    paradasExtras: number;
    minutosTrocaExtras: number;
  } | null;
  preparoApertado?: boolean;
  material?: { situacao: Material["situacao"]; frase: string; materiais: Material[]; lidoEm: string | null };
  confianca?: { nivel: "alta" | "media" | "baixa"; motivos: string[] };
  conta?: string[];
  fontes?: { programacaoImportadaEm: string | null; abertasLidasEm: string | null; paradasLidas: number; marcasDeFimDeDia: number; calendario: string; avisoDoCalendario: string | null };
}

const FONTE: Record<"item" | "cadastro" | "familia", string> = {
  item: "últimas OPs do item",
  cadastro: "cadastro do ERP",
  familia: "família do item",
};

const MATERIAL: Record<Material["situacao"], { rotulo: string; tom: "bom" | "ruim" | "espera" | "neutro" | "trabalho" }> = {
  ok: { rotulo: "tem", tom: "bom" },
  pouco: { rotulo: "tem, com pouca sobra", tom: "espera" },
  "compra-a-tempo": { rotulo: "compra chega a tempo", tom: "trabalho" },
  "aguarda-op": { rotulo: "depende de outra OP", tom: "espera" },
  falta: { rotulo: "falta", tom: "ruim" },
  "nao-conferido": { rotulo: "não conferido", tom: "neutro" },
};

const CONFIANCA: Record<"alta" | "media" | "baixa", { rotulo: string; tom: "bom" | "atencao" | "ruim" }> = {
  alta: { rotulo: "alta", tom: "bom" },
  media: { rotulo: "média", tom: "atencao" },
  baixa: { rotulo: "baixa", tom: "ruim" },
};

export default function PromessaDePrazo() {
  const [lista, setLista] = useState<ItemDaLista[] | null>(null);
  const [erroLista, setErroLista] = useState<string | null>(null);
  const [item, setItem] = useState("");
  const [pecas, setPecas] = useState("");
  const [data, setData] = useState("");
  const [resposta, setResposta] = useState<Resposta | null>(null);
  const [calculando, setCalculando] = useState(false);

  useEffect(() => {
    let vivo = true;
    fetch("/api/pcp/promessa")
      .then((r) => r.json())
      .then((j: { ok: boolean; itens?: ItemDaLista[]; mensagem?: string }) => {
        if (!vivo) return;
        if (j.ok) setLista(j.itens ?? []);
        else setErroLista(j.mensagem ?? "Não consegui ler a lista de itens.");
      })
      .catch(() => vivo && setErroLista("Não consegui ler a lista de itens. Recarregue a página."));
    return () => {
      vivo = false;
    };
  }, []);

  const opcoes = useMemo(() => (lista ?? []).map((i) => ({ value: i.codigo, label: `${i.descricao} · ${i.codigo}` })), [lista]);
  const pecasNum = Number(pecas.replace(/\./g, "").replace(",", "."));
  const podeCalcular = !!item && Number.isFinite(pecasNum) && pecasNum > 0 && !calculando;

  async function calcular() {
    if (!podeCalcular) return;
    setCalculando(true);
    setResposta(null);
    try {
      const q = new URLSearchParams({ item, pecas: String(pecasNum) });
      if (data) q.set("data", data);
      const r = await fetch(`/api/pcp/promessa?${q.toString()}`);
      setResposta((await r.json()) as Resposta);
    } catch {
      setResposta({ ok: false, mensagem: "A conta não respondeu. Tente de novo; se persistir, a rota da promessa está fora do ar." });
    } finally {
      setCalculando(false);
    }
  }

  return (
    <div className="space-y-5">
      <Secao titulo="O pedido" explica="O que o comercial quer saber. A data é opcional: sem ela, a resposta é só quando dá para entregar.">
        {erroLista && <Aviso tom="ruim" texto={erroLista} />}
        {!lista && !erroLista ? (
          <Carregando oQue="a lista de itens" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
            <Campo rotulo="Item" obrigatorio ajuda="busca por qualquer trecho do nome ou do código">
              <ComboBox opcoes={opcoes} valor={item} onChange={setItem} placeholder="Ex.: eixo zincado" />
            </Campo>
            <Campo rotulo="Peças" obrigatorio>
              <input className={INPUT} inputMode="decimal" value={pecas} onChange={(e) => setPecas(e.target.value)} placeholder="8000" />
            </Campo>
            <Campo rotulo="Data que o cliente quer">
              <input className={INPUT} type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </Campo>
            <button type="button" className={botao("firme")} disabled={!podeCalcular} onClick={calcular}>
              {calculando ? "Calculando…" : "Calcular"}
            </button>
          </div>
        )}
      </Secao>

      {calculando && <Carregando oQue="a fila das máquinas e o material" />}
      {resposta && <Resultado r={resposta} />}
    </div>
  );
}

function Resultado({ r }: { r: Resposta }) {
  if (!r.ok) return <Aviso tom="ruim" texto={`${r.mensagem ?? "A conta falhou."}${r.oQueFazer ? ` ${r.oQueFazer}` : ""}`} />;
  if (r.semRoteiro) return <Vazio titulo={r.mensagem ?? "Sem caminho para este item."} comoResolver="Peça ao PCP o caminho do item, ou escolha um item parecido que já tenha sido produzido." />;
  const confianca = r.confianca ? CONFIANCA[r.confianca.nivel] : null;
  const temData = !!r.dataDesejada;
  const folga = r.folgaDiasUteis ?? null;
  return (
    <>
      <Secao
        titulo="A resposta"
        explica={`${r.item?.descricao} · ${inteiro(r.pecasPedidos)} pç pedidos, OP de ${inteiro(r.pecasDaOp)} pç (${r.margem}).`}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Cartao titulo="Entrega, sem furar a fila" valor={r.entrega || "sem resposta"} tom={r.cabeSemFurar === false ? "ruim" : r.cabeSemFurar ? "bom" : "neutro"} sufixo={r.prontaEm ? `pronta (revisada) ${r.prontaEm}` : undefined} />
          {temData && (
            <Cartao
              titulo={`Data pedida: ${r.dataDesejada}`}
              valor={r.cabeSemFurar ? "cabe" : r.furando?.nivel ? "cabe furando" : "não cabe"}
              tom={r.cabeSemFurar ? "bom" : r.furando?.nivel ? "atencao" : "ruim"}
              sufixo={folga !== null ? (folga >= 0 ? `sobram ${folga} ${folga === 1 ? "dia útil" : "dias úteis"}` : `faltam ${-folga} ${folga === -1 ? "dia útil" : "dias úteis"} sem furar`) : undefined}
            />
          )}
          {r.furando && (
            <Cartao
              titulo={r.furando.impossivel ? "O mais cedo possível, furando tudo" : "Entrega, furando a fila"}
              valor={r.furando.entrega || "sem resposta"}
              tom={r.furando.impossivel ? "ruim" : "atencao"}
              sufixo={`${r.furando.quebras.length} ${r.furando.quebras.length === 1 ? "OP passa" : "OPs passam"} a atrasar`}
            />
          )}
          {confianca && <Cartao titulo="Confiança da data" valor={confianca.rotulo} tom={confianca.tom} sufixo={`caminho: ${FONTE[r.roteiro!.fonte]}`} />}
        </div>
        {r.material && (
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <Chip rotulo={`material: ${MATERIAL[r.material.situacao].rotulo}`} tom={MATERIAL[r.material.situacao].tom} />
            {r.material.frase}
          </p>
        )}
        {(r.semHorario?.length ?? 0) > 0 && (
          <div className="mt-3">
            <Aviso
              tom="atencao"
              texto={`Sem parâmetro cadastrado: ${r.semHorario!.map((s) => `${s.seq} ${s.maquina}`).join(", ")}. Essas etapas ficaram fora da conta, e a data sai otimista.`}
            />
          </div>
        )}
        {r.preparoApertado && (
          <div className="mt-3">
            <Aviso
              tom="atencao"
              texto="A primeira etapa começaria em menos de um turno. A OP nova precisa de meio turno no mínimo (um turno é o ideal) para a pintura na cor, a revisão de base e a amostra, e isso não está na conta: conte pelo menos um dia a mais."
            />
          </div>
        )}
      </Secao>

      <Secao titulo="Por onde passa" explica={r.roteiro?.frase}>
        <Ordenavel
          linhas={r.etapas ?? []}
          ordemNatural="do roteiro"
          valorDe={(e, c) => (c === "inicio" ? e.inicioMs : c === "fim" ? e.fimMs : (e as unknown as Record<string, unknown>)[c])}
        >
          {(o) => (
            <table className="w-full text-sm">
              <thead className="text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <ThOrdenavel {...o.cabecalho("seq")} className="py-1.5 pr-2">Seq</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("maquina", true)} className="py-1.5 pr-2">Máquina</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("naFrente")} alinhamento="direita" className="py-1.5 pr-2">OPs na frente</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("horasDeMaquina")} alinhamento="direita" className="py-1.5 pr-2">Horas de máquina</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("inicio")} className="py-1.5 pr-2">Começa</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("fim")} className="py-1.5 pr-2">Termina</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("esperaDias")} alinhamento="direita" className="py-1.5">Espera a anterior</ThOrdenavel>
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((e) => (
                  <tr key={`${e.seq}-${e.maquina}`} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-2 tabular-nums">{e.seq}</td>
                    <td className="py-1.5 pr-2">{e.maquina}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{inteiro(e.naFrente, { zeroVisivel: true })}</td>
                    <td className="py-1.5 pr-2 text-right tabular-nums">{decimal(e.horasDeMaquina, 1)}</td>
                    <td className="py-1.5 pr-2">{e.inicio}</td>
                    <td className="py-1.5 pr-2">{e.fim}</td>
                    <td className="py-1.5 text-right tabular-nums">{e.esperaDias > 0 ? `${decimal(e.esperaDias, 1)} d` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Ordenavel>
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Depois da última máquina, a revisão final. Pronta {r.prontaEm}; entrega {r.entrega}.</p>
      </Secao>

      {r.furando && (
        <Secao
          titulo="Furando a fila"
          explica={
            r.furando.impossivel
              ? "Nem passando na frente de todo mundo a data pedida cabe. Abaixo, quem atrasa no cenário que chega mais cedo."
              : `O caminho menos custoso que cumpre a data: ${r.furando.rotulo?.toLowerCase()}. ${r.furando.paradasExtras > 0 ? `Custa ${r.furando.paradasExtras} ${r.furando.paradasExtras === 1 ? "troca de ferramenta" : "trocas de ferramenta"} a mais (${inteiro(r.furando.minutosTrocaExtras)} min).` : ""}`
          }
        >
          {r.furando.afetadas.length === 0 ? (
            <Vazio titulo="Nenhuma OP muda de data." />
          ) : (
            <Ordenavel linhas={r.furando.afetadas} ordemNatural="do impacto" valorDe={(a, c) => (c === "situacao" ? (a.quebrou ? 2 : a.jaAtrasada ? 1 : 0) : c === "fimDepois" ? a.fimDepoisMs : (a as unknown as Record<string, unknown>)[c])}>
              {(o) => (
                <table className="w-full text-sm">
                  <thead className="text-xs text-slate-500 dark:text-slate-400">
                    <tr>
                      <ThOrdenavel {...o.cabecalho("op")} className="py-1.5 pr-2">OP</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("item", true)} className="py-1.5 pr-2">Produto</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("dtTermino")} className="py-1.5 pr-2">Entrega prometida</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("fimDepois")} className="py-1.5 pr-2">Fica pronta</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("diasDeslocado")} alinhamento="direita" className="py-1.5 pr-2">Atrasa</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("situacao")} className="py-1.5">Situação</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((a) => (
                      <tr key={a.op} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="py-1.5 pr-2 font-mono text-xs">{a.op}</td>
                        <td className="py-1.5 pr-2">{a.item}</td>
                        <td className="py-1.5 pr-2">{a.dtTermino || "sem data"}</td>
                        <td className="py-1.5 pr-2">{a.fimDepois}</td>
                        <td className="py-1.5 pr-2 text-right tabular-nums">{`${decimal(a.diasDeslocado, 1)} d`}</td>
                        <td className="py-1.5">
                          {a.quebrou ? <Chip rotulo="passa a atrasar" tom="ruim" /> : a.jaAtrasada ? <Chip rotulo="já atrasava" tom="espera" /> : <Chip rotulo="continua no prazo" tom="bom" />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          )}
        </Secao>
      )}

      {r.material && r.material.materiais.length > 0 && (
        <Secao
          titulo="Material"
          explica={`Matéria-prima, componentes e insumos da estrutura do item, contra o estoque e as compras, depois das OPs que já existem.${r.material.lidoEm ? ` Retrato do ERP de ${dataHoraBr(r.material.lidoEm)}.` : ""}`}
        >
          <Ordenavel linhas={r.material.materiais} ordemNatural="da estrutura">
            {(o) => (
              <table className="w-full text-sm">
                <thead className="text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <ThOrdenavel {...o.cabecalho("descricao", true)} className="py-1.5 pr-2">Material</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("precisa")} alinhamento="direita" className="py-1.5 pr-2">Esta OP pede</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("outrasOps")} alinhamento="direita" className="py-1.5 pr-2">OPs antes pedem</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("disponivel")} alinhamento="direita" className="py-1.5 pr-2">Tem hoje</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("situacao", true)} className="py-1.5 pr-2">Situação</ThOrdenavel>
                    <ThOrdenavel {...o.cabecalho("porque", true)} className="py-1.5">Por quê</ThOrdenavel>
                  </tr>
                </thead>
                <tbody>
                  {o.linhas.map((m) => (
                    <tr key={m.item} className="border-t border-slate-100 align-top dark:border-slate-800">
                      <td className="py-1.5 pr-2">
                        {m.descricao}
                        <span className="block text-xs text-slate-400">{m.item}</span>
                      </td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{`${decimal(m.precisa, 1)} ${m.unidade}`}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{m.outrasOps === null ? "" : decimal(m.outrasOps, 1)}</td>
                      <td className="py-1.5 pr-2 text-right tabular-nums">{m.disponivel === null ? "" : decimal(m.disponivel, 1)}</td>
                      <td className="py-1.5 pr-2">
                        <Chip rotulo={MATERIAL[m.situacao].rotulo} tom={MATERIAL[m.situacao].tom} />
                      </td>
                      <td className="py-1.5 text-xs text-slate-600 dark:text-slate-300">{m.porque}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Ordenavel>
        </Secao>
      )}

      <Secao titulo="A conta, aberta" explica="O que entrou na data e de onde veio, para conferir de cabeça e discordar se for o caso.">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-200">
          {(r.conta ?? []).map((f, i) => (
            <li key={i}>{f}</li>
          ))}
        </ul>
        {r.confianca && (
          <div className="mt-3 text-sm text-slate-700 dark:text-slate-200">
            <span className="font-medium">Confiança {CONFIANCA[r.confianca.nivel].rotulo}:</span>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {r.confianca.motivos.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
        )}
        {r.fontes && (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Programação importada em {dataHoraBr(r.fontes.programacaoImportadaEm, "data desconhecida")}; OPs abertas do ERP lidas em {dataHoraBr(r.fontes.abertasLidasEm, "data desconhecida")};{" "}
            {r.fontes.paradasLidas} {r.fontes.paradasLidas === 1 ? "parada de máquina" : "paradas de máquina"} e {r.fontes.marcasDeFimDeDia}{" "}
            {r.fontes.marcasDeFimDeDia === 1 ? "marca" : "marcas"} de fim de dia na conta.
            {r.fontes.avisoDoCalendario ? ` ${r.fontes.avisoDoCalendario}` : ""}
          </p>
        )}
      </Secao>
    </>
  );
}
