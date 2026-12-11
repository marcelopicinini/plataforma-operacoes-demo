"use client";

import { useMemo, useState } from "react";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import { chaveDoTipo, chaveFraca } from "@/lib/projetos/normalizar";
import type { ItemDeCadastro, TipoDeCadastro } from "@/lib/projetos/useCadastro";

export default function CampoDeCadastro({
  tipo,
  rotulo,
  valor,
  onChange,
  opcoes,
  placeholder,
  itens,
  podeCadastrar,
  onCriar,
  onReativar,
  semPermissao,
}: {
  tipo: TipoDeCadastro;

  rotulo: string;
  valor: string;
  onChange: (v: string) => void;

  opcoes: string[];
  placeholder?: string;

  itens: ItemDeCadastro[];
  podeCadastrar: boolean;
  onCriar: (tipo: TipoDeCadastro, nome: string) => Promise<string | null>;
  onReativar: (item: ItemDeCadastro) => Promise<string | null>;

  semPermissao?: string;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const [resolvido, setResolvido] = useState<string | null>(null);

  const situacao = useMemo(() => {
    const escrito = valor.trim();
    if (escrito.length < 2) return { estado: "vazio" as const };
    const k = chaveDoTipo(tipo, escrito);
    const doTipo = itens.filter((i) => i.tipo === tipo);

    const ativo = doTipo.find((i) => i.ativo && chaveDoTipo(tipo, i.nome) === k);
    if (ativo) return { estado: "ok" as const, item: ativo };

    const desligado = doTipo.find((i) => !i.ativo && chaveDoTipo(tipo, i.nome) === k);
    if (desligado) return { estado: "desligado" as const, item: desligado };

    const kf = chaveFraca(escrito);
    const parecidos = doTipo
      .filter((i) => chaveFraca(i.nome) === kf)
      .sort((a, b) => b.vezes - a.vezes)
      .slice(0, 3);

    return { estado: "novo" as const, parecidos };
  }, [valor, itens, tipo]);

  const jaResolvido = resolvido !== null && chaveDoTipo(tipo, resolvido) === chaveDoTipo(tipo, valor);

  async function cadastrar() {
    setOcupado(true);
    setAviso(null);
    const err = await onCriar(tipo, valor.trim());
    setOcupado(false);
    if (err) return setAviso(err);
    setResolvido(valor.trim());
  }

  async function religar(item: ItemDeCadastro) {
    setOcupado(true);
    setAviso(null);
    const err = await onReativar(item);
    setOcupado(false);
    if (err) return setAviso(err);

    onChange(item.nome);
    setResolvido(item.nome);
  }

  return (
    <div>
      <CampoComSugestao
        valor={valor}
        onChange={(v) => {
          setAviso(null);
          onChange(v);
        }}
        opcoes={opcoes}
        placeholder={placeholder}
        vazio={`Não está na lista de ${rotulo}s ativas. Pode escrever assim mesmo.`}
      />

      {aviso && <p className="mt-1 text-xs text-rose-700 dark:text-rose-400">{aviso}</p>}

      {!jaResolvido && situacao.estado === "desligado" && (
        <div className="mt-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs dark:border-amber-700/50 dark:bg-amber-500/10">
          <p className="text-amber-900 dark:text-amber-300">
            <strong>{situacao.item.nome}</strong> existe no cadastro, mas está{" "}
            <strong>desligado</strong>
            {situacao.item.ultimo_uso
              ? ` — último uso em ${new Date(`${situacao.item.ultimo_uso}T12:00:00`).toLocaleDateString("pt-BR")}`
              : ""}
            .
          </p>
          {podeCadastrar && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => religar(situacao.item)}
              className="mt-1.5 rounded border border-amber-500 px-2 py-0.5 text-xs font-medium text-amber-800 transition hover:bg-amber-100 disabled:opacity-40 dark:text-amber-300 dark:hover:bg-amber-500/20"
            >
              {ocupado ? "…" : "Religar e usar este nome"}
            </button>
          )}
          <p className="mt-1 text-amber-800/70 dark:text-amber-400/70">
            Sem religar, a ficha grava o que você escreveu — só não entra na lista de sugestão.
          </p>
        </div>
      )}

      {!jaResolvido && situacao.estado === "novo" && (
        <div className="mt-1.5 rounded-md border border-sky-300 bg-sky-50 px-2.5 py-2 text-xs dark:border-sky-700/50 dark:bg-sky-500/10">
          <p className="text-sky-900 dark:text-sky-300">
            <strong>{rotulo} nova.</strong> “{valor.trim()}” não está no cadastro.
          </p>

          {situacao.parecidos.length > 0 && (
            <p className="mt-1 text-sky-800/80 dark:text-sky-400/80">
              Parecido com{" "}
              {situacao.parecidos.map((p, i) => (
                <span key={p.id}>
                  {i > 0 ? ", " : ""}
                  <button
                    type="button"
                    onClick={() => {
                      onChange(p.nome);
                      setResolvido(p.nome);
                    }}
                    className="underline"
                  >
                    {p.nome}
                  </button>
                  {!p.ativo ? " (desligada)" : ""}
                </span>
              ))}
              . Clique para usar em vez de criar.
            </p>
          )}

          {!podeCadastrar && semPermissao && <p className="mt-1 text-sky-800/80 dark:text-sky-400/80">{semPermissao}</p>}
          {podeCadastrar && (
            <button
              type="button"
              disabled={ocupado}
              onClick={cadastrar}
              className="mt-1.5 rounded border border-sky-500 px-2 py-0.5 text-xs font-medium text-sky-800 transition hover:bg-sky-100 disabled:opacity-40 dark:text-sky-300 dark:hover:bg-sky-500/20"
            >
              {ocupado ? "…" : `Cadastrar como ${rotulo} nova`}
            </button>
          )}
        </div>
      )}

      {jaResolvido && (
        <p className="mt-1 text-xs text-teal-700 dark:text-teal-400">
          Pronto: <strong>{valor.trim()}</strong> está na lista.
        </p>
      )}
    </div>
  );
}
