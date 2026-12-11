export const ESTILO_TOOLTIP = {
  background: "var(--grafico-tooltip-fundo)",
  border: "1px solid var(--grafico-tooltip-borda)",
  borderRadius: 8,
  color: "var(--grafico-tooltip-texto)",
  fontSize: 12,

  boxShadow: "0 4px 12px rgb(0 0 0 / 0.18)",
} as const;

export const ESTILO_TOOLTIP_ROTULO = {
  color: "var(--grafico-tooltip-rotulo)",
  fontWeight: 600,
  marginBottom: 2,
} as const;

export const ESTILO_TOOLTIP_ITEM = {
  color: "var(--grafico-tooltip-texto)",
} as const;

export const TOOLTIP = {
  contentStyle: ESTILO_TOOLTIP,
  labelStyle: ESTILO_TOOLTIP_ROTULO,
  itemStyle: ESTILO_TOOLTIP_ITEM,
} as const;
