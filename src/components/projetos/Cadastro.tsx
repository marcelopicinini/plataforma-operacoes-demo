"use client";

import { Carregando, ThOrdenavel } from "@/components/ui/base";
import { useMemo, useState } from "react";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import {
  SECOES,
  GRUPOS_DE_CADASTRO,
  useCadastro,
  type ItemDeCadastro,
  type TipoDeCadastro,
} from "@/lib/projetos/useCadastro";
import RegraEtiquetas from "./RegraEtiquetas";
import { CORTE_VIROU, FONTE_OFICIAL_TEXTO } from "@/lib/projetos/corte";
import ClientesCadastro from "./ClientesCadastro";
import DeParaCadastro from "./DeParaCadastro";
import RepresentantesCadastro from "./RepresentantesCadastro";
import Ordenavel from "@/components/ui/Ordenavel";

const dataBr = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR") : "—";

function mesesDesde(iso: string | null): number | null {
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00`);
  if (isNaN(+d)) return null;
  const hoje = new Date();
  return (hoje.getFullYear() - d.getFullYear()) * 12 + (hoje.getMonth() - d.getMonth());
}

const CHIP_FONTE: Record<"erp" | "historico" | "manual", { texto: string; classe: string }> = {
  erp: {
    texto: "vem do ERP",
    classe:
      "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
  },
  historico: {
    texto: "vem do nosso histórico",
    classe:
      "bg-teal-100 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300",
  },
  manual: {
    texto: "só cadastro manual",
    classe:
      "bg-slate-200 text-slate-700 dark:bg-slate-700/50 dark:text-slate-300",
  },
};

const AREAS: { id: AreaDoCadastro; rotulo: string; explica: string }[] = [
  { id: "listas", rotulo: "Listas", explica: "o vocabulário que a Nova ficha sugere: família, liga, geometria, projetista, representante, marca" },
  { id: "clientes", rotulo: "Clientes", explica: "prazo em dias úteis, representante e as marcas de cada cliente" },

  { id: "representantes", rotulo: "Representantes", explica: "os clientes de cada representante, e as marcas que vêm com eles" },
  { id: "depara", rotulo: "De-para", explica: "escolher a família preenche a geometria e a liga sozinhas" },
  { id: "etiquetas", rotulo: "Etiquetas", explica: "quantas etiquetas cada cliente leva, e o corte oficial" },
];

type AreaDoCadastro = "listas" | "clientes" | "representantes" | "depara" | "etiquetas";

export default function Cadastro() {
  const acesso = useAcessoDaTela("projetos.cadastro", ["admin"]);
  const { itens, porTipo, carregado, tabelaExiste, erro, criar, alternar, renomear } =
    useCadastro();
  const [area, setArea] = useState<AreaDoCadastro>("listas");
  const [secao, setSecao] = useState<TipoDeCadastro>("familia");
  const [busca, setBusca] = useState("");

  const [novo, setNovo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [nomeEditado, setNomeEditado] = useState("");

  const info = SECOES.find((s) => s.tipo === secao)!;
  const daSecao = useMemo(() => porTipo(secao), [porTipo, secao]);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return daSecao

      .filter((i) => i.ativo)
      .filter((i) => !t || i.nome.toLowerCase().includes(t) || (i.centro ?? "").toLowerCase().includes(t))
      .sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome, "pt-BR"));
  }, [daSecao, busca]);

  const contagem = useMemo(() => {
    const m = new Map<TipoDeCadastro, { ativos: number; inativos: number }>();
    for (const s of SECOES) m.set(s.tipo, { ativos: 0, inativos: 0 });
    for (const i of itens) {
      const c = m.get(i.tipo);
      if (!c) continue;
      if (i.ativo) c.ativos++;
      else c.inativos++;
    }
    return m;
  }, [itens]);

  if (!acesso.carregado || !carregado) {
    return <Carregando />;
  }
  if (!acesso.podeVer) {
    return (
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
        O cadastro do Engenharia de Variantes é da engenharia e do comercial.
      </p>
    );
  }
  if (!tabelaExiste) {
    return (
      <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
        A tabela do cadastro ainda não existe. Rode, no SQL Editor do Supabase,{" "}
        <code className="font-mono">76-variantes-cadastro.sql</code> — ela cria a tabela{" "}
        <strong>e já a preenche</strong> com o vocabulário do histórico de fichas.
      </p>
    );
  }

  const podeEditar = acesso.podeEditar;

  async function salvarNovo() {
    setSalvando(true);
    setAviso(null);
    const err = await criar(secao, novo, {});
    setSalvando(false);
    if (err) return setAviso(err);
    setNovo("");
  }

  return (
    <div className="space-y-4">

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {AREAS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setArea(a.id)}
            title={a.explica}
            className={`rounded-md border px-3 py-1.5 text-sm transition ${
              a.id === area
                ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {a.rotulo}
          </button>
        ))}
        <span className="self-center text-xs text-slate-400">
          {AREAS.find((a) => a.id === area)?.explica}
        </span>
      </div>

      {(aviso || erro) && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {aviso ?? erro}
        </p>
      )}

      {area === "listas" && (
        <>

      <div className="space-y-2">
        {GRUPOS_DE_CADASTRO.map((g) => (
          <div key={g.id} className="flex flex-wrap items-center gap-2">
            <span className="w-24 shrink-0 text-xs font-medium uppercase tracking-wide text-slate-400" title={g.explica}>
              {g.rotulo}
            </span>
            {SECOES.filter((s) => s.grupo === g.id).map((s) => {
          const c = contagem.get(s.tipo) ?? { ativos: 0, inativos: 0 };
          const atual = s.tipo === secao;
          return (
            <button
              key={s.tipo}
              type="button"
              onClick={() => {
                setSecao(s.tipo);
                setBusca("");
                setNovo("");
                setAviso(null);
                setEditando(null);
              }}
              className={`rounded-md border px-3 py-1.5 text-sm transition ${
                atual
                  ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
                  : "border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              {s.rotulo}
              <span className={`ml-1.5 text-xs ${atual ? "" : "text-slate-400"}`}>

                {c.ativos}
              </span>
            </button>
          );
            })}
          </div>
        ))}
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-3 flex flex-wrap items-baseline gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {info.rotulo}
          </h2>
          <span
            className={`rounded px-2 py-0.5 text-[0.7rem] font-medium ${CHIP_FONTE[info.fonte].classe}`}
          >
            {CHIP_FONTE[info.fonte].texto}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            alimenta {info.paraQue}
          </span>
        </div>

        {info.medida && (

          <p className="mb-4 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
            {info.medida}
          </p>
        )}

        {podeEditar && (
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input
              value={novo}
              onChange={(e) => setNovo(e.target.value)}
              onKeyDown={(e) => {

                if (e.key === "Enter" && novo.trim() && !salvando) salvarNovo();
              }}
              placeholder={`cadastrar ${info.rotulo.toLowerCase().replace(/s$/, "")} novo…`}
              className="w-full max-w-sm rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={salvando || !novo.trim()}
              onClick={salvarNovo}
              className="rounded-md bg-teal-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-teal-700 disabled:opacity-40"
            >
              {salvando ? "…" : "Cadastrar"}
            </button>
          </div>
        )}

        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="filtrar…"
            className="w-full max-w-xs rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />

        </div>

        {visiveis.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            {daSecao.length === 0
              ? info.fonte === "manual"
                ? `Nenhum ${info.rotulo.toLowerCase().replace(/s$/, "")} cadastrado ainda. Esta seção só se preenche à mão.`
                : "Nada aqui ainda."
              : `Nenhum dos ${daSecao.length} casa com “${busca}”.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Ordenavel linhas={visiveis} ordemNatural="do cadastro">
              {(o) => (
                <table className="w-full text-sm [&_td]:pr-4 [&_td:last-child]:pr-0 [&_th]:pr-4 [&_th:last-child]:pr-0">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs text-slate-500 dark:border-slate-800">
                      <ThOrdenavel {...o.cabecalho("nome", true)} maiusculas={false} className="pb-1 font-medium">Nome</ThOrdenavel>

                      <ThOrdenavel {...o.cabecalho("origem", true)} maiusculas={false} className="pb-1 font-medium">Origem</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("vezes")} alinhamento="direita" maiusculas={false} className="pb-1 font-medium">Usado</ThOrdenavel>
                      <ThOrdenavel {...o.cabecalho("ultimo_uso")} maiusculas={false} className="pb-1 font-medium">Último uso</ThOrdenavel>
                      <th className="pb-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {o.linhas.map((i) => (
                      <Linha
                        key={i.id}
                        item={i}
                        mostrarCentro={false}
                        podeEditar={podeEditar}
                        editando={editando === i.id}
                        nomeEditado={nomeEditado}
                        onEditar={() => {
                          setEditando(i.id);
                          setNomeEditado(i.nome);
                        }}
                        onNome={setNomeEditado}
                        onCancelar={() => setEditando(null)}
                        onSalvar={async () => {
                          const err = await renomear(i, nomeEditado);
                          if (err) return setAviso(err);
                          setEditando(null);
                        }}
                        onAlternar={async () => {
                          const err = await alternar(i);
                          if (err) setAviso(err);
                        }}
                      />
                    ))}
                  </tbody>
                </table>
              )}
            </Ordenavel>
          </div>
        )}
      </section>

      <p className="text-xs text-slate-400">
        Desligar peça o nome das listas de sugestão da <strong>Nova ficha</strong>{" "}
        e da lista acima. Nenhuma ficha muda: o nome fica gravado como texto em
        cada ficha que o usou.
      </p>
        </>
      )}

      {area === "clientes" && <ClientesCadastro podeEditar={acesso.podeEditar} />}
      {area === "representantes" && <RepresentantesCadastro podeEditar={acesso.podeEditar} />}
      {area === "depara" && <DeParaCadastro podeEditar={acesso.podeEditar} />}
      {area === "etiquetas" && (
        <>
          <RegraEtiquetas podeEditar={acesso.podeEditar} />
          <CorteOficial />
        </>
      )}
    </div>
  );
}

