# Estadísticas en la portada

La portada muestra al final un resumen calculado con `summarizeHomeStatistics`
que distingue con colores y etiquetas las fichas verificadas de las señales en
verificación o no verificadas. El resumen y cada barra muestran la suma de ambos
grupos como total de fichas y señales, no como total verificado. Solo las fichas
verificadas están confirmadas.

- Fichas y señales por año, según la fecha del incidente (solo años con entradas).
- Por tipo de incidente (una clasificación por ficha o señal).
- Enlace a `/estadisticas/`, que solo cuenta fichas verificadas y explica su
  alcance metodológico.

No se calculan estimaciones nacionales ni se infieren cifras ausentes. Si no
hay fichas ni señales publicadas, la portada muestra el estado vacío del bloque.
El bloque se renderiza en `src/components/RegistryStatistics.astro` con estilos
en `src/styles/home-stats.css`.
