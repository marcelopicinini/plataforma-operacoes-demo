export function telaVisivel(): boolean {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}
