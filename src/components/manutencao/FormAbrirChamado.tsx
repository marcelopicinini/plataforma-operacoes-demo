"use client";

import { reduzirFoto } from "@/lib/manutencao/fotos";
import { useEffect, useMemo, useState } from "react";
import {
  validarAbertura,
  chaveDoEnvio,
  URGENCIAS,
  TIPOS,
  LIMITES,
} from "@/lib/manutencao/abertura";
import {
  equipamentoConhecido,
  parecidos,
  EQUIPAMENTO_OUTROS,
} from "@/lib/manutencao/equipamentos";
import { localOficial } from "@/lib/manutencao/normalizarLocal";
import { nomeParaSolicitante } from "@/lib/perfil/useMeuNome";
import CampoComSugestao from "@/components/ui/CampoComSugestao";
import { botao } from "@/components/ui/base";
import { criarClienteNavegador } from "@/lib/supabase/client";

const VAZIO = {
  solicitante: "",
  solicitanteEmail: "",
  setor: "",
  local: "",
  descricao: "",
  urgencia: "Média",
  tipo: TIPOS[0] as string,
  isca: "",
};

function Obrigatorio() {
  return (
    <span aria-hidden="true" className="font-semibold text-teal-700 dark:text-teal-400">
      *
    </span>
  );
}

