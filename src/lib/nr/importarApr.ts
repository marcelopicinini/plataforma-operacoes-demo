import { classeDoHrn } from "./regua";
import { VERSAO_DO_ROTEIRO } from "./roteiroDaApr";
import type { BaseNr, ClasseRisco } from "./tipos";

export interface CenarioLido {
  codigo: string;
  cenario: string | null;
  titulo: string;
  descricaoRisco: string | null;
  acaoProposta: string | null;
  normas: string[];
  hrn: number | null;

  classeRisco: ClasseRisco | null;
  fonte: string;

  jaExiste: boolean;
}

export interface DocumentoLido {
  codigo: string;
  titulo: string;
  norma: string | null;
  fonte: string;
  jaExiste: boolean;
}

export interface MaquinaLida {
  nome: string;
  patrimonio: string | null;
  setor: string | null;
  local: string | null;
  aprEmitidaEm: string | null;
  responsavelTecnico: string | null;
  categoriaSeguranca: string | null;
  performanceLevel: string | null;
  normaCategoria: string | null;
  secoesNr12NaoAtende: string[];
  secoesNr12Parciais: number | null;

  equipamentoId: string | null;
}

export interface LeituraDaApr {
  maquina: MaquinaLida;
  cenarios: CenarioLido[];
  documentos: DocumentoLido[];

  erros: string[];

  avisos: string[];

  resumo: { novos: number; atualizados: number; cenarios: number; documentos: number };
}

const texto = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  const t = String(v).trim();
  return t === "" ? null : t;
};
const lista = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => texto(x)).filter((x): x is string => !!x) : [];
const numero = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

