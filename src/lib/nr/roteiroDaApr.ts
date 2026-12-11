export const VERSAO_DO_ROTEIRO = 1;

export const ROTEIRO_DA_APR = `Você vai ler uma APR (Análise Preliminar de Risco) de uma máquina industrial e
devolver os dados dela em JSON, para alimentar a plataforma de operações
da fábrica.

REGRAS, nesta ordem de importância:

1. NÃO INVENTE NADA. Se o laudo não diz, use null. Nunca preencha por dedução,
   por semelhança com outra máquina ou por "costuma ser assim".
2. Responda SÓ o JSON, sem texto antes nem depois, sem blocos de markdown.
3. Não classifique risco. Traga o HRN como número, exatamente como está no
   laudo; quem decide se é alto, significativo ou de atenção é a plataforma.
4. Não invente status, responsável, prazo, nem valor por cenário. Esses campos
   são de quem trabalha com a plataforma, não do laudo.
5. Um cenário por linha do laudo. Se a mesma máquina tem 23 cenários, devolva 23
   objetos, sem agrupar nem resumir.
6. Em "fonte", diga onde no documento está cada cenário (página, item, tabela).
   É o que permite conferir depois sem reabrir o PDF inteiro.

FORMATO (os campos com * são obrigatórios; os outros aceitam null):

{
  "versao": 1,
  "maquina": {
    "nome": "*como o laudo chama a máquina (ex.: Prensa 02)",
    "patrimonio": "número de patrimônio, se o laudo trouxer",
    "setor": "setor ou linha onde ela está",
    "local": "pavilhão/área, se o laudo disser",
    "apr_emitida_em": "*AAAA-MM-DD da emissão do laudo",
    "responsavel_tecnico": "quem assina, com CREA se houver",
    "categoria_seguranca": "categoria de segurança apontada (ex.: 4)",
    "performance_level": "nível de desempenho requerido (ex.: PLr-e)",
    "norma_categoria": "a norma da categoria (ex.: ABNT NBR 14153:2013)",
    "secoes_nr12_nao_atende": ["as seções da NR-12 que o laudo diz NÃO atendidas"],
    "secoes_nr12_parciais": "quantas seções parcialmente atendidas (número)"
  },
  "cenarios": [
    {
      "codigo": "*um código curto e único do cenário (ex.: R-LC3-1)",
      "cenario": "o número/identificador do cenário no laudo",
      "titulo": "*uma frase dizendo o que é o risco",
      "descricao_risco": "o texto do laudo sobre o risco",
      "acao_proposta": "a medida que o laudo propõe",
      "normas": ["as normas citadas, ex.: NR-12"],
      "hrn": 128,
      "fonte": "*onde está no documento (ex.: p. 7, cenário 12)"
    }
  ],
  "documentos": [
    {
      "codigo": "*código curto e único (ex.: D-LC3-1)",
      "titulo": "*o documento que o laudo diz faltar (ex.: manual de instruções NR-12)",
      "norma": "a norma que o exige",
      "fonte": "*onde está no documento"
    }
  ]
}

OBSERVAÇÕES:

- "cenarios" são os riscos com HRN. "documentos" são as pendências documentais
  (manual, diagrama, certificado, treinamento). Se o laudo não tiver uma das
  duas listas, devolva a lista vazia.
- Os códigos precisam ser únicos DENTRO desta entrega. Use um prefixo ligado à
  máquina (R-LC3-1, R-LC3-2, D-LC3-1...). Se um código já existir na
  plataforma, ela vai tratar como atualização daquele cenário — então não
  reaproveite código de outra máquina.
- HRN é número (pode ter decimal). Se o laudo traz as parcelas (LO, FE, DPH,
  NP) mas não o produto, multiplique e traga o resultado; se não traz nada,
  use null.
- Datas sempre AAAA-MM-DD.`;

export const EXEMPLO_DE_ENTREGA = `{
  "versao": 1,
  "maquina": {
    "nome": "Prensa 02",
    "patrimonio": "1042",
    "setor": "Prensa 02",
    "local": null,
    "apr_emitida_em": "2026-09-10",
    "responsavel_tecnico": "Eng. Fulano · CREA 12345",
    "categoria_seguranca": "4",
    "performance_level": "PLr-e",
    "norma_categoria": "ABNT NBR 14153:2013",
    "secoes_nr12_nao_atende": ["12.5", "12.6"],
    "secoes_nr12_parciais": 6
  },
  "cenarios": [
    {
      "codigo": "R-LC3-1",
      "cenario": "1",
      "titulo": "Acesso ao acumulador sem proteção",
      "descricao_risco": "Operador alcança a zona de tração com a máquina em movimento.",
      "acao_proposta": "Proteção fixa com intertravamento por chave de segurança.",
      "normas": ["NR-12"],
      "hrn": 128,
      "fonte": "p. 7, cenário 1"
    }
  ],
  "documentos": [
    {
      "codigo": "D-LC3-1",
      "titulo": "Manual de instruções conforme NR-12",
      "norma": "NR-12 item 12.125",
      "fonte": "p. 3, quadro de documentos"
    }
  ]
}`;
