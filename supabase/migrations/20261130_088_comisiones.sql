-- Migración 088: comisiones de venta.
--
-- POR QUE: a Camila Sepúlveda se le reconoce el 2 % de cada venta aprobada
-- (valor antes de IVA), desde el 1 de diciembre de 2026. Hasta ahora eso no
-- quedaba escrito en ningún lado: la cotización ni siquiera guarda cuándo se
-- aprobó. Esta tabla lleva una fila por cotización aprobada, con la foto de la
-- venta en ese momento (base, porcentaje y valor) y si ya se le pagó.
--
-- La regla (porcentaje, fecha de inicio, beneficiaria) vive en la aplicación,
-- en src/lib/comisiones.js. Aquí solo se guarda lo que ya se causó, para que
-- cambiar la regla mañana no mueva lo de ayer.
--
-- ESTADOS:
--   'Por pagar'      se causó y no se ha pagado.
--   'Pagada'         ya se pagó.
--   'Anulada'        la venta se desaprobó antes de pagar.
--   'Por descontar'  la venta se desaprobó después de pagar: se descuenta del
--                    siguiente pago.
--
-- PERMISOS: lee y escribe quien tiene el módulo «cotizacion» (más
-- administrador y contador), porque la fila la crea quien aprueba la
-- cotización. Va en espejo con ENTIDADES_RESTRINGIDAS y ENTIDADES_ESCRITURA
-- de src/lib/permisos.js.
--
-- EL PAGO es otra cosa: marcar pagada, deshacer un pago o cerrar un descuento
-- solo lo hace un administrador que no sea la propia beneficiaria. No se
-- puede con una política (son las mismas filas que los demás sí escriben), así
-- que lo cuida un disparador: si quien guarda no puede pagar, los campos del
-- pago se quedan como estaban. No lanza error a propósito: un error detendría
-- el autoguardado completo de esa persona.
--
-- Es idempotente: se puede volver a ejecutar sin error.

create table if not exists app.comisiones (
  tenant_id           uuid not null references app.tenants(id) on delete cascade,
  id                  text not null,
  cotizacion_id       text not null,
  cotizacion_numero   text,
  cliente             text,
  obra                text,
  obra_id             text,
  beneficiario        text not null,
  beneficiario_email  text,
  fecha_aprobacion    date not null,
  base                numeric(14,2) not null default 0 check (base >= 0),
  porcentaje          numeric(6,3)  not null default 2 check (porcentaje >= 0 and porcentaje <= 100),
  valor               numeric(14,2) not null default 0 check (valor >= 0),
  estado              text not null default 'Por pagar'
                      check (estado in ('Por pagar', 'Pagada', 'Anulada', 'Por descontar')),
  fecha_pago          date,
  nota_pago           text,
  fecha_anulacion     date,
  pagada_por          uuid,
  creado_por          uuid,
  creado_en           timestamptz,
  modificado_por      uuid,
  modificado_en       timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  primary key (tenant_id, id)
);

comment on table app.comisiones is
  'Comisiones de venta: una fila por cotización aprobada, con la base antes de IVA, el porcentaje y el valor al momento de aprobar, y el estado del pago.';
comment on column app.comisiones.cotizacion_id is
  'Cotización que la generó. Sin llave foránea a propósito: si la cotización se borra, la comisión causada tiene que seguir existiendo.';
comment on column app.comisiones.base is
  'Valor de la venta antes de IVA al aprobar. Es una foto: no cambia sola si luego se edita la cotización.';
comment on column app.comisiones.pagada_por is
  'Quién marcó el pago. Lo escribe el disparador con el usuario de la sesión.';

create index if not exists idx_comisiones_cotizacion on app.comisiones (tenant_id, cotizacion_id);
create index if not exists idx_comisiones_estado on app.comisiones (tenant_id, estado);
create index if not exists idx_comisiones_fecha on app.comisiones (tenant_id, fecha_aprobacion);

drop trigger if exists comisiones_updated_at on app.comisiones;
create trigger comisiones_updated_at
before update on app.comisiones
for each row execute procedure app.set_updated_at();

-- ── Quién puede tocar el pago ────────────────────────────────────────────────
-- Administrador de la empresa que NO sea la beneficiaria de esa comisión. A la
-- beneficiaria se la reconoce por su correo o porque el nombre de su cuenta
-- trae todas las palabras del nombre guardado en la fila («María Camila
-- Sepúlveda» cuenta para «Camila Sepúlveda»; otro «Sepúlveda» no). Es la misma
-- regla que esBeneficiario() en src/lib/comisiones.js.
create or replace function app.puede_pagar_comision(
  p_tenant uuid,
  p_beneficiario text,
  p_beneficiario_email text
)
returns boolean
language plpgsql
stable
security definer
set search_path = app, public
as $$
declare
  v_nombre text;
  v_email  text;
  v_rol    text;
  v_benef  text;
