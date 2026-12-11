"use client";

export default function NotaDaCopia({ sincronizadaEm, erro }: { sincronizadaEm: string | null; erro: string | null }) {
  return (
    <>
      <span
        className="text-slate-400"
        title="A base de ensaios fica neste computador e pede ao banco só o que mudou: ao abrir, ao voltar para a aba, a cada 3 minutos e depois de gravar."
      >
        {" "}· guardados neste computador, atualizado{" "}
        {sincronizadaEm ? `às ${new Date(sincronizadaEm).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "agora"}
      </span>
      {erro && <span className="text-amber-700 dark:text-amber-400"> · {erro}</span>}
    </>
  );
}
