/** Rôle de simulation choisi par ?role=… (gardé dans l'onglet). */
export const demoRole = (): string => {
  const q = new URLSearchParams(location.search).get("role");
  if (q) localStorage.setItem("demo_role", q);
  return localStorage.getItem("demo_role") || "direction";
};