function CorteOficial() {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        Corte oficial da engenharia
      </h2>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {FONTE_OFICIAL_TEXTO}
      </p>
      <p className="mt-3 max-w-3xl text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Da virada em diante as telas de trabalho mostram só o que nasceu aqui. Os
        três anos que vieram da planilha continuam inteiros e sem alteração
        alguma, visíveis na aba <strong>Análises</strong>, que é o histórico.
      </p>
      <p
        className={`mt-3 inline-block rounded-md px-3 py-1.5 text-xs font-medium ${
          CORTE_VIROU
            ? "bg-teal-50 text-teal-800 dark:bg-teal-950/40 dark:text-teal-300"
            : "bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
        }`}
      >
        {CORTE_VIROU
          ? "Virado: as telas de trabalho já ignoram o histórico."
          : "Ainda não virado: as telas seguem mostrando o que veio da planilha."}
      </p>
      {!CORTE_VIROU && (
        <p className="mt-3 max-w-3xl text-xs leading-relaxed text-slate-400">
          A virada não é automática na data, e isso é de propósito: primeiro
          importa-se a programação dos itens em desenvolvimento, confere-se que
          eles apareceram, e só então alguém vira a chave. Data no calendário não
          sabe se a importação rodou.
        </p>
      )}
    </section>
  );
}

