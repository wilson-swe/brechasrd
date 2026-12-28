# Verificación de incidentes publicados

**Fecha de comprobación:** 26 de diciembre de 2026. **Alcance:** las 9 fichas verificadas originales de `src/data/incidents.json` y las 22 URLs de fuentes originales, más copias de archivo web para dos comunicados oficiales. **Naturaleza:** evidencia editorial para decisión de publicación; no es certificación legal ni verificación forense.

## Seguimiento editorial del 27 de diciembre de 2026

Se revisaron las 24 señales del catálogo con las fuentes públicas accesibles que
ya estaban enlazadas; el mapa de Ransomware.live se consultó una vez para las
señales que comparten esa fuente. Una lista de presuntas víctimas no confirma por
sí sola un ataque. Se repasó al menos una fuente por cada ficha verificada. No
se consultaron bases de datos filtradas. Las fichas conservan sus estados: la
revisión de una fuente anterior no demuestra que no hayan ocurrido novedades.

- **VIVA:** se añadió [el reporte original de El Testigo](https://eltestigo.com/viva-investiga-posible-exposicion-de-datos-de-sus-clientes),
  al que remite En Evidencia. Según ese reporte, la empresa no había confirmado
  los datos afectados ni precisado el número de clientes. Sigue en verificación.
- **ITLA:** [Listín Diario](https://listindiario.com/la-republica/20261109/itla-informa-ver-identificada-evidencia-exfiltracion-informacion_929409.html)
  atribuye la revisión técnica al ITLA y al CNCS. Su ausencia de evidencia de
  extracción no demuestra por sí sola que la alegación sea falsa.
- **JCE:** sus negativas se mantienen atribuidas a la institución; no se
  reclasificaron como desmentidos independientes. **INTEC:** el plazo citado en
  la fuente ya pasó, pero ese hecho no confirma ni desmiente la reclamación.
- **Limitación:** una fuente secundaria de CONAPE respondió HTTP 403. El buscador
  limitó algunas consultas, por lo que no se presenta esta revisión como una
  búsqueda exhaustiva de novedades. No hubo nuevas fichas añadidas ni retiradas.

## Actualización posterior

El registro incorpora tres fichas verificadas adicionales y veinte señales en verificación o no verificadas, incluidas nuevas reclamaciones públicas de ransomware de 2026 reportadas por Ransomware.live (INTEC, O&M, POLITUR, Central Romana, Plaza Lama, Magna Dominicana, Foodsmart, Martí, AFD y Pollo Cibao) y la presunta filtración de la UCE reportada por VECERT Analyzer. Las tres fichas verificadas se sustentan en comunicados o reportes públicos: Altice Dominicana (exposición parcial de datos, dic. 2026; El Nuevo Diario y La Voz Libre), Bankingly (error de configuración de almacenamiento con ~100,000 clientes dominicanos afectados, 2024; SecurityLab y El Testigo) y MESCYT (correo oficial comprometido, may. 2024; Hoy y De Último Minuto). Las veinte señales restantes se muestran únicamente en la sección separada «En verificación» con su estado, fuentes y, cuando existe, la negativa institucional; no se cuentan como verificadas ni entran en las estadísticas.

### Valoraciones editoriales de mayo de 2024

- **MESCYT — bajo:** se comunicó el compromiso de una cuenta de correo institucional; las fuentes citadas no establecen una exposición amplia de datos. La valoración es provisional y no descarta impactos no documentados.
- **Bankingly — alto:** las fuentes citadas reportan exposición de datos personales y usuarios de aplicaciones financieras a gran escala. La cifra de alrededor de 100.000 clientes dominicanos es una estimación publicada, no un conteo verificado de forma independiente por este proyecto.
- **Altice, Edesur (2025) y MSP:** el riesgo permanece sin evaluar por la incertidumbre sobre el alcance o la atribución. Esto no significa ausencia de riesgo.

## Método y reglas aplicadas

- Se consultaron las URLs públicas directamente por HTTP el 26 de diciembre de 2026 (estado, fecha visible, título y texto), sin autenticación, sin acceder a sitios de filtraciones ni a volcados, y sin reproducir datos personales. Dos fuentes secundarias enlazadas (Resecurity y NewsChu) muestran en su propia página muestras de datos; no se copió ninguna y se registra como riesgo de enlace más abajo.
- Criterios: `DATA_POLICY.md` (evidencia pública verificable; no publicar datos personales, credenciales, volcados ni enlaces de descarga; corregir o retirar si cambia la evidencia), `docs/legal-research.md` §2–§5 (primera fuente o autoridad; distinguir acceso, exfiltración y exposición; no atribuir sin evidencia; no mostrar gravedad sin criterio documentado) y `docs/incident-schema.md` (campos y estados).
- **Límite de riesgo:** la página pública `/metodologia/` no publica una matriz de niveles y el esquema permite omitir `risk`. Por eso las valoraciones de esta revisión son evaluaciones editoriales provisionales y conservadoras del impacto documentado, no una escala oficial: `bajo` = impacto confirmado limitado a cuentas, disponibilidad o intento bloqueado sin compromiso de datos; `medio` = afectación operativa o exposición potencial no confirmada; `alto` = exposición confirmada de datos personales sensibles o publicación/robo reportado de gran volumen; `muy-alto` = impacto severo confirmado y documentado. Ningún caso sostiene `muy-alto` ahora. Publicar una matriz de riesgo sigue pendiente de decisión editorial (fuera de las superficies editables de esta tarea).
- Las fechas de incidente usan la fecha documentada de detección, declaración o primera divulgación pública cuando la ocurrencia exacta no está publicada; se indica en cada caso.

## Resumen por ficha

| Slug | Organización | Veredicto | Riesgo actual | Cambios en datos |
| --- | --- | --- | --- | --- |
| `claro-exposicion-datos-2026` | Claro Dominicana | Verificado | alto | Resumen corregido |
| `defensa-ddos-2025` | Ministerio de Defensa (MIDE) | Verificado | bajo | Datos afectados precisados |
| `edesur-ransomware-2025` | Edesur Dominicana | Verificado | No evaluado (omitido) | Fecha, resumen, etiqueta de fuente y datos reclamados por terceros |
| `salud-publica-filtracion-vacunacion-2024` | Ministerio de Salud Pública (MSP) | Verificado | No evaluado (omitido) | Resumen y categoría añadida |
| `dgcp-cuentas-redes-2024` | DGCP | Verificado | bajo | Sin cambios |
| `adess-ransomware-2024` | ADESS | Verificado | medio | Resumen, datos afectados, archivo oficial |
| `tesoreria-suplantacion-2024` | Tesorería Nacional | Verificado | bajo | Resumen y datos afectados |
| `migracion-ransomware-rhysida-2023` | Dirección General de Migración | Verificado | alto (antes muy-alto) | Resumen, riesgo, archivo oficial |
| `iad-ransomware-2022` | Instituto Agrario Dominicano | Verificado | alto | Resumen |

## 1. `claro-exposicion-datos-2026`

**Veredicto:** existencia, organización, tipo (exposición de datos), estado verificado y fecha de divulgación (16 sep 2026) sostenidos. **Riesgo alto:** exposición confirmada de teléfono, cédula y tipo de servicio de un grupo no cuantificado; alto potencial de suplantación/smishing, sin acceso a cuentas ni credenciales financieras confirmadas.

- `https://www.diariolibre.com/economia/telecomunicaciones/2026/09/16/claro-dominicana-informa-sobre-exposicion-de-datos/3661414` (200; 16 sep 2026): Claro informa exposición no autorizada de datos de clientes móviles individuales; datos expuestos: números de teléfono móvil, números de cédula y tipo de servicio contratado; la empresa dice que no permiten acceder a cuentas, realizar transacciones ni conocer comunicaciones; Indotel da seguimiento con CNCS y autoridades.
- `https://acento.com.do/actualidad/claro-dominicana-informa-a-clientes-sobre-exposicion-no-autorizada-de-datos-9754017.html` (200; 16 sep 2026): reproduce el comunicado y los mismos datos/categorías.
- `https://eldia.com.do/tienes-un-numero-claro-esto-recomienda-indotel-tras-la-filtracion-de-datos-de-clientes/` (200; 17 sep 2026): Indotel coordina con CNCS; recomienda no descargar, compartir ni difundir archivos con datos personales; recomendaciones sobre contraseñas, códigos y datos bancarios.

**Discrepancias/incertidumbres:** el resumen anterior afirmaba que la empresa indicó que no se comprometieron contraseñas ni datos bancarios. Las fuentes no atribuyen esa frase a Claro: solo dicen que los datos expuestos no permiten acceder a cuentas, realizar transacciones ni conocer comunicaciones, y que Indotel recomienda no compartir contraseñas/códigos/datos bancarios. Se corrigió el resumen. La fecha exacta de ocurrencia/detección no se publica; `incidentDate` usa la fecha de divulgación pública (16 sep 2026). No se añadió `affectedPeople` porque no se publicó la cantidad.

## 2. `defensa-ddos-2025`

**Veredicto:** existencia, organización, fecha de detección (20 sep 2025, 12:00), tipo (intento de saturación/DDoS), estado verificado y conclusión de no compromiso sostenidos por comunicado oficial. **Riesgo bajo:** ataque mitigado, sin intrusión ni compromiso de información; solo latencia temporal.

- `https://mide.gob.do/ministerio-de-defensa-bloquea-intento-de-ciberataque-masivo-contra-portales-institucionales/` (200; 21 sep 2025): comunicado oficial; detecta incremento abrupto de solicitudes a `mide.gob.do` y `c5iffaa.gob.do`; tráfico automatizado de alto volumen para agotar recursos; mitigado; sin evidencia de compromiso, afectación a la información ni intrusiones; latencia temporal con disponibilidad general mantenida.

**Discrepancias/incertidumbres:** `compromisedData` listaba «portales institucionales» como si fueran datos afectados. Se sustituyó por «sin datos comprometidos» y «portales institucionales (latencia temporal)». El comunicado no usa la sigla DDoS, pero describe un ataque de denegación de servicio; la clasificación se mantiene.

## 3. `edesur-ransomware-2025`

**Veredicto:** existencia del ciberataque/reporte de ransomware, organización y estado verificado sostenidos por comunicado de la empresa y prensa. **Riesgo no evaluado (campo omitido):** ataque confirmado a distribuidora de energía y publicación de documentos internos reportada por terceros, con posible afectación de datos de clientes; la empresa no confirmó la veracidad ni el alcance. La ficha describe los documentos como reclamados por terceros y no confirmados.

- `https://www.edesur.com.do/noticias/edesur-dominicana-aclara-que-ciberataque-no-afecto-sus-operaciones/` (200; 13 mar 2025): comunicado de Edesur; reconoce las afirmaciones de Hunters International sobre información comprometida; dice que hasta el momento no se identificó afectación en sus servicios; el equipo de tecnología, con CSIRT-RD del CNCS, evalúa la veracidad y posible alcance de la información que los atacantes dicen poseer.
- `https://rccnoticias.com.do/edesur-confirma-ataque-cibernetico-pero-asegura-que-no-hay-filtracion-de-datos-314902/` (200; 13 mar 2025): titula que Edesur confirma ataque y «asegura no hubo filtración»; el cuerpo reproduce el comunicado: no detectada afectación de servicios y análisis de la veracidad/alcance de lo que Hunters dice poseer.
- `https://newschu.substack.com/p/hunters-international-ransomware` (200; 18 mar 2025; etiqueta actualizada a «NewsChu»): reporta que el 17 de marzo Hunters International publicó 37,044 documentos; describe carpetas con datos de clientes y muestra una imagen de un archivo. Es la única fuente del seguimiento y es un blog/Substack, no comunicación oficial; el artículo enlaza a una nota previa de `security-chu.com` y muestra contenido de datos que no se reproduce aquí.

**Discrepancias/incertidumbres:** el resumen anterior decía que la empresa afirmó inicialmente que no se había identificado filtración de datos; el comunicado oficial solo dice que no se detectó afectación de servicios y que se evalúan las afirmaciones de Hunters. Se corrigió para no atribuir a Edesur una negación de filtración. `incidentDate` anterior (2025-03-12) no está sostenido por las fuentes consultadas; se cambió a 2025-03-13 (fecha del comunicado y primera confirmación en las fuentes). Una nota en `security-chu.com` figura indexada el 11 mar 2025, pero no se verificó su contenido; la fecha exacta de intrusión no está documentada. El tipo «Ransomware» se sostiene por la atribución a Hunters International y el reporte de seguimiento; el comunicado oficial no detalla cifrado ni rescate. Riesgo de privacidad del enlace NewsChu por mostrar una muestra de datos: se mantiene en el registro solo como reporte, sin reproducirla; se recomienda revisar si se sustituye por cobertura con mayor autoridad.

## 4. `salud-publica-filtracion-vacunacion-2024`

**Veredicto:** existencia de la investigación y del reporte de sustracción/exposición de datos de vacunación sostenida; organización, sector Salud, tipo filtración y estado verificado sostenidos. **Riesgo no evaluado (campo omitido):** posibles datos de identificación y salud de gran volumen, con cifras divergentes y vínculo no oficial entre el volcado reportado y el MSP.

- `https://listindiario.com/la-republica/20240413/hackean-sp-le-roban-8-mil-archivos-vacunados_803946.html` (200; 13 abr 2024): fuentes conocedoras reportan sustracción de más de 8 mil archivos de una base de datos del MSP con información de vacunados contra COVID-19; nombres, teléfonos y direcciones; investigación de la Policía Nacional.
- `https://listindiario.com/la-republica/sector-salud/20240416/organismos-investigan-sustraccion-datos-plataforma-vacunados-covid_804287.html` (200; 16 abr 2024): el ministro de Salud Pública dice que se espera respuesta de los organismos de investigación y confirma que el caso está en investigación; el MSP y la DIV no habían ofrecido detalles.
- `https://www.resecurity.com/blog/article/leak-of-dominican-covid-vaccination-data-on-the-dark-web-is-enticing-for-cybercriminals-and-nation-state-actors` (200; 6 may 2024): reporte de Resecurity sobre un volcado en Breach Forums de PII de 820,000 personas de República Dominicana, con datos de vacunación COVID-19 (dosis, clínica, fecha, tipo de vacuna) y números de cédula; indica que el origen del hackeo no está claro y que un miembro del foro cuestionó la exactitud de parte de los datos. La página muestra una fila de ejemplo con datos personales; no se reproduce.

**Discrepancias/incertidumbres:** el resumen anterior decía «Autoridades confirmaron la sustracción»; el ministro confirmó la investigación, no el alcance del robo. Se corrigió a «organismos de investigación indagan... revelada por Listín Diario». Las cifras difieren: «más de 8 mil archivos» frente a «820,000 personas»; no son necesariamente la misma unidad y el vínculo del volcado de Resecurity con el MSP no está confirmado oficialmente. Se añadió «números de cédula» a `compromisedData` por el reporte de Resecurity; nombres, teléfonos y direcciones constan en Listín Diario; «datos de vacunación» proviene de Resecurity. No se fija `affectedPeople`. `incidentDate` usa la fecha de la primera publicación de Listín Diario (13 abr 2024), no una fecha de ocurrencia documentada. Riesgo de privacidad del enlace Resecurity por la muestra visible.

## 5. `dgcp-cuentas-redes-2024`

**Veredicto:** existencia, organización, fecha (10 abr 2024), tipo (acceso no autorizado), estado verificado y alcance sin información sensible sostenidos. **Riesgo bajo:** toma de cuentas de redes sociales institucionales, sin afectación confirmada de información sensible del Estado ni de ciudadanos.

- `https://www.diariolibre.com/actualidad/nacional/2024/04/10/ataque-cibernetico-dgcp-no-afecto-informacion-clave/2669849` (200; 10 abr 2024): cuentas de Instagram y Facebook de Contrataciones Públicas hackeadas; comunicado conjunto de DGCP, CNCS y OGTIC; el daño no afectó información sensitiva de los procesos de compras ni de ciudadanos; atacantes publicaron mensaje en ruso con amenazas.
- `https://proceso.com.do/2024/04/10/hackers-penetran-cuentas-de-instagram-y-facebook-de-contrataciones-publicas-y-hacen-amenaza/` (200; 10 abr 2024): confirma la toma de ambas cuentas y las amenazas; organismos facultados apoderados de la investigación.

**Discrepancias/incertidumbres:** ninguna material. Se mantiene `compromisedData` como cuentas institucionales de redes sociales (activos afectados, no datos personales).

## 6. `adess-ransomware-2024`

**Veredicto:** existencia del incidente de seguridad cibernética atribuido a Blackcat, organización, estado verificado y afectación temporal de sistemas sostenidos por comunicado oficial y prensa. **Riesgo medio:** afectación operativa temporal confirmada, con resguardo de sistemas y control de datos declarados; sin filtración de datos personales confirmada.

- `https://adess.gob.do/comunicado-oficial-incidente-de-seguridad-cibernetica/` (502 al consultar; copia de archivo 200): `https://web.archive.org/web/20260514095654/https://adess.gob.do/comunicado-oficial-incidente-de-seguridad-cibernetica/` — comunicado oficial con fecha 13 mar 2024: incidente de seguridad cibernética; ataque cibernético de la organización cibercriminal internacional «Blackcat»; dicen haber resguardado sistemas y mantenido el control de la data; coordinación con OGTIC, CSIRT-RD y CNCS; medidas para contener y mitigar; pagos continúan sin interrupción.
- `https://listindiario.com/la-republica/gobierno/20240308/adess-informa-tomaron-medidas-mitigar-impacto-ataque-cibernetico-data-center_799053.html` (200; 8 mar 2024): ataque cibernético al Data Center por «Blackcat»; afectó de forma temporal los sistemas operativos; comunicado suministrado a medios; medidas inmediatas.
- `https://eldia.com.do/ciberdelincuentes-accedieron-a-base-de-datos-adess/` (200; 8 mar 2024; fuente suplementaria no listada en la ficha): reproduce el mismo comunicado y la afectación temporal.

**Discrepancias/incertidumbres:** las fuentes consultadas no usan la palabra «ransomware», no describen cifrado ni demanda de rescate; solo atribuyen el ataque a Blackcat, grupo de ransomware conocido. Se precisa el resumen para no afirmar que la institución «informó de un ataque de ransomware»; se mantiene `type: Ransomware` por la atribución a Blackcat y se registra la inferencia. El resumen anterior decía «No se confirmó filtración de datos personales»; el comunicado afirma resguardo/control de datos, sin confirmar acceso o filtración; se reformuló con esa precisión. Un índice de Google News sitúa un artículo de Diario Libre el 7 mar 2024; `incidentDate` 2024-03-07 se mantiene como fecha de primera divulgación pública, no de ocurrencia. El enlace oficial está caído (502) y se añadió copia de archivo web a la ficha.

## 7. `tesoreria-suplantacion-2024`

**Veredicto:** existencia del compromiso del teléfono del titular y de solicitudes de dinero en su nombre, organización, fecha (7 feb 2024), tipo (suplantación de identidad) y estado verificado sostenidos por dos medios que citan el comunicado de la Tesorería Nacional. **Riesgo bajo:** el alcance confirmado es el compromiso del teléfono y solicitudes de dinero; no hay evidencia en las fuentes de afectación a sistemas institucionales ni de datos.

- `https://informatedigital.com/hackean-celular-del-tesorero-nacional-desconocidos-piden-dinero-a-nombre-del-funcionario/` (200; 7 feb 2024): la Tesorería Nacional informa que desconocidos hackearon el celular de su titular y solicitan dinero a nombre del funcionario; pide denunciar a los organismos de seguridad; reporta contacto con DINTEL.
- `https://ntelemicro.com/tesorero-nacional-es-victima-de-hackeo-delincuentes-exigen-dinero-a-su-nombre/` (200; 7 feb 2024): mismo comunicado; el teléfono fue hackeado; pide no responder mensajes sospechosos ni solicitudes de dinero; contacto con organismos de seguridad y DINTEL; incluye la publicación de la Tesorería Nacional en X (7 feb 2024).

**Discrepancias/incertidumbres:** el resumen anterior afirmaba que el incidente «no afectó sistemas institucionales, según la entidad» y llamaba «personal» al teléfono; las fuentes no publican esa afirmación sobre sistemas ni precisan si el número es personal o institucional. Se eliminó la afirmación no sustentada y se usa «teléfono celular de su titular» / `compromisedData: teléfono celular del titular`. El nombre del titular no se incluye en la ficha. No se añadió `affectedPeople`.

## 8. `migracion-ransomware-rhysida-2023`

**Veredicto:** existencia, organización, detección (14 sep 2023), tipo (ransomware), estado verificado y exposición de datos sostenidos por comunicado oficial, prensa local e internacional. **Riesgo alto (antes muy-alto):** exposición confirmada de categorías sensibles de identificación (nombres, direcciones, fechas de nacimiento) con alcance no cuantificado («puede incluir»), más atribución y subasta de Rhysida; alto riesgo de fraude de identidad, pero sin cifra ni alcance confirmado que sostenga `muy-alto`.

- `https://migracion.gob.do/comunicado-oficial/` (403 Cloudflare al consultar; copia de archivo 200): `https://web.archive.org/web/20250518134301/https://migracion.gob.do/comunicado-oficial/` — comunicado oficial con fecha 5 oct 2023: actividad inusual detectada el 14 sep y notificada al CNCS; filtración de datos que puede incluir nombres, direcciones y fechas de nacimiento; operaciones y cifrado de datos no comprometidos; remediación con CNCS.
- `https://www.diariolibre.com/actualidad/nacional/2023/10/04/migracion-sufre-ciberataque-y-filtracion-de-datos/2481453` (200; 4 oct 2023): DGM confirma ciberataque y filtración que puede incluir nombres, direcciones y fechas de nacimiento; sistemas/cifrado no comprometidos; Rhysida se atribuye el ataque y subasta información por 25 bitcoin.
- `https://therecord.media/rhysida-ransomware-gang-attacks-on-portugal-dominican-republic-governments` (200; 6 oct 2023): Rhysida, grupo de ransomware, se atribuye el ataque a la agencia de migración; DGM confirmó el incidente; datos implicados: nombres, direcciones y fechas de nacimiento; sistemas no cifrados; plazo de 7 días y 25 BTC.

**Discrepancias/incertidumbres:** el resumen anterior atribuía a «la prensa» la exposición de nombres, direcciones y fechas de nacimiento, pero esas categorías constan en el comunicado oficial de la DGM; se corrigió. También decía «robo de datos»; el comunicado habla de exposición/filtración no autorizada y The Record de robo; se usa la formulación oficial con la atribución a Rhysida. Se rebajó el riesgo de `muy-alto` a `alto` por la ausencia de matriz pública y de alcance cuantificado. El enlace oficial responde 403 a clientes automatizados (protección Cloudflare); se añadió copia de archivo web a la ficha.

## 9. `iad-ransomware-2022`

**Veredicto:** existencia, organización, fecha (18 ago 2022), tipo (ransomware), estado verificado y afectación de servidores/sistemas sostenidos por prensa local e internacional y declaraciones institucionales. **Riesgo alto:** infección/afectación confirmada de servidores y sistemas de información (bases de datos, aplicaciones, correos), rescate exigido y robo de datos reclamado; el alcance público de la exfiltración no está confirmado por autoridad.

- `https://www.bleepingcomputer.com/news/security/quantum-ransomware-attack-disrupts-govt-agency-in-dominican-republic/` (200; 24 ago 2022): ataque de ransomware Quantum; ocurrió el 18 de agosto; cuatro servidores físicos y ocho virtuales afectados; bases de datos, aplicaciones y correos afectados; rescate de más de US$600 mil; Quantum reclamó más de 1 TB de datos robados; CNCS asistiendo.
- `https://therecord.media/dominican-republic-refuses-to-pay-ransom-after-attack-on-agrarian-institute` (200; texto con fecha visible 26 ago 2022; ver discrepancia): el gobierno dice que no pagará; cuatro servidores físicos y ocho virtuales; bases de datos, aplicaciones y correos afectados; nómina no afectada; cita del CNCS de que el Estado no contempla pagar rescates; Quantum se atribuyó el ataque.
- `https://elnacional.com.do/nacionales/iad-no-negociara-con-hackers-extorsionan_468224.html` (200; 24 ago 2022): el IAD dice que no negociará con los hackers que exigen US$600 mil; ataque desde el jueves 18 de agosto; CNCS/OGTIC validaron afectación por ransomware; el Estado no contempla pagar recompensas.

**Discrepancias/incertidumbres:** el resumen anterior atribuía la negativa a «reportes de prensa internacional»; se ajustó a que el IAD y el CNCS indicaron que el Estado no contempla pagar rescates, con reportes local e internacional. La nota de The Record muestra fecha visible 26 ago 2022, pero su JSON-LD declara `datePublished: 2023-01-11` (posible migración del CMS); la fecha de la etiqueta coincide con la fecha visible y el contenido. No se fija `affectedPeople`; el dato de 1.1 TB es reclamado por el atacante y no confirmado por autoridad.

## Verificación de URLs y estado

- 22 URLs originales comprobadas el 26 dic 2026: 20 respondieron 200 con contenido coincidente; `https://adess.gob.do/comunicado-oficial-incidente-de-seguridad-cibernetica/` respondió 502; `https://migracion.gob.do/comunicado-oficial/` respondió 403 por desafío Cloudflare. Ambas tienen copia de archivo web 200 consultada y añadida a la ficha.
- Las etiquetas de fecha coinciden con la fecha visible de cada fuente, salvo la discrepancia de metadatos JSON-LD de The Record en la ficha de IAD (texto visible correcto).
- No se añadieron fuentes de descarga, volcados, credenciales ni datos personales. Las fichas de Salud Pública y Edesur conservan enlaces a reportes que muestran muestras de datos en su página; no se reprodujo su contenido y queda como riesgo de enlace sujeto a decisión editorial.

## Cambios aplicados en `src/data/incidents.json`

1. Claro: resumen ajustado contra las fuentes (sin atribuir a la empresa una frase sobre contraseñas/datos bancarios).
2. MIDE: `compromisedData` precisa que no hubo datos comprometidos y que solo hubo latencia temporal en portales.
3. Edesur: `incidentDate` 2025-03-12 → 2025-03-13; resumen ajustado al comunicado oficial; etiqueta de fuente «NewsChu (18 mar 2025)».
4. MSP: resumen ajustado a la investigación ministerial; añadido «números de cédula» a `compromisedData` por Resecurity.
5. ADESS: resumen preciso (ataque cibernético atribuido a Blackcat; control de datos declarado; sin filtración confirmada); `compromisedData` más preciso; añadida copia de archivo web del comunicado oficial.
6. Tesorería: eliminada la afirmación no sustentada sobre sistemas institucionales; «teléfono personal» → «teléfono celular del titular» en resumen y `compromisedData`.
7. Migración: resumen ajustado al comunicado oficial (categorías posibles y sistemas no cifrados); riesgo `muy-alto` → `alto`; añadida copia de archivo web del comunicado oficial.
8. IAD: resumen ajustado a que IAD y CNCS indicaron que el Estado no contempla pagar rescates.
9. Todas las fichas mantienen `status: verificado`; no se añadió `affectedPeople` ni datos personales. No se modificó el esquema, la UI ni ninguna otra superficie.

## Decisiones pendientes para el editor

- Publicar una matriz de criterios de riesgo en la metodología pública; esta revisión omite `risk` en Edesur y MSP porque el impacto no está confirmado.
- Revisar si se mantienen los enlaces a Resecurity (Salud Pública) y NewsChu (Edesur), que muestran muestras de datos personales en sus páginas, y si se sustituyen por fuentes sin muestras.
- Confirmar por conducto oficial la exactitud de las categorías y volúmenes de Salud Pública y la publicación de documentos de Edesur antes de elevar cualquier afirmación a confirmada.
- Las fechas de ocurrencia no publicadas (Claro, Salud Pública, Edesur y ADESS) quedan documentadas como fechas de divulgación/declaración; confirmar con las entidades si se quiere precisar la fecha del incidente.
- Esta evidencia no sustituye la revisión legal ni la segunda lectura editorial exigida por `docs/legal-research.md`.
