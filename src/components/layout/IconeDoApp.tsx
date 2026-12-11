import type { IconeDoApp as Nome } from "@/lib/app/navegacaoDoApp";

const CAMINHOS: Record<Nome, string> = {
  inicio: "M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5",
  semana: "M4 6h16M4 12h16M4 18h10",
  busca: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.8-4.8",
  grafico: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  lista: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01",
  calendario: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  caixa: "M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9ZM3 7.5 12 12l9-4.5M12 12v9",
  alerta: "M12 3 2 20h20L12 3ZM12 10v4M12 17h.01",
  menu: "M4 6h16M4 12h16M4 18h16",
  modulo: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
};

export default function IconeDoApp({ nome, className = "h-5 w-5" }: { nome: Nome; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={CAMINHOS[nome]} />
    </svg>
  );
}