begin
  select lower(coalesce(m.nombre, '')), lower(coalesce(m.email, '')), m.role
    into v_nombre, v_email, v_rol
    from app.memberships m
   where m.user_id = auth.uid()
     and m.tenant_id = p_tenant
     and coalesce(m.activo, true)
   limit 1;

  if v_rol is distinct from 'admin' then
    return false;
  end if;

  if coalesce(trim(p_beneficiario_email), '') <> ''
     and v_email = lower(trim(p_beneficiario_email)) then
    return false;
  end if;

  v_nombre := translate(v_nombre, 'áéíóúüñ', 'aeiouun');
  v_benef  := translate(lower(coalesce(trim(p_beneficiario), '')), 'áéíóúüñ', 'aeiouun');

  -- Es la beneficiaria si NO falta ninguna palabra de su nombre en la cuenta.
  if v_benef <> '' and not exists (
    select 1
      from regexp_split_to_table(v_benef, '\s+') as palabra
     where palabra <> ''
       and position(palabra in v_nombre) = 0
  ) then
    return false;
  end if;

  return true;
end;
$$;

revoke execute on function app.puede_pagar_comision(uuid, text, text) from public, anon;
grant execute on function app.puede_pagar_comision(uuid, text, text) to authenticated, service_role;

-- ── Autoría y cuidado del pago ───────────────────────────────────────────────
create or replace function app.cuidar_comision()
returns trigger
language plpgsql
security definer
set search_path = app, public
as $$
declare
  v_puede_pagar boolean;
begin
  if tg_op = 'INSERT' then
    new.creado_por     := auth.uid();
    new.creado_en      := now();
    new.modificado_por := auth.uid();
    new.modificado_en  := now();
  else
    new.creado_por     := old.creado_por;
    new.creado_en      := coalesce(old.creado_en, old.created_at, now());
    new.modificado_por := coalesce(auth.uid(), old.modificado_por);
    new.modificado_en  := now();
  end if;

  -- Sin sesión (SQL Editor, tareas del servidor) no se restringe nada.
  if auth.uid() is null then
    return new;
  end if;

  v_puede_pagar := app.puede_pagar_comision(new.tenant_id, new.beneficiario, new.beneficiario_email);

  if tg_op = 'INSERT' then
    -- Una comisión nace por pagar. Solo quien puede pagar la registra ya
    -- pagada (p. ej. al cargar una venta vieja que ya se canceló).
    if not v_puede_pagar then
      new.estado          := 'Por pagar';
      new.fecha_pago      := null;
      new.nota_pago       := null;
      new.fecha_anulacion := null;
    end if;
    new.pagada_por := case when new.estado = 'Pagada' then auth.uid() else null end;
    return new;
  end if;

  if not v_puede_pagar then
    -- Quien aprueba o desaprueba una cotización sí mueve la comisión, pero
    -- solo por estos caminos; cualquier otro cambio de estado se ignora.
    if new.estado is distinct from old.estado and not (
         (old.estado = 'Por pagar'     and new.estado = 'Anulada')
      or (old.estado = 'Anulada'       and new.estado = 'Por pagar')
      or (old.estado = 'Pagada'        and new.estado = 'Por descontar')
      or (old.estado = 'Por descontar' and new.estado = 'Pagada')
    ) then
      new.estado          := old.estado;
      new.fecha_anulacion := old.fecha_anulacion;
    end if;

    -- El pago no se toca.
    new.fecha_pago := old.fecha_pago;
    new.nota_pago  := old.nota_pago;

    -- Y lo que ya se pagó no cambia de valor.
    if old.estado in ('Pagada', 'Por descontar') then
      new.base             := old.base;
      new.porcentaje       := old.porcentaje;
      new.valor            := old.valor;
      new.fecha_aprobacion := old.fecha_aprobacion;
    end if;
  end if;

  -- Quién pagó: se anota al pasar a pagada y se conserva mientras siga así.
  if new.estado = 'Pagada' and old.estado is distinct from 'Pagada' and old.estado is distinct from 'Por descontar' then
    new.pagada_por := auth.uid();
  elsif new.estado in ('Pagada', 'Por descontar') then
    new.pagada_por := old.pagada_por;
  else
    new.pagada_por := null;
  end if;

  return new;
end;
$$;

revoke execute on function app.cuidar_comision() from public, anon, authenticated;

drop trigger if exists trg_cuidar_comision on app.comisiones;
create trigger trg_cuidar_comision
before insert or update on app.comisiones
for each row execute function app.cuidar_comision();

-- ── Acceso ───────────────────────────────────────────────────────────────────
alter table app.comisiones enable row level security;

revoke all on app.comisiones from anon, public;
grant select, insert, update, delete on app.comisiones to authenticated, service_role;

drop policy if exists comisiones_leer on app.comisiones;
create policy comisiones_leer on app.comisiones
for select
using (app.tiene_acceso_modulo(tenant_id, array['cotizacion']));

drop policy if exists comisiones_insertar on app.comisiones;
create policy comisiones_insertar on app.comisiones
for insert
with check (app.puede_escribir(tenant_id, array['cotizacion']));

drop policy if exists comisiones_modificar on app.comisiones;
create policy comisiones_modificar on app.comisiones
for update
using (app.puede_escribir(tenant_id, array['cotizacion']))
with check (app.puede_escribir(tenant_id, array['cotizacion']));

-- Borrar una comisión es borrar el rastro de un pago: solo quien puede pagar.
drop policy if exists comisiones_borrar on app.comisiones;
create policy comisiones_borrar on app.comisiones
for delete
using (app.puede_pagar_comision(tenant_id, beneficiario, beneficiario_email));
