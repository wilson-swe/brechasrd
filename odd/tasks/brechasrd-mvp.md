# BrechasRD.com — Fase 1: MVP
Local implementation only. Repository starts without incident records.

## Specs
- S1: «Quiero que BrechasRD.com siga fielmente la estructura visual y distribución de brechas.es, adaptada a nuestra identidad dominicana.» «Dark mode por defecto.» «Sidebar vertical fija a la izquierda con navegación agrupada por categorías.» «Logo de huella dominicana centrado encima del título principal.» «Título brechasrd.com grande, centrado y con tipografía serif editorial.» «Descripción centrada debajo del título.» «Sección horizontal de las brechas más graves de los últimos 30 días.» «Pestañas de Brechas, Empresas e Instituciones.» «Buscador y filtros encima de la tabla.» «Tabla con fecha, organización, datos afectados y nivel de riesgo.» «Separadores sutiles y excelente jerarquía visual.» «Animación inicial de la huella y efecto de censura en los titulares.» «Identidad dominicana mediante nuestro logo y colores corporativos.» «No inventes incidentes reales para rellenar el diseño.» «Utiliza Playwright para inspeccionar visualmente brechas.es antes de generar una nueva propuesta.» «Genera una nueva propuesta en Gentle Design y espera mi aprobación antes de implementarla.»
- S2: «Vectorízala en SVG conservando su diseño original.» «Respeta `prefers-reduced-motion`.» «Genera el favicon utilizando la misma huella.»
- S3: «No inventes incidentes, estadísticas ni organizaciones afectadas. Si todavía no existen registros verificados, presenta un estado vacío profesional.»
- S4: «Buscador funcional.» «Filtros por fecha, sector, tipo de incidente y estado de verificación.» «Página individual para cada incidente.»
- S5: «Alertas — phishing, estafas y amenazas digitales en RD.» «Estadísticas — información derivada de registros reales.» «Reportar — mecanismo para comunicar posibles incidentes.» «Metodología — criterios de verificación y publicación.» «GitHub — enlace al repositorio cuando esté disponible.»
- S6: «Astro.» «TypeScript en modo estricto.» «Tailwind CSS.» «Astro Content Collections o JSON validado mediante esquemas.» «Cloudflare Pages.» «GitHub Actions para CI.» «Licencia MIT para el código.»
- S7: «Mobile-first y completamente responsive.» «Dark mode y light mode.» «Accesibilidad WCAG 2.2 AA.» «SEO técnico.» «Open Graph.» «Sitemap y robots.txt.» «No publicar datos personales filtrados ni enlaces de descarga a bases de datos comprometidas.»
- S8: «El código y los registros públicos deben estar claramente diferenciados en cuanto a sus condiciones de reutilización.»
- S9: «Utiliza Playwright para verificar visualmente el resultado en escritorio y móvil. Ejecuta las pruebas, el análisis de seguridad y el build de producción.» «No publiques ni despliegues el proyecto sin mi autorización.»

## Tasks
- T1 — S1–S2 — Single reference-led Gentle Design proposal — approved and implemented
- T2 — S3–S4, S6 — validated data and registry — implemented and functionally verified
- T3 — S5, S7–S8 — navigation, metadata and community — implemented and functionally verified
- T4 — S9 — functional verification passed; independent and native review pending

## Log
- L1: # BrechasRD.com — Fase 1: MVP
- L2: The source image is `images/logo huella.png`. The reference uses editorial type, prominent search and animated redaction. Adopt those principles; use a split masthead and Dominican palette.

- L3: `design/registro/` contains Mesa editorial (chosen), Índice público and Archivo documental.
- L4: «Rechazo las tres propuestas visuales actuales. Se alejan demasiado de la referencia solicitada.» «No quiero un diseño genérico, una landing page ni una reinterpretación minimalista de la referencia.» The earlier handoff is superseded; do not integrate any layout without explicit approval of the new proposal.
- L5: Legal checkpoint completed in `docs/legal-research.md`. User authorized continuation under its safeguards; new visual proposal remains subject to the existing approval gate.
- L6: `design/registro-nocturno/01-registro-nocturno.html` is the sole revised direction.

- L7: User selected «Aprobar e implementar» for Registro nocturno; canvas comment 5zdlujlg requires transparent mark.
- L8: Repeated artboard handoff confirmed the existing Astro implementation and local preview at `http://127.0.0.1:46183/`; no source rewrite or commit.
- L9: Rechecked the updated Registro nocturno artboard against Astro. The application already renders the transparent fingerprint with Dominican colors and reduced-motion support; Playwright confirmed this at 1512px and 390px. No source changes or commit needed.