function Linha({
  item,
  mostrarCentro,
  podeEditar,
  editando,
  nomeEditado,
  onEditar,
  onNome,
  onCancelar,
  onSalvar,
  onAlternar,
}: {
  item: ItemDeCadastro;
  mostrarCentro: boolean;
  podeEditar: boolean;
  editando: boolean;
  nomeEditado: string;
  onEditar: () => void;
  onNome: (v: string) => void;
  onCancelar: () => void;
  onSalvar: () => void;
  onAlternar: () => void;
}) {
  const meses = mesesDesde(item.ultimo_uso);
  return (
    <tr
      className={`border-b border-slate-100 last:border-0 dark:border-slate-900 ${
        item.ativo ? "" : "opacity-50"
      }`}
    >
      <td className="py-2 text-slate-800 dark:text-slate-200">
        {editando ? (
          <input
            value={nomeEditado}
            autoFocus
            onChange={(e) => onNome(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSalvar();
              if (e.key === "Escape") onCancelar();
            }}
            className="w-full max-w-xs rounded border border-teal-400 px-2 py-0.5 text-sm dark:bg-slate-900"
          />
        ) : (
          <>
            {item.nome}
            {!item.ativo && (
              <span className="ml-2 text-[0.7rem] text-slate-400">desligado</span>
            )}
          </>
        )}
      </td>

      {mostrarCentro && (
        <td className="py-2 text-xs text-slate-600 dark:text-slate-400">{item.centro ?? "—"}</td>
      )}

      <td className="py-2 text-xs text-slate-500">
        {item.origem === "erp"
          ? `ERP${item.codigo_erp ? ` · ${item.codigo_erp}` : ""}`
          : item.origem === "historico"
            ? "histórico"
            : "à mão"}
      </td>

      <td className="py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
        {item.vezes > 0 ? `${item.vezes}×` : "—"}
      </td>

      <td className="py-2 text-xs text-slate-500">
        {dataBr(item.ultimo_uso)}

        {meses !== null && meses >= 12 && (
          <span className="block text-slate-400">há {meses} meses</span>
        )}
      </td>

      <td className="py-2 text-right">
        {podeEditar && (
          <span className="flex justify-end gap-1">
            {editando ? (
              <>
                <button
                  type="button"
                  onClick={onSalvar}
                  className="rounded border border-teal-500 px-2 py-0.5 text-xs text-teal-700 transition hover:bg-teal-50 dark:text-teal-400"
                >
                  salvar
                </button>
                <button
                  type="button"
                  onClick={onCancelar}
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-500 transition dark:border-slate-700"
                >
                  cancelar
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onEditar}
                  title="corrigir a grafia"
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-500 transition hover:border-teal-400 hover:text-teal-600 dark:border-slate-700 dark:text-slate-400"
                >
                  renomear
                </button>
                <button
                  type="button"
                  onClick={onAlternar}
                  title={
                    item.ativo
                      ? "sai das listas da Nova ficha; nenhuma ficha muda"
                      : "volta a aparecer nas listas da Nova ficha"
                  }
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs text-slate-500 transition hover:border-amber-400 hover:text-amber-600 dark:border-slate-700 dark:text-slate-400"
                >
                  {item.ativo ? "desligar" : "ligar"}
                </button>
              </>
            )}
          </span>
        )}
      </td>
    </tr>
  );
}
