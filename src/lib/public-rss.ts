import { STATUS_LABELS, isValidIsoDate, isValidPublicAlertId, type Incident } from "./incidents.ts";

export const PUBLIC_SITE_ORIGIN = "https://brechasrd.com";
export const PUBLIC_RSS_CONTENT_TYPE = "application/rss+xml; charset=utf-8";

const CHANNEL_TITLE = "BrechasRD";
const CHANNEL_LINK = `${PUBLIC_SITE_ORIGIN}/`;
const REGISTRY_LINK = `${CHANNEL_LINK}#registro`;
const CHANNEL_DESCRIPTION =
  "Registro público de brechas de datos e incidentes de ciberseguridad en República Dominicana.";
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

function isValidXmlCodePoint(codePoint: number): boolean {
  return (
    codePoint === 0x9 ||
    codePoint === 0xa ||
    codePoint === 0xd ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

export function escapeXml(value: string): string {
  let escaped = "";
  for (const character of value) {
    const codePoint = character.codePointAt(0);
    if (codePoint === undefined || !isValidXmlCodePoint(codePoint)) continue;
    escaped += XML_ESCAPES[character] ?? character;
  }
  return escaped;
}

function canonicalIncidentUrl(slug: string): string {
  return `${PUBLIC_SITE_ORIGIN}/brechas/${slug}/`;
}

function rssPublicationDate(value: unknown): string | undefined {
  if (!isValidIsoDate(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toUTCString();
}

export function buildPublicRss(items: readonly Incident[]): string {
  const entries = items.flatMap((incident) => {
    const { status, title } = incident;
    if (!Object.hasOwn(STATUS_LABELS, status) || typeof title !== "string" || !title.trim()) {
      return [];
    }
    const escapedTitle = escapeXml(title);
    const lines = [
      "    <item>",
      `      <title>[${STATUS_LABELS[status]}] ${escapedTitle}</title>`,
    ];
    if (status === "verificado") {
      if (typeof incident.slug !== "string" || !SLUG_PATTERN.test(incident.slug)) return [];
      const url = escapeXml(canonicalIncidentUrl(incident.slug));
      const published = rssPublicationDate(incident.publishedDate);
      lines.push(
        `      <link>${url}</link>`,
        `      <guid isPermaLink="true">${url}</guid>`,
      );
      if (published) lines.push(`      <pubDate>${published}</pubDate>`);
    } else {
      const { publicAlertId } = incident;
      if (!isValidPublicAlertId(publicAlertId)) return [];
      lines.push(
        `      <link>${REGISTRY_LINK}</link>`,
        `      <guid isPermaLink="false">brechasrd:aviso:${publicAlertId}</guid>`,
      );
    }
    lines.push("    </item>");
    return [lines.join("\n")];
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    "  <channel>",
    `    <title>${CHANNEL_TITLE}</title>`,
    `    <link>${CHANNEL_LINK}</link>`,
    `    <description>${CHANNEL_DESCRIPTION}</description>`,
    ...entries,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

export function publicRssResponse(items: readonly Incident[]): Response {
  return new Response(buildPublicRss(items), {
    headers: { "Content-Type": PUBLIC_RSS_CONTENT_TYPE },
  });
}
