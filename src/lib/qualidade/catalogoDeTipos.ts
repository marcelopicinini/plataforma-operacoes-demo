import { normalizarNomeTeste } from "./graficos";
import type { EscalaEnsaio, SentidoMelhor, TipoMedida } from "./escala";
import type { GrupoTipo, TipoTeste } from "./useTiposTeste";

export const COLUNAS_DO_CATALOGO =
  "id, nome, sub_medidas, especificacao_padrao, grupo, ativo, tipo_medida, unidade, sentido_melhor, escala_valores, rotulo_ok, rotulo_falha, mede_direcoes, mede_posicoes, posicoes_valores";

export function tipoDaLinhaDoCatalogo(r: Record<string, unknown>): TipoTeste {
  return {
    id: r.id as string,
    nome: r.nome as string,
    subMedidas: (r.sub_medidas as string[]) ?? [],
    especificacaoPadrao: (r.especificacao_padrao as string | null) ?? "",
    grupo: ((r.grupo as string) === "envelhecimento" ? "envelhecimento" : "inicial") as GrupoTipo,
    ativo: (r.ativo as boolean | null) ?? true,
    tipoMedida: (r.tipo_medida as TipoMedida | null) ?? null,
    unidade: (r.unidade as string | null) ?? "",
    sentidoMelhor: (r.sentido_melhor as SentidoMelhor | null) ?? null,
    escalaValores: (r.escala_valores as string[] | null) ?? [],
    rotuloOk: (r.rotulo_ok as string | null) ?? "",
    rotuloFalha: (r.rotulo_falha as string | null) ?? "",
    medeDirecoes: (r.mede_direcoes as boolean | null) ?? false,
    medePosicoes: (r.mede_posicoes as boolean | null) ?? false,
    posicoesValores: (r.posicoes_valores as string[] | null) ?? [],
    medeCiclos: (r.mede_ciclos as boolean | null) ?? false,
  };
}

export function escalaDosTipos(tipos: readonly TipoTeste[]): (nomeTeste: string) => EscalaEnsaio | null {
  const porNome = new Map<string, TipoTeste>();
  for (const t of tipos) {
    const chave = normalizarNomeTeste(t.nome);
    if (!porNome.has(chave)) porNome.set(chave, t);
  }
  return (nomeTeste: string) => {
    const t = porNome.get(normalizarNomeTeste(nomeTeste));
    if (!t) return null;
    return {
      tipoMedida: t.tipoMedida,
      unidade: t.unidade,
      sentidoMelhor: t.sentidoMelhor,
      escalaValores: t.escalaValores,
      rotuloOk: t.rotuloOk,
      rotuloFalha: t.rotuloFalha,
      medeDirecoes: t.medeDirecoes,
      medePosicoes: t.medePosicoes,
      posicoesValores: t.posicoesValores,
      medeCiclos: t.medeCiclos,
    };
  };
}
