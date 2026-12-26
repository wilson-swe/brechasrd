# Entrada animada de la huella
Añadir la entrada de marca acordada sin cambiar el footer seleccionado.

## Specs
- S1: «al cargar la pagina aparezca la huella grande y aparezca una transcion animada rapida en forma de la huella a la pagina web en si sabes? tipo tranciciones de duolingo y twitter al iniciar no se como se llaman»
- S2: «Una vez por sesión»
- S3: «Implementarla» — «Añadir la entrada de la huella una vez por sesión, con movimiento reducido y sin bloquear la página.»

## Tasks
- T1 — S1–S3 — Implement and verify the nonblocking, session-scoped fingerprint reveal — pending native assessment

## Log
- L1: «sabes que mas me gustaria que al cargar la pagina aparezca la huella grande y aparezca una transcion animada rapida en forma de la huella a la pagina web en si sabes? tipo tranciciones de duolingo y twitter al iniciar no se como se llaman»
- L2: «Una vez por sesión»
- L3: «Implementarla»
- L4: Fingerprint reveal implemented: 540 ms, pointer-transparent, session-scoped, no JavaScript fallback, reduced motion and storage error fallbacks. RED observed: 4 missing intro failures, 8 fallback passes; GREEN: 56 unit tests, 48 browser tests passed, 2 mobile tests skipped on desktop, Astro check and build passed. Native assessment unavailable because untracked files require declaration. Footer preserved, no commit or publication.
