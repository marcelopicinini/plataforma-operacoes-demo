import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Operações Industriais · Demo",
    short_name: "Operações Industriais",
    description: "Demonstração: manutenção industrial e conformidade NR-12, com dados fictícios.",

    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0e1014",
    theme_color: "#0e1014",
    lang: "pt-BR",
    categories: ["business", "productivity"],
    icons: [{ src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
    shortcuts: [
      { name: "Manutenção", short_name: "Manutenção", url: "/manutencao", icons: [{ src: "/icone.svg", sizes: "any" }] },
      { name: "Abrir chamado de manutenção", short_name: "Abrir chamado", url: "/abrir", icons: [{ src: "/icone.svg", sizes: "any" }] },
    ],
  };
}
