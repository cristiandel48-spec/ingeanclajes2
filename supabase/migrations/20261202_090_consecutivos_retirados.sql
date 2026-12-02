-- Migracion 090: un consecutivo borrado no se vuelve a usar.
--
-- POR QUE: desde diciembre de 2026 se pueden eliminar informes y
-- certificaciones. El numero de uno nuevo lo calcula la aplicacion como «el
-- mayor que existe + 1»; si se borraba el ultimo (INF-046), el siguiente
-- volvia a ser INF-046, y podia haber un papel ya entregado con ese numero y
-- otro documento distinto en el sistema con el mismo.
--
-- COMO: al borrar una fila de informes o certificaciones, un disparador anota
-- su numero en app.consecutivos_retirados. La aplicacion lee esa lista y la
-- salta al numerar (src/hooks/useConsecutivosRetirados.js y la busqueda del
-- siguiente libre en src/lib/backend/dataService.js).
--
-- La base NO rechaza un numero retirado a proposito: un error al insertar
-- detendria el autoguardado completo de esa persona (ver migracion 088). Si
-- algun dia hay que restaurar un documento borrado con su mismo numero, se
-- inserta normal; y para liberar un numero basta borrar su fila de esta tabla.
--
-- Mientras no se aplique, la aplicacion funciona igual que antes: no encuentra
-- la tabla y numera como siempre.
--
-- Es idempotente: se puede volver a ejecutar sin error.

create table if not exists app.consecutivos_retirados (
  tenant_id    uuid not null references app.tenants(id) on delete cascade,
  tabla        text not null,
  id           text not null,
  retirado_en  timestamptz not null default now(),
  retirado_por uuid,
  primary key (tenant_id, tabla, id)
);

comment on table app.consecutivos_retirados is
  'Numeros de documentos borrados (INF-046, CERT-059...). La aplicacion no los vuelve a asignar.';

-- ── Anotar al borrar ─────────────────────────────────────────────────────────
create or replace function app.retirar_consecutivo()
returns trigger
language plpgsql
security definer
set search_path = app, public
as $$
begin
  insert into app.consecutivos_retirados (tenant_id, tabla, id, retirado_por)
  values (old.tenant_id, tg_table_name, old.id, auth.uid())
  on conflict do nothing;
  return old;
end;
$$;

revoke execute on function app.retirar_consecutivo() from public, anon, authenticated;

drop trigger if exists trg_retirar_consecutivo on app.informes;
create trigger trg_retirar_consecutivo
after delete on app.informes
for each row execute function app.retirar_consecutivo();

drop trigger if exists trg_retirar_consecutivo on app.certificaciones;
create trigger trg_retirar_consecutivo
after delete on app.certificaciones
for each row execute function app.retirar_consecutivo();

-- ── Acceso ───────────────────────────────────────────────────────────────────
-- Todos los de la empresa la leen (para numerar). Nadie la escribe a mano: la
-- llena el disparador.
alter table app.consecutivos_retirados enable row level security;

revoke all on app.consecutivos_retirados from anon, public;
grant select on app.consecutivos_retirados to authenticated;
grant all on app.consecutivos_retirados to service_role;

drop policy if exists consecutivos_retirados_leer on app.consecutivos_retirados;
create policy consecutivos_retirados_leer on app.consecutivos_retirados
for select
using (tenant_id in (select app.current_user_tenant_ids()));