export default function FormAbrirChamado() {
  const [form, setForm] = useState(VAZIO);

  /* eslint-disable react-hooks/set-state-in-effect */
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const supabase = criarClienteNavegador();
        const { data: sessao } = await supabase.auth.getUser();
        const u = sessao?.user;
        if (!u || !vivo) return;
        const { data: perfil } = await supabase
          .from("perfis")
          .select("nome, email, setor")
          .eq("id", u.id)
          .maybeSingle();
        if (!vivo) return;

        const email = (perfil?.email ?? u.email ?? "").trim();
        const nome = nomeParaSolicitante(perfil?.nome as string | null, email);
        const setorPerfil = ((perfil as { setor?: string | null } | null)?.setor ?? "").trim();
        setForm((f) => ({
          ...f,
          solicitante: f.solicitante || nome,
          solicitanteEmail: f.solicitanteEmail || email,
          setor: f.setor || setorPerfil,
        }));
      } catch {

      }
    })();
    return () => {
      vivo = false;
    };
  }, []);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState(false);

  const [fotos, setFotos] = useState<File[]>([]);
  const [avisoDasFotos, setAvisoDasFotos] = useState<string | null>(null);
  const [locais, setLocais] = useState<string[]>([]);
  const [setores, setSetores] = useState<string[]>([]);

  const [emailAtivo, setEmailAtivo] = useState(false);

  const [confirmouNovo, setConfirmouNovo] = useState(false);

  const [chave, setChave] = useState(() => chaveDoEnvio());

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get("equipamento")?.trim();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (q) setForm((f) => (f.local ? f : { ...f, local: q }));
    } catch {

    }
  }, []);

  useEffect(() => {
    fetch("/api/abrir-chamado")
      .then((r) => r.json())
      .then((d) => {
        setLocais(Array.isArray(d.locais) ? d.locais : []);
        setSetores(Array.isArray(d.setores) ? d.setores : []);
        setEmailAtivo(Boolean(d.emailAtivo));
      })
      .catch(() => {

      });
  }, []);

  const equipamentoNovo = useMemo(
    () =>
      locais.length > 0 &&
      form.local.trim().length > 1 &&
      equipamentoConhecido(form.local, locais) === null,
    [form.local, locais]
  );

  const oficialDoMapa = useMemo(
    () => (equipamentoNovo ? localOficial(form.local) : null),
    [equipamentoNovo, form.local]
  );
  const semelhantes = useMemo(
    () => (equipamentoNovo && !oficialDoMapa ? parecidos(form.local, locais) : []),
    [equipamentoNovo, oficialDoMapa, form.local, locais]
  );

  const problemas = useMemo(() => {
    const p = validarAbertura(form).problemas;
    if (equipamentoNovo && !confirmouNovo) {
      p.push("Confirme que o equipamento é novo, ou escolha um da lista.");
    }
    return p;
  }, [form, equipamentoNovo, confirmouNovo]);

  const comecou =
    form.solicitante.trim() !== "" ||
    form.local.trim() !== "" ||
    form.descricao.trim() !== "";

  const campo = (k: keyof typeof VAZIO) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (problemas.length > 0) {
      setErro(problemas.join(" "));
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      const r = await fetch("/api/abrir-chamado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, chave }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErro(d.erro ?? "Não consegui registrar. Tente de novo.");
      } else {
        let falharam = 0;
        for (const f of fotos.slice(0, 3)) {
          try {
            const pronta = await reduzirFoto(f);
            const corpo = new FormData();
            corpo.set("chave", chave);
            corpo.set("foto", pronta);
            const rf = await fetch("/api/abrir-chamado/foto", { method: "POST", body: corpo });
            if (!rf.ok) falharam++;
          } catch {
            falharam++;
          }
        }
        setAvisoDasFotos(fotos.length ? (falharam ? `${fotos.length - falharam} de ${fotos.length} fotos foram junto; as outras não subiram (mande pela equipe da manutenção).` : `${fotos.length === 1 ? "A foto foi junto" : `As ${fotos.length} fotos foram junto`}.`) : null);
        setPronto(true);
      }
    } catch {
      setErro("Sem conexão com a plataforma. Tente de novo em instantes.");
    }
    setEnviando(false);
  }

  if (pronto) {
    return (
      <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-8 text-center dark:border-emerald-700/50 dark:bg-emerald-500/10">
        <p className="text-xl font-semibold text-emerald-900 dark:text-emerald-200">
          Chamado aberto.
        </p>
        {avisoDasFotos && <p className="mt-2 text-sm text-emerald-800 dark:text-emerald-300">{avisoDasFotos}</p>}
        <p className="mt-2 text-emerald-800 dark:text-emerald-300">
          A manutenção já enxerga ele na fila. Se for urgente e a máquina estiver parada,
          avise a equipe direto também.
        </p>
        <button
          type="button"
          onClick={() => {

            setForm((f) => ({ ...VAZIO, solicitante: f.solicitante, setor: f.setor, solicitanteEmail: f.solicitanteEmail }));
            setChave(chaveDoEnvio());
            setFotos([]);
            setAvisoDasFotos(null);
            setPronto(false);
          }}
          className={`mt-5 ${botao("firme")}`}
        >
          Abrir outro chamado
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-4">

      <input
        type="text"
        name="site"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={form.isca}
        onChange={(e) => campo("isca")(e.target.value)}
        className="absolute left-[-9999px] h-0 w-0 opacity-0"
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Seu nome <Obrigatorio />
          </span>
          <input
            value={form.solicitante}
            onChange={(e) => campo("solicitante")(e.target.value)}
            maxLength={LIMITES.solicitante}
            autoFocus
            aria-required="true"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Setor
          </span>
          <div className="mt-1">
            <CampoComSugestao
              valor={form.setor}
              onChange={campo("setor")}
              opcoes={setores}
              maxLength={LIMITES.setor}
              placeholder="Escolha ou escreva"
            />
          </div>
        </label>
      </div>

      <label className="block">

        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Equipamento <Obrigatorio />
        </span>

        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Se não for para uma máquina ou para a produção, escolha{" "}
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {EQUIPAMENTO_OUTROS}
          </span>{" "}
          na lista.
        </p>
        <div className="mt-1">
          <CampoComSugestao
            valor={form.local}
            onChange={(v) => {
              campo("local")(v);

              setConfirmouNovo(false);
            }}
            opcoes={locais}
            maxLength={LIMITES.local}
            placeholder="Clique para ver a lista, ou escreva se for novo"
          />
        </div>

        {equipamentoNovo && (
          <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">

            {oficialDoMapa ? (
              <>
                <p className="text-sm text-amber-900 dark:text-amber-300">
                  <strong>{form.local.trim()}</strong> é o jeito antigo de escrever{" "}
                  <strong>{oficialDoMapa}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    campo("local")(oficialDoMapa);
                    setConfirmouNovo(false);
                  }}
                  className={`mt-2 ${botao("atencao", "medio")}`}
                >
                  Usar {oficialDoMapa}
                </button>
              </>
            ) : semelhantes.length > 0 ? (
              <>
                <p className="text-sm text-amber-900 dark:text-amber-300">
                  Não achei <strong>{form.local.trim()}</strong> na lista. Era um
                  destes?
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {semelhantes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        campo("local")(s);
                        setConfirmouNovo(false);
                      }}
                      className="rounded-full border border-amber-400 px-3 py-1 text-xs text-amber-900 transition hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-500/20"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-amber-900 dark:text-amber-300">
                <strong>{form.local.trim()}</strong> não está na lista de
                máquinas da manutenção.
              </p>
            )}
            <label className="mt-2 flex items-center gap-2 text-sm text-amber-900 dark:text-amber-300">
              <input
                type="checkbox"
                checked={confirmouNovo}
                onChange={(e) => setConfirmouNovo(e.target.checked)}
                className="h-4 w-4"
              />
              É um equipamento novo, pode cadastrar assim.
            </label>
          </div>
        )}
      </label>

      <label className="block">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
          O que está acontecendo <Obrigatorio />
        </span>
        <textarea
          value={form.descricao}
          onChange={(e) => campo("descricao")(e.target.value)}
          rows={4}
          maxLength={LIMITES.descricao}
          placeholder="Quanto mais detalhe, mais chance de o técnico já chegar com a peça certa"
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900"
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Urgência
          </span>

          <div className="mt-1 flex flex-wrap gap-2">
            {URGENCIAS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => campo("urgencia")(u)}
                className={`rounded-md border px-3 py-2 text-sm font-medium transition ${
                  form.urgencia === u
                    ? "border-teal-600 bg-teal-600 text-white"
                    : "border-slate-300 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Tipo</span>
          <div className="mt-1 flex flex-wrap gap-2">
            {TIPOS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => campo("tipo")(t)}
                className={`rounded-md border px-3 py-2 text-sm font-medium transition ${
                  form.tipo === t
                    ? "border-teal-600 bg-teal-600 text-white"
                    : "border-slate-300 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:text-slate-300"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {emailAtivo && (
        <label className="block">
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            Seu e-mail <span className="font-normal text-slate-400">(opcional)</span>
          </span>
          <input
            type="email"
            value={form.solicitanteEmail}
            onChange={(e) => campo("solicitanteEmail")(e.target.value)}
            maxLength={LIMITES.email}
            placeholder="para ser avisado quando o serviço for concluído"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-900"
          />
        </label>
      )}

      <label className="block">
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
          Fotos do problema <span className="font-normal text-slate-400">(opcional, até 3)</span>
        </span>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          onChange={(e) => {
            const novas = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith("image/"));
            setFotos((atuais) => [...atuais, ...novas].slice(0, 3));
            e.target.value = "";
          }}
          className="mt-1 block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-700 dark:text-slate-300 dark:file:bg-slate-800 dark:file:text-slate-200"
        />
        {fotos.length > 0 && (
          <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {fotos.map((f, k) => (
              <span key={`${f.name}-${k}`} className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
                {f.name.length > 24 ? `${f.name.slice(0, 22)}…` : f.name}
                <button type="button" onClick={() => setFotos((l) => l.filter((_, j) => j !== k))} className="ml-1 text-slate-400 hover:text-rose-600" aria-label="Tirar esta foto">
                  ×
                </button>
              </span>
            ))}
          </span>
        )}
      </label>

      {erro && (
        <p className="rounded-md bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-300">
          {erro}
        </p>
      )}

      {!erro && comecou && problemas.length > 0 && (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Falta: {problemas.join(" ")}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="w-full rounded-md bg-teal-600 px-6 py-3 text-base font-semibold text-white transition hover:bg-teal-700 disabled:opacity-40 sm:w-auto"
      >
        {enviando ? "Enviando…" : "Abrir chamado"}
      </button>
    </form>
  );
}