export function dataDaApr(v: unknown): { data: string | null; corrigida: boolean } {
  const t = texto(v);
  if (!t) return { data: null, corrigida: false };
  const seis = /^(\d{2})(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (seis) return { data: `${seis[2]}-${seis[3]}-${seis[4]}`, corrigida: true };
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? { data: t, corrigida: false } : { data: null, corrigida: false };
};

const PROIBIDOS_NO_CENARIO = ["classe_risco", "classe", "status", "responsavel", "prazo", "valor", "valor_estimado", "criticidade", "proxima_etapa"] as const;

export const chaveDoNome = (s: string): string =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase().replace(/\s+/g, " ");

export function lerEntregaDaIa(bruto: string, base: BaseNr): LeituraDaApr {
  const vazia = (erro: string): LeituraDaApr => ({
    maquina: {
      nome: "", patrimonio: null, setor: null, local: null, aprEmitidaEm: null, responsavelTecnico: null,
      categoriaSeguranca: null, performanceLevel: null, normaCategoria: null, secoesNr12NaoAtende: [],
      secoesNr12Parciais: null, equipamentoId: null,
    },
    cenarios: [], documentos: [], erros: [erro], avisos: [],
    resumo: { novos: 0, atualizados: 0, cenarios: 0, documentos: 0 },
  });

  const limpo = bruto.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  if (!limpo) return vazia("Cole a resposta da IA aqui.");
  let cru: Record<string, unknown>;
  try {
    cru = JSON.parse(limpo) as Record<string, unknown>;
  } catch (e) {
    return vazia(`O texto colado não é um JSON válido (${(e as Error).message}). Peça à IA para responder SÓ o JSON, sem texto em volta.`);
  }

  const erros: string[] = [];
  const avisos: string[] = [];
  const versao = numero(cru.versao);
  if (versao !== null && versao !== VERSAO_DO_ROTEIRO) {
    avisos.push(`A entrega diz versão ${versao} e o roteiro desta tela é a ${VERSAO_DO_ROTEIRO}. Confira se copiou o roteiro daqui.`);
  }

  const m = (cru.maquina ?? {}) as Record<string, unknown>;
  const nome = texto(m.nome);
  if (!nome) erros.push("A entrega não diz o NOME da máquina (`maquina.nome`), e sem ele não dá para saber de que equipamento a APR fala.");
  const apr = dataDaApr(m.apr_emitida_em);
  if (apr.corrigida) avisos.push("A data da APR veio com ano de seis dígitos e foi corrigida (o mesmo defeito do pacote de 16/09).");
  if (!apr.data) avisos.push("A entrega não traz a data de emissão da APR: sem ela a plataforma não sabe dizer quando o laudo vence.");

  const equipamento = nome ? base.equipamentos.find((e) => chaveDoNome(e.nome) === chaveDoNome(nome)) ?? null : null;
  if (equipamento) avisos.push(`A máquina "${nome}" já está cadastrada: os dados dela vão ser ATUALIZADOS, não duplicados.`);

  const maquina: MaquinaLida = {
    nome: nome ?? "",
    patrimonio: texto(m.patrimonio),
    setor: texto(m.setor),
    local: texto(m.local),
    aprEmitidaEm: apr.data,
    responsavelTecnico: texto(m.responsavel_tecnico),
    categoriaSeguranca: texto(m.categoria_seguranca),
    performanceLevel: texto(m.performance_level),
    normaCategoria: texto(m.norma_categoria),
    secoesNr12NaoAtende: lista(m.secoes_nr12_nao_atende),
    secoesNr12Parciais: numero(m.secoes_nr12_parciais),
    equipamentoId: equipamento?.id ?? null,
  };

  const codigosExistentes = new Map(base.pendencias.map((p) => [p.codigo.trim().toUpperCase(), p]));
  const vistos = new Set<string>();
  const proibidosVistos = new Set<string>();

  const cenariosCrus = Array.isArray(cru.cenarios) ? (cru.cenarios as Record<string, unknown>[]) : [];
  const documentosCrus = Array.isArray(cru.documentos) ? (cru.documentos as Record<string, unknown>[]) : [];
  if (!cenariosCrus.length && !documentosCrus.length) {
    erros.push("A entrega não tem nenhum cenário nem documento. Se a APR não trouxer riscos com HRN, ela ao menos lista documentos: peça à IA para preencher as duas listas.");
  }

  const cenarios: CenarioLido[] = [];
  for (const [i, c] of cenariosCrus.entries()) {
    for (const campo of PROIBIDOS_NO_CENARIO) if (c[campo] !== undefined) proibidosVistos.add(campo);
    const codigo = texto(c.codigo);
    const titulo = texto(c.titulo);
    const fonte = texto(c.fonte);
    if (!codigo) {
      erros.push(`Cenário ${i + 1}: sem código. Cada cenário precisa de um código único (ex.: R-LC3-${i + 1}).`);
      continue;
    }
    const chave = codigo.trim().toUpperCase();
    if (vistos.has(chave)) {
      erros.push(`O código ${codigo} aparece duas vezes na entrega. Códigos repetidos gravariam um por cima do outro.`);
      continue;
    }
    vistos.add(chave);
    if (!titulo) erros.push(`Cenário ${codigo}: sem título, e é o que aparece na lista de pendências.`);
    if (!fonte) avisos.push(`Cenário ${codigo}: sem a fonte (página/item do laudo). Sem ela, conferir depois exige reabrir o PDF inteiro.`);
    const hrn = numero(c.hrn);
    if (hrn === null) avisos.push(`Cenário ${codigo}: sem HRN. Ele entra sem classe de risco e não aparece no topo dos maiores riscos.`);
    else if (hrn <= 0 || hrn > 10000) erros.push(`Cenário ${codigo}: HRN ${hrn} está fora de qualquer faixa plausível (a maior do parque hoje é 256). Confira o laudo.`);
    const existente = codigosExistentes.get(chave);
    if (existente && existente.equipamentoId && maquina.equipamentoId && existente.equipamentoId !== maquina.equipamentoId) {
      erros.push(`O código ${codigo} já existe e é de OUTRA máquina. Peça à IA um prefixo ligado a esta máquina.`);
      continue;
    }
    cenarios.push({
      codigo: codigo.trim(),
      cenario: texto(c.cenario),
      titulo: titulo ?? "",
      descricaoRisco: texto(c.descricao_risco),
      acaoProposta: texto(c.acao_proposta),
      normas: lista(c.normas).length ? lista(c.normas) : ["NR-12"],
      hrn,
      classeRisco: classeDoHrn(hrn),
      fonte: fonte ?? `APR ${maquina.nome}${apr.data ? ` ${apr.data}` : ""}`,
      jaExiste: !!existente,
    });
  }

  const documentos: DocumentoLido[] = [];
  for (const [i, d] of documentosCrus.entries()) {
    const codigo = texto(d.codigo);
    const titulo = texto(d.titulo);
    if (!codigo) {
      erros.push(`Documento ${i + 1}: sem código.`);
      continue;
    }
    const chave = codigo.trim().toUpperCase();
    if (vistos.has(chave)) {
      erros.push(`O código ${codigo} aparece duas vezes na entrega.`);
      continue;
    }
    vistos.add(chave);
    if (!titulo) erros.push(`Documento ${codigo}: sem título.`);
    documentos.push({
      codigo: codigo.trim(),
      titulo: titulo ?? "",
      norma: texto(d.norma),
      fonte: texto(d.fonte) ?? `APR ${maquina.nome}${apr.data ? ` ${apr.data}` : ""}`,
      jaExiste: codigosExistentes.has(chave),
    });
  }

  if (proibidosVistos.size) {
    avisos.push(
      `A IA mandou ${[...proibidosVistos].join(", ")} nos cenários, e a plataforma IGNOROU. ` +
        `Classe de risco sai do HRN pela régua da casa; status, responsável, prazo e valor são de quem trabalha na tela, não do laudo.`
    );
  }

  const todos = [...cenarios, ...documentos];
  const atualizados = todos.filter((x) => x.jaExiste).length;
  return {
    maquina,
    cenarios,
    documentos,
    erros,
    avisos,
    resumo: {
      novos: todos.length - atualizados,
      atualizados,
      cenarios: cenarios.length,
      documentos: documentos.length,
    },
  };
}
