-- Migracion 089: cuando y a quien se envio la certificacion.
--
-- La certificacion ya se puede enviar por correo desde la aplicacion, y la
-- pantalla anota la fecha y el correo del cliente, igual que con las
-- cotizaciones (migracion 083). Sin estas columnas la marca de «Enviada» se ve
-- solo hasta recargar.
--
-- Mientras no se aplique, la aplicacion sigue guardando igual: solo las
-- certificaciones enviadas intentan usar estas columnas y, si no existen, se
-- guardan sin ellas.
--
-- Idempotente: se puede ejecutar mas de una vez.

alter table app.certificaciones
  add column if not exists enviada_en timestamptz,
  add column if not exists enviada_a text;

comment on column app.certificaciones.enviada_en is 'Cuando se le envio la certificacion al cliente por correo.';
comment on column app.certificaciones.enviada_a is 'Correo al que se envio la certificacion.';
