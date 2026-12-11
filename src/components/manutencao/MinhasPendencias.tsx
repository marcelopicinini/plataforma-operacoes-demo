"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EH_ADMIN_GESTOR_OU_MANUTENCAO } from "@/lib/perfil/usePapel";
import { useAcessoDaTela } from "@/lib/perfil/useAcessoDaTela";
import { useSessao } from "@/lib/perfil/useSessao";
import { useChamadosVivos } from "@/lib/manutencao/useChamadosVivos";
import { useTecnicos } from "@/lib/manutencao/useTecnicos";
import { mudancaAoAssumir, ROTULO_ESTADO, type ChamadoVivo } from "@/lib/manutencao/chamadoVivo";
import { rankUrgencia, tecnicoDoUsuario } from "@/lib/manutencao/minhasDemandas";
import { montarPendencias, resumoDasPendencias, type ItemPendente } from "@/lib/manutencao/pendencias";
import { Aviso, Carregando, Chip, SemAcesso, Secao, Vazio, botao } from "@/components/ui/base";
import ChamadoNaJanela from "./ChamadoNaJanela";
import { MiniaturasDoChamado, useFotosDosChamados } from "./FotosDoChamado";
import MinhasSolicitacoes from "./MinhasSolicitacoes";

function tomDaUrgencia(urgencia: string): "ruim" | "espera" | null {
  const r = rankUrgencia(urgencia);
  if (r >= 3) return "ruim";
  if (r === 2) return "espera";
  return null;
}

function tomDoEstado(c: ChamadoVivo): "trabalho" | "espera" | "fila" {
  if (c.estado === "em_andamento") return "trabalho";
  if (c.estado === "aguardando_peca" || c.estado === "aguardando_fornecedor") return "espera";
  return "fila";
}

const hoje = () => new Date();

const TOQUE = "inline-flex min-h-10 items-center justify-center";

export default function MinhasPendencias() {
  const acessoTecnico = useAcessoDaTela("manutencao.tecnico", EH_ADMIN_GESTOR_OU_MANUTENCAO);
  const acessoSolicitacoes = useAcessoDaTela("manutencao.solicitacoes", EH_ADMIN_GESTOR_OU_MANUTENCAO);
  const { sessao, carregado: sessaoCarregada } = useSessao();
  const { tecnicos, carregado: tecnicosCarregados } = useTecnicos();
  const { chamados, carregado, erro, gravar, recarregar } = useChamadosVivos();
  const [naJanela, setNaJanela] = useState<{ id: string; comGaveta: boolean } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const fotos = useFotosDosChamados();

  const tecnico = useMemo(() => tecnicoDoUsuario(tecnicos, sessao?.usuarioId), [tecnicos, sessao?.usuarioId]);

  const p = montarPendencias(chamados, tecnico, hoje());

  if (!acessoTecnico.carregado || !acessoSolicitacoes.carregado || !sessaoCarregada || !tecnicosCarregados) {
    return <Carregando />;
  }
  if (!acessoTecnico.podeVer && !acessoSolicitacoes.podeVer) return <SemAcesso deQuem="da manutenção" />;

  if (!tecnico || !acessoTecnico.podeVer) {
    return (
      <div className="space-y-4">
        <Aviso
          tom="atencao"
          texto="Esta conta não está ligada a um técnico da equipe, então aqui aparecem os chamados que você abriu. A ligação é feita em Manutenção, Cadastros, Técnicos."
        />
        <MinhasSolicitacoes />
      </div>
    );
  }

  if (!carregado) return <Carregando oQue="as suas pendências" />;
  if (erro) return <Aviso tom="ruim" texto={erro} />;

  async function assumir(c: ChamadoVivo) {
    if (!tecnico) return;
    setSalvando(true);
    setAviso(await gravar(c.id, mudancaAoAssumir(c, tecnico, new Date())));
    setSalvando(false);
  }

  function cartao(i: ItemPendente) {
    const c = i.chamado;
    const urg = tomDaUrgencia(c.urgencia);
    const dono = (c.tecnico ?? "").trim();
    return (
      <li key={c.id} className="space-y-2 py-3 first:pt-1 last:pb-0">
        <div className="flex flex-wrap items-center gap-1.5">
          {urg && <Chip rotulo={c.urgencia} tom={urg} />}
          {i.atrasada && <Chip rotulo="atrasada" tom="ruim" />}
          <Chip rotulo={ROTULO_ESTADO[c.estado]} tom={tomDoEstado(c)} />
          {i.papel === "apoio" && <Chip rotulo={dono ? `ajudando ${dono}` : "ajudando"} tom="neutro" />}
        </div>
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">{c.local.trim() || "sem local"}</p>
          {c.descricao && <p className="line-clamp-3 whitespace-pre-line text-sm text-slate-600 dark:text-slate-400">{c.descricao}</p>}
          <MiniaturasDoChamado fotos={fotos.porChamado.get(c.id)} />
          <p className="mt-0.5 text-xs text-slate-400">
            {i.prazo ? i.prazo.motivo : "sem data de abertura"}
            {!i.preventiva && c.urgencia && !urg && ` · urgência ${c.urgencia.toLowerCase()}`}
            {c.aguardandoOQue && (c.estado === "aguardando_peca" || c.estado === "aguardando_fornecedor") && ` · esperando ${c.aguardandoOQue}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">

          {i.papel === "dono" && c.estado !== "em_andamento" && (
            <button type="button" disabled={salvando} onClick={() => assumir(c)} className={`${TOQUE} ${botao("firme")}`}>
              Começar
            </button>
          )}
          <button type="button" onClick={() => setNaJanela({ id: c.id, comGaveta: true })} className={`${TOQUE} ${botao("calmo")}`}>
            Concluir ou travar
          </button>
          <button type="button" onClick={() => setNaJanela({ id: c.id, comGaveta: false })} className={`${TOQUE} ${botao("calmo")}`}>
            Detalhes
          </button>
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">{resumoDasPendencias(p)}</p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {tecnico}: o que é seu ou em que você ajuda, do mais urgente para o menos.
        </p>
      </div>

      <Aviso tom="ruim" texto={aviso} />

      {p.total === 0 ? (
        <Vazio
          titulo="Nada com você agora."
          comoResolver={
            <Link href="/manutencao/tecnico" className="text-teal-700 underline-offset-2 hover:underline dark:text-teal-400">
              Ver a fila da equipe
            </Link>
          }
        />
      ) : (
        <>
          {p.corretivas.length > 0 && (
            <Secao titulo={`Chamados · ${p.corretivas.length}`} explica="Máquina parada primeiro, depois alta, média e baixa; dentro da mesma urgência, o atrasado sobe.">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">{p.corretivas.map(cartao)}</ul>
            </Secao>
          )}
          {p.preventivas.length > 0 && (
            <Secao titulo={`Preventivas · ${p.preventivas.length}`} explica="As do mês e as que ficaram para trás, atrasadas primeiro. A preventiva fecha dentro do mês em que entrou.">
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">{p.preventivas.map(cartao)}</ul>
            </Secao>
          )}
        </>
      )}

      {p.semNinguem > 0 && (
        <Link href="/manutencao/tecnico" className={`${TOQUE} w-full ${botao("calmo")}`}>
          {p.semNinguem} chamado{p.semNinguem === 1 ? "" : "s"} sem ninguém na fila
        </Link>
      )}

      {naJanela && (
        <ChamadoNaJanela
          id={naJanela.id}
          comGaveta={naJanela.comGaveta}
          aoFechar={() => setNaJanela(null)}

          aoMudar={() => void recarregar()}
        />
      )}
    </div>
  );
}
