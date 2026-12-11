"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useSolicitacoes } from "@/lib/projetos/useSolicitacoes";
import { useProjetos } from "@/lib/projetos/useProjetos";
import { useClientesComMarcas } from "@/lib/projetos/useClientesComMarcas";
import { CANAIS_DO_REPRESENTANTE, ESTADO_DA_SOLICITACAO, ORIGEM_DA_SOLICITACAO, type Representante, type Solicitacao } from "@/lib/projetos/solicitacao";
import { nomeDaFicha } from "@/lib/projetos/tipos";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import { Carregando, botao, ThOrdenavel } from "@/components/ui/base";
import { usePergunta } from "@/components/ui/Pergunta";
import { dataBr, dataHoraBr } from "./comuns";
import Ordenavel from "@/components/ui/Ordenavel";

const INPUT =
  "w-full rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

const BOTAO = botao("firme", "medio");
const BOTAO_SEC = botao("calmo", "medio");

export default function SolicitacoesDeRepresentantes() {
  const acesso = useAcessoDaTela("projetos.solicitacoes", []);
  const dados = useSolicitacoes("todas");

  const projetos = useProjetos("nenhuma");
  const doCadastro = useClientesComMarcas();
  const router = useRouter();
  const [aviso, setAviso] = useState<string | null>(null);
  const [recusando, setRecusando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [gravando, setGravando] = useState<string | null>(null);
  const [verRespondidas, setVerRespondidas] = useState(false);

  const abertas = useMemo(() => dados.solicitacoes.filter((s) => s.estado === "aberta"), [dados.solicitacoes]);
  const respondidas = useMemo(() => dados.solicitacoes.filter((s) => s.estado !== "aberta").slice(0, 50), [dados.solicitacoes]);

  const nomesDeClientes = useMemo(
    () => [...new Set(projetos.clientes.filter((c) => c.ativo !== false).map((c) => c.nome.trim()).filter(Boolean))].sort(),
    [projetos.clientes]
  );

  const itensDoLote = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of dados.solicitacoes) if (s.lote) m.set(s.lote, (m.get(s.lote) ?? 0) + 1);
    return m;
  }, [dados.solicitacoes]);

  if (!acesso.carregado || !dados.carregado) return <Carregando />;
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        Esta tela é nova e ainda está restrita. Fale com o administrador para liberar o acesso.
      </p>
    );
  }
  if (!dados.existeTabela) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        A solicitação de ficha ainda não existe no banco: rode <code className="font-mono">121-variantes-solicitacao-de-representante.sql</code>.
      </p>
    );
  }

  async function recusar(s: Solicitacao) {
    if (!motivo.trim()) return setAviso("Escreva o motivo da recusa: o representante vai ler.");
    setGravando(s.id);
    const erro = await dados.responder(s.id, "recusada", { resposta: motivo });
    setGravando(null);
    if (erro) return setAviso(erro);
    setRecusando(null);
    setMotivo("");
    setAviso(null);
  }

  return (
    <div className="space-y-6">
      {(aviso || dados.erro) && <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{aviso ?? dados.erro}</p>}

      <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <div className="border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
          <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">
            A validar <span className="font-normal text-slate-400">· {abertas.length} {abertas.length === 1 ? "solicitação" : "solicitações"}</span>
          </h2>
          <p className="text-xs text-slate-400">
            &ldquo;Criar a ficha&rdquo; abre a Nova ficha já preenchida. Pedido de <strong>representante</strong>: você completa família, geometria,
            liga e canal. <strong>Nova versão</strong> (reprovada na Validação ou na Fila): entra já como versão seguinte da ficha, tudo copiado;{" "}
            ajuste observação, fichas e peças. Nos dois casos a solicitação fecha sozinha como &ldquo;virou ficha&rdquo;.
          </p>
        </div>
        {abertas.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-slate-400">Nenhuma solicitação esperando.</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-900">
            {abertas.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start gap-4 px-4 py-3">
                <div className="min-w-0 flex-1">

                  <p className="text-sm text-slate-800 dark:text-slate-100">
                    <strong>{s.cliente}</strong>
                    {s.marca ? ` · ${s.marca}` : ""}

                    {s.origem === "nova_versao" && (
                      <span
                        className="ml-2 rounded bg-violet-100 px-1.5 py-0.5 text-[11px] font-semibold text-violet-800 dark:bg-violet-500/15 dark:text-violet-300"
                        title={ORIGEM_DA_SOLICITACAO.nova_versao.explica}
                      >
                        nova versão{s.fichaBase ? ` da ${nomeDaFicha(s.fichaBase)}` : ""}
                      </span>
                    )}
                    {s.tipo === "repeticao" && s.origem !== "nova_versao" && (
                      <span className="ml-2 rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-500/15 dark:text-sky-300">
                        repetição{s.fichaBase ? ` da ${nomeDaFicha(s.fichaBase)}` : ""}
                      </span>
                    )}
                    {s.lote && (itensDoLote.get(s.lote) ?? 0) > 1 && (
                      <span className="ml-2 text-[11px] text-slate-400" title="Itens enviados juntos pelo representante, com o mesmo cabeçalho.">
                        pedido com {itensDoLote.get(s.lote)} itens
                      </span>
                    )}
                    {s.urgente && <span className="ml-2 rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">urgente</span>}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {[
                      s.produto ? `família ${s.produto}` : "família a definir",
                      s.geometria ? `geometria ${s.geometria}` : null,
                      s.varianteBase ? `variante de base ${s.varianteBase}` : s.familiaBase ? `liga ${s.familiaBase}` : null,
                      s.dp ? `ref. ${s.dp}` : null,
                      s.canalVenda ? `canal ${CANAIS_DO_REPRESENTANTE.find((c) => c.valor === s.canalVenda)?.rotulo ?? s.canalVenda}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {s.varianteComercial}
                    <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                      {`${s.qtdPrancheta ?? 0} fichas${s.qtdProvas ? ` · ${s.qtdProvas} peças ${s.tamanhoProvas ?? ""}` : ""}${s.qtdPecas ? ` · ${s.qtdPecas} pç` : ""} · ${s.dataDesejada ? `para ${dataBr(s.dataDesejada)}` : "sem data pedida"}`}
                    </span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {s.origem === "nova_versao" ? "reprovada por" : "pedida por"} {s.representante ?? s.email ?? "?"} em {dataHoraBr(s.criadoEm)}
                    {s.solicitante ? ` · no cliente: ${s.solicitante}` : ""}
                  </p>
                  {s.observacoes && <p className="mt-1 text-xs italic text-amber-800 dark:text-amber-300">obs: {s.observacoes}</p>}
                  {recusando === s.id && (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <label className="flex-1 text-xs text-slate-500">
                        motivo da recusa (o representante lê)
                        <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={`${INPUT} mt-0.5`} autoFocus />
                      </label>
                      <button type="button" onClick={() => void recusar(s)} disabled={gravando === s.id} className="rounded-md bg-rose-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-40">
                        {gravando === s.id ? "…" : "confirmar recusa"}
                      </button>
                      <button type="button" onClick={() => setRecusando(null)} className={BOTAO_SEC}>
                        cancelar
                      </button>
                    </div>
                  )}
                </div>
                {acesso.podeEditar && recusando !== s.id && (
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => router.push(`/desenvolvimento/nova?solicitacao=${s.id}`)}
                      className={BOTAO}
                      title={
                        s.origem === "nova_versao"
                          ? "Abre a Nova ficha já como versão seguinte da ficha liga, com tudo copiado. Ajuste e cadastre."
                          : s.tipo === "repeticao"
                            ? "Abre a Nova ficha como repetição da ficha indicada, com estes dados preenchidos."
                            : "Abre a Nova ficha com estes dados preenchidos."
                      }
                    >
                      {s.origem === "nova_versao" ? "Criar a versão" : s.tipo === "repeticao" ? "Lançar a repetição" : "Criar a ficha"}
                    </button>
                    <button type="button" onClick={() => setRecusando(s.id)} className={BOTAO_SEC}>
                      Recusar
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
        <button type="button" onClick={() => setVerRespondidas((v) => !v)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-300">
          <span>
            Já respondidas <span className="font-normal text-slate-400">· {respondidas.length}</span>
          </span>
          <span className="text-slate-400">{verRespondidas ? "▴" : "▾"}</span>
        </button>
        {verRespondidas && (
          <div className="overflow-x-auto border-t border-slate-100 dark:border-slate-800">
            <Ordenavel linhas={respondidas} ordemNatural="da mais recente">
              {(o) => (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-slate-400">
                      <ThOrdenavel {...o.cabecalho("criadoEm")} className="px-4 py-2">Pedida em</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("representante", true)} className="px-3 py-2">Representante</ThOrdenavel>

                      <ThOrdenavel {...o.cabecalho("cliente", true)} className="px-3 py-2">Cliente</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("produto", true)} className="px-3 py-2">Família · geometria · liga</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("varianteComercial", true)} className="px-3 py-2">Variante</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("estado", true)} className="px-3 py-2">Situação</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("respondidaEm")} className="px-3 py-2">Respondida em</ThOrdenavel>
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((s) => (
                      <tr key={s.id} className="border-t border-slate-100 dark:border-slate-900">
                        <td className="px-4 py-1.5 text-xs whitespace-nowrap text-slate-500">{dataHoraBr(s.criadoEm)}</td>
                        <td className="px-3 py-1.5 text-xs">{s.representante ?? s.email ?? "—"}</td>

                        <td className="px-3 py-1.5">{s.cliente}</td>
                        <td className="px-3 py-1.5 text-xs text-slate-500">
                          {[s.produto, s.geometria, s.varianteBase ?? s.familiaBase].map((v) => (v ?? "").trim()).filter(Boolean).join(" · ") || "-"}
                        </td>
                        <td className="px-3 py-1.5">
                          <strong>{s.varianteComercial}</strong>
                        </td>
                        <td className="px-3 py-1.5">
                          <span className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${ESTADO_DA_SOLICITACAO[s.estado].classe}`}>{ESTADO_DA_SOLICITACAO[s.estado].rotulo}</span>
                          {s.resposta && <span className="block text-xs text-slate-500">{s.resposta}</span>}
                        </td>
                        <td className="px-3 py-1.5 text-xs whitespace-nowrap text-slate-500">{s.respondidaEm ? dataHoraBr(s.respondidaEm) : "—"}</td>
                      </tr>
                    ))}
                    {respondidas.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-4 py-4 text-center text-xs text-slate-400">
                          Nenhuma ainda.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        )}
      </section>

      <Representantes
        representantes={dados.representantes}
        clientes={nomesDeClientes}
        marcasDe={doCadastro.marcasDe}
        podeEditar={acesso.podeEditar}
        onSalvar={dados.salvarRepresentante}
        onApagar={dados.apagarRepresentante}
      />
    </div>
  );
}

