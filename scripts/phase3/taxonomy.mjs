const TYPE_RULES = [
  ["Ransomware", /\bransomware\b|secuestro de datos/],
  ["Phishing", /\bphishing\b|suplantacion de identidad|correo fraudulento/],
  ["Acceso no autorizado", /acceso no autorizado|intrusion/],
  ["Fuga de datos", /fuga de datos|filtracion de datos|brecha de datos/],
  ["Estafa", /\bestafa\b|\bfraude\b/],
  ["Malware", /\bmalware\b|virus informatico/],
];

const SECTOR_RULES = [
  ["Salud", /\bsalud\b|hospital|clinica/],
  ["Educación", /educacion|escuela|universidad|colegio/],
  ["Gobierno", /gobierno|ministerio|municipalidad|institucion publica/],
  ["Finanzas", /banco|financ|cooperativa/],
  ["Comercio", /comercio|tienda|minorista/],
  ["Tecnología", /tecnolog|software|\bnube\b|proveedor de internet/],
];

export function normalizeText(value) {
  return String(value)
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function matchRule(rules, text) {
  for (const [label, pattern] of rules) {
    if (pattern.test(text)) return label;
  }
  return "desconocido";
}

export function classifyMetadata(title, summary) {
  const text = normalizeText(`${title}\n${summary}`);
  const type = matchRule(TYPE_RULES, text);
  const sector = matchRule(SECTOR_RULES, text);
  return {
    detected: type !== "desconocido",
    type,
    sector,
  };
}

export function normalizeTitle(value) {
  return normalizeText(value);
}
