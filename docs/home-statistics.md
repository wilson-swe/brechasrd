# Estadísticas en la portada

La portada muestra al final un resumen calculado con `summarizeStatistics` sobre
las fichas verificadas del registro:

- Fichas por año (solo años con fichas).
- Por tipo de incidente (una clasificación por ficha verificada).
- Enlace a `/estadisticas/` para la mesa completa y su alcance metodológico.

No se calculan estimaciones nacionales ni se infieren cifras ausentes. Si no
hay fichas verificadas, se muestra el estado vacío correspondiente. El bloque se
renderiza en `src/components/RegistryStatistics.astro` con estilos en
`src/styles/home-stats.css`.