const NOVO: Omit<Representante, "id"> = { email: "", nome: null, clientes: [], marcas: [], ativo: true, observacao: null };

function Representantes({
  representantes,
  clientes,
  marcasDe,
  podeEditar,
  onSalvar,
  onApagar,
}: {
  representantes: Representante[];
  clientes: string[];

  marcasDe: (cliente: string) => string[];
  podeEditar: boolean;
  onSalvar: (r: Omit<Representante, "id"> & { id?: string }) => Promise<string | null>;
  onApagar: (id: string) => Promise<string | null>;
}) {
  const [editando, setEditando] = useState<(Omit<Representante, "id"> & { id?: string }) | null>(null);
  const pergunta = usePergunta();
  const [gravando, setGravando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function salvar() {
    if (!editando) return;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(editando.email.trim())) return setAviso("Informe o e-mail do login do representante.");
    setGravando(true);
    const erro = await onSalvar(editando);
    setGravando(false);
    if (erro) return setAviso(erro);
    setEditando(null);
    setAviso(null);
  }

  return (
    <section className="rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      {pergunta.janela}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 px-4 py-2.5 dark:border-slate-800">
        <div>
          <h2 className="text-sm font-medium text-slate-700 dark:text-slate-300">
            Representantes com acesso <span className="font-normal text-slate-400">· {representantes.length}</span>
          </h2>
          <p className="text-xs text-slate-400">
            O e-mail é o do login dele na plataforma (a conta é criada em Administração → Usuários e grupos, num grupo com &ldquo;Solicitar ficha&rdquo;).
            Os clientes são o que aparece para ele escolher; as marcas vêm do cliente (Cadastro, seção Clientes).
          </p>
        </div>
        {podeEditar && !editando && (
          <button type="button" onClick={() => setEditando({ ...NOVO })} className={`ml-auto ${BOTAO}`}>
            Vincular representante
          </button>
        )}
      </div>
      {aviso && <p className="mx-4 mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">{aviso}</p>}

      {editando && (
        <div className="m-4 space-y-3 rounded-md border border-teal-200 bg-teal-50/40 p-4 dark:border-teal-800 dark:bg-teal-500/5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs text-slate-500">
              e-mail do login
              <input value={editando.email} onChange={(e) => setEditando({ ...editando, email: e.target.value })} placeholder="representante@..." className={`${INPUT} mt-0.5`} disabled={!!editando.id} />
            </label>
            <label className="block text-xs text-slate-500">
              nome
              <input value={editando.nome ?? ""} onChange={(e) => setEditando({ ...editando, nome: e.target.value })} className={`${INPUT} mt-0.5`} />
            </label>
            <label className="flex items-center gap-2 self-end text-sm text-slate-600 dark:text-slate-300">
              <input type="checkbox" checked={editando.ativo} onChange={(e) => setEditando({ ...editando, ativo: e.target.checked })} className="accent-teal-600" /> ativo
            </label>
          </div>
          <ListaDeNomes rotulo="Clientes que atende" valores={editando.clientes} opcoes={clientes} onChange={(v) => setEditando({ ...editando, clientes: v })} placeholder="escolha ou escreva o cliente" />

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Marcas:{" "}
            <span className="text-slate-700 dark:text-slate-300">
              {marcasDosClientes(editando.clientes, marcasDe).join(", ") || "nenhuma cadastrada nos clientes escolhidos; vale o nome do cliente"}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void salvar()} disabled={gravando} className={BOTAO}>
              {gravando ? "Gravando…" : "Salvar vínculo"}
            </button>
            <button type="button" onClick={() => setEditando(null)} className={BOTAO_SEC}>
              cancelar
            </button>
            {editando.id && (
              <button
                type="button"
                onClick={async () => {
                  if (!(await pergunta.confirmar({ texto: `Tirar o vínculo de ${editando.email}? Ele deixa de conseguir escolher clientes.`, sim: "Tirar vínculo", perigo: true }))) return;
                  const erro = await onApagar(editando.id as string);
                  if (erro) setAviso(erro);
                  else setEditando(null);
                }}
                className="ml-auto rounded-md border border-rose-300 px-3 py-1.5 text-sm text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400"
              >
                apagar vínculo
              </button>
            )}
          </div>
        </div>
      )}

      {representantes.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-slate-400">Nenhum representante vinculado ainda.</p>
      ) : (
        <Ordenavel linhas={representantes} ordemNatural="do cadastro" valorDe={(r, c) => (c === "clientes" ? r.clientes.length : c === "marcas" ? marcasDosClientes(r.clientes, marcasDe).length : (r as unknown as Record<string, unknown>)[c])}>
          {(o) => (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-400">
                  <ThOrdenavel {...o.cabecalho("nome", true)} className="px-4 py-2">Representante</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("clientes")} className="px-3 py-2">Clientes</ThOrdenavel>
                  <ThOrdenavel {...o.cabecalho("marcas")} className="px-3 py-2">Marcas</ThOrdenavel>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {o.linhas.map((r) => (
                  <tr key={r.id} className={`border-t border-slate-100 dark:border-slate-900 ${r.ativo ? "" : "text-slate-400"}`}>
                    <td className="px-4 py-1.5">
                      {r.nome ?? "—"}
                      <span className="block text-xs text-slate-400">
                        {r.email}
                        {!r.ativo && " · inativo"}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-xs">{r.clientes.length ? r.clientes.join(", ") : <span className="text-amber-700 dark:text-amber-400">nenhum: ele pode pedir para qualquer cliente</span>}</td>
                    <td className="px-3 py-1.5 text-xs" title="As marcas vinculadas aos clientes dele no Cadastro.">{marcasDosClientes(r.clientes, marcasDe).join(", ") || "-"}</td>
                    <td className="px-3 py-1.5 text-right">
                      {podeEditar && (
                        <button type="button" onClick={() => setEditando({ ...r })} className="text-xs text-teal-700 underline hover:text-teal-900 dark:text-teal-400">
                          editar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Ordenavel>
      )}
    </section>
  );
}

function marcasDosClientes(clientes: readonly string[], marcasDe: (cliente: string) => string[]): string[] {
  return [...new Set(clientes.flatMap((c) => marcasDe(c)))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function ListaDeNomes({ rotulo, valores, opcoes, onChange, placeholder }: { rotulo: string; valores: string[]; opcoes: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [novo, setNovo] = useState("");
  const adicionar = () => {
    const v = novo.trim();
    if (!v) return;
    if (!valores.some((x) => x.trim().toUpperCase() === v.toUpperCase())) onChange([...valores, v]);
    setNovo("");
  };
  return (
    <div>
      <span className="block text-xs text-slate-500">{rotulo}</span>
      <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
        {valores.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {v}
            <button type="button" onClick={() => onChange(valores.filter((x) => x !== v))} className="text-slate-400 hover:text-rose-600" title="tirar">
              ×
            </button>
          </span>
        ))}
        <span className="flex min-w-[16rem] flex-1 items-center gap-1">
          <span className="flex-1">
            <CampoComSugestao valor={novo} onChange={setNovo} opcoes={opcoes.filter((o) => !valores.includes(o))} placeholder={placeholder} vazio="Nome novo: pode escrever e adicionar." />
          </span>
          <button type="button" onClick={adicionar} disabled={!novo.trim()} className={BOTAO_SEC}>
            adicionar
          </button>
        </span>
      </div>
    </div>
  );
}
