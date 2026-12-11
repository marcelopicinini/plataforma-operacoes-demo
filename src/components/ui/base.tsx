import TextoRecolhivel from "@/components/ui/TextoRecolhivel";
import type { ReactNode } from "react";
import { dicaDaOrdem, type Ordem as OrdemDaTabela } from "@/lib/tabela/ordem";

export const INPUT =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";

export function botao(
  tom: "firme" | "calmo" | "atencao" | "ruim" = "firme",
  tamanho: "normal" | "medio" | "pequeno" = "normal"
): string {
  const medida = {
    normal: "px-3 py-2 text-sm",
    medio: "px-3 py-1.5 text-sm",
    pequeno: "px-2.5 py-1 text-xs",
  }[tamanho];
  const cor = {
    firme: "bg-teal-600 font-medium text-white hover:bg-teal-700",
    calmo:
      "border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800",
    atencao:
      "border border-amber-500 font-medium text-amber-800 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-500/10",
    ruim:
      "border border-rose-400 font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10",
  }[tom];
  return `rounded-md ${medida} ${cor} transition disabled:opacity-40`;
}

export const BOTAO = botao("firme");

export const BOTAO_SECUNDARIO = botao("calmo");

export const BOTAO_ATENCAO = botao("atencao");

export const BOTAO_RUIM = botao("ruim");

export const botaoMiudo = (ativo: boolean, toque = false): string =>
  `rounded border px-2 py-0.5 text-xs transition ${toque ? "pointer-coarse:min-h-10 pointer-coarse:px-3 " : ""}${
    ativo
      ? "border-teal-500 bg-teal-50 font-medium text-teal-700 dark:bg-teal-500/10 dark:text-teal-400"
      : "border-slate-300 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
  }`;

export function Campo({
  rotulo,
  ajuda,
  obrigatorio,
  children,
}: {
  rotulo: string;
  ajuda?: string;
  obrigatorio?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-slate-500 dark:text-slate-400">
        {rotulo}
        {obrigatorio && <span className="text-rose-500"> *</span>}
        {ajuda && <span className="text-slate-400"> · {ajuda}</span>}
      </span>
      {children}
    </label>
  );
}

export function CaixaDeCabecalho({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950 ${className}`}>{children}</div>
  );
}

export function Cartao({
  titulo,
  valor,
  tom = "neutro",
  sufixo,
}: {
  titulo: string;
  valor: number | string;
  tom?: "neutro" | "ruim" | "atencao" | "bom";
  sufixo?: string;
}) {
  const cor =
    tom === "ruim"
      ? "text-rose-700 dark:text-rose-400"
      : tom === "atencao"
        ? "text-amber-700 dark:text-amber-400"
        : tom === "bom"
          ? "text-emerald-700 dark:text-emerald-400"
          : "text-marca";
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-950">
      <div className="text-xs text-slate-500 dark:text-slate-400">{titulo}</div>
      <div className={`mt-0.5 text-2xl font-bold tabular-nums ${cor}`}>{valor}</div>
      {sufixo && <div className="text-[0.7rem] text-slate-400">{sufixo}</div>}
    </div>
  );
}

export function Secao({
  titulo,
  explica,
  acoes,
  children,
}: {
  titulo: string;

  explica?: ReactNode;

  acoes?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">

      <div className="-mx-4 -mt-4 mb-1 flex flex-wrap items-start justify-between gap-3 rounded-t-lg border-b border-slate-200/70 bg-faixa px-4 py-2.5 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-marca">{titulo}</h2>
          {explica && <TextoRecolhivel texto={explica} className="mt-0.5 max-w-2xl text-xs text-slate-500 dark:text-slate-400" />}
        </div>
        {acoes}
      </div>
      {children}
    </section>
  );
}

export function Chip({
  rotulo,
  tom,
  title,
}: {
  rotulo: string;
  tom: "fila" | "trabalho" | "espera" | "cliente" | "bom" | "ruim" | "neutro";
  title?: string;
}) {
  const classe: Record<typeof tom, string> = {
    fila: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
    trabalho: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300",
    espera: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
    cliente: "bg-violet-100 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300",
    bom: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
    ruim: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
    neutro: "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  };
  return (
    <span className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold ${classe[tom]}`} title={title}>
      {rotulo}
    </span>
  );
}

export function Aviso({ texto, tom = "ok" }: { texto: string | null; tom?: "ok" | "atencao" | "ruim" }) {
  if (!texto) return null;
  const classe =
    tom === "ruim"
      ? "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300"
      : tom === "atencao"
        ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300"
        : "bg-teal-50 text-teal-800 dark:bg-teal-500/10 dark:text-teal-300";
  return <p className={`rounded-md px-3 py-2 text-sm ${classe}`}>{texto}</p>;
}

export function Carregando({ oQue }: { oQue?: string } = {}) {
  return (
    <p className="py-10 text-center text-sm text-slate-400">
      Carregando{oQue ? ` ${oQue}` : ""}…
    </p>
  );
}

export function Vazio({ titulo, comoResolver }: { titulo: string; comoResolver?: ReactNode }) {
  return (
    <div className="rounded-lg border border-slate-200 px-4 py-8 text-center dark:border-slate-800">
      <p className="text-sm text-slate-500 dark:text-slate-400">{titulo}</p>
      {comoResolver && <p className="mt-1 text-xs text-slate-400">{comoResolver}</p>}
    </div>
  );
}

export function SemAcesso({ deQuem }: { deQuem: string }) {
  return (
    <p className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-700/50 dark:bg-amber-500/10 dark:text-amber-300">
      Esta tela é {deQuem}. Peça a liberação do seu grupo de acesso.
    </p>
  );
}

export { SemTabela } from "@/components/ui/SemTabela";

export function ThOrdenavel({
  coluna,
  ordem,
  ordenar,
  ordemNatural,
  alinhamento = "esquerda",
  texto = false,
  maiusculas = true,
  title,
  className,
  children,
}: {
  coluna: string;
  ordem: OrdemDaTabela | null;
  ordenar: (coluna: string, texto?: boolean) => void;

  ordemNatural: string;
  alinhamento?: "esquerda" | "direita";

  texto?: boolean;

  maiusculas?: boolean;
  title?: string;

  className?: string;
  children: ReactNode;
}) {
  const ativa = ordem?.coluna === coluna;
  return (

    <th data-ordenavel="" className={`${alinhamento === "direita" ? "text-right" : "text-left"} ${className ?? ""}`} title={title}>
      <button
        type="button"
        onClick={() => ordenar(coluna, texto)}
        title={dicaDaOrdem(ordem, coluna, ordemNatural)}
        className={`inline-flex items-center gap-1 ${maiusculas ? "uppercase" : ""} ${ativa ? "text-teal-700 dark:text-teal-400" : "hover:text-slate-900 dark:hover:text-slate-100"}`}
      >
        {children}
        <span className="inline-block w-2 text-[9px]">{ativa ? (ordem?.direcao === "desc" ? "▼" : "▲") : ""}</span>
      </button>
    </th>
  );
}
