export const PROJECT_COLOR_PALETTE: { hex: string; name: string }[] = [
  { hex: "#2563EB", name: "Blue" },
  { hex: "#059669", name: "Emerald" },
  { hex: "#7C3AED", name: "Violet" },
  { hex: "#D97706", name: "Amber" },
  { hex: "#DC2626", name: "Crimson" },
  { hex: "#0891B2", name: "Cyan" },
  { hex: "#DB2777", name: "Rose" },
  { hex: "#4F46E5", name: "Indigo" },
  { hex: "#65A30D", name: "Lime" },
  { hex: "#EA580C", name: "Orange" },
  { hex: "#0D9488", name: "Teal" },
  { hex: "#9333EA", name: "Purple" },
];

export function pickNextUnusedColor(usedColors: string[]): string {
  const normalized = new Set(usedColors.map((c) => c.toUpperCase()));
  const available = PROJECT_COLOR_PALETTE.find(
    (c) => !normalized.has(c.hex.toUpperCase())
  );
  if (available) return available.hex;
  // Fallback deterministic unique hex if >12 projects exist
  const randomHue = (usedColors.length * 47) % 360;
  return `hsl(${randomHue}, 65%, 45%)`;
}
