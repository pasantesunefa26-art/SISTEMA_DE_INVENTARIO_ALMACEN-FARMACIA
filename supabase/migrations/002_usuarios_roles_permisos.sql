-- ============================================================================
-- SISTEMA DE INVENTARIO HOSPITALARIO (FARMACIA / ALMACÉN)
-- Migración: 002_usuarios_roles_permisos.sql
-- Motor: PostgreSQL 17 (Supabase)
-- ----------------------------------------------------------------------------
-- Objetivo:
--   Crear el modelo de identidad de aplicación, roles, permisos y módulos.
--
-- Principios:
--   * auth.users es la ÚNICA fuente de identidades y credenciales.
--   * public.perfiles se vincula 1:1 con auth.users(id); no duplica passwords.
--   * Cada perfil tiene exactamente un rol (perfiles.rol_id NOT NULL).
--   * Los permisos se otorgan a roles, nunca directamente a usuarios.
--   * La autorización real vivirá en RLS (migración 014). Aquí se habilita RLS
--     sin políticas (denegación por defecto) y se agregan guardas de
--     integridad para impedir autoelevación desde el frontend.
--
-- Dependencias:
--   * Ninguna migración previa en este repositorio. Esta migración es
--     autocontenida y crea también el catálogo public.modulos, del cual
--     depende la relación rol-módulo.
--   * Requiere el esquema auth de Supabase (auth.users, auth.uid, auth.role).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Catálogo de módulos
-- ----------------------------------------------------------------------------
create table if not exists public.modulos (
    id              uuid        primary key default gen_random_uuid(),
    codigo          text        not null,
    nombre          text        not null,
    descripcion     text,
    orden           smallint    not null default 0,
    es_sistema      boolean     not null default false,
    activo          boolean     not null default true,
    creado_en       timestamptz not null default now(),
    actualizado_en  timestamptz not null default now(),
    constraint modulos_codigo_formato check (codigo ~ '^[A-Z][A-Z0-9_]*$'),
    constraint modulos_codigo_unico   unique (codigo),
    constraint modulos_nombre_unico   unique (nombre),
    constraint modulos_nombre_no_vacio check (btrim(nombre) <> '')
);

comment on table public.modulos is
    'Catálogo de módulos funcionales del sistema (Farmacia, Almacén). '
    'Los permisos y la relación rol-módulo dependen de este catálogo.';

-- ----------------------------------------------------------------------------
-- 2. Roles
-- ----------------------------------------------------------------------------
create table if not exists public.roles (
    id              uuid        primary key default gen_random_uuid(),
    codigo          text        not null,
    nombre          text        not null,
    descripcion     text,
    es_sistema      boolean     not null default false,
    activo          boolean     not null default true,
    creado_en       timestamptz not null default now(),
    actualizado_en  timestamptz not null default now(),
    constraint roles_codigo_formato check (codigo ~ '^[A-Z][A-Z0-9_]*$'),
    constraint roles_codigo_unico   unique (codigo),
    constraint roles_nombre_unico   unique (nombre),
    constraint roles_nombre_no_vacio check (btrim(nombre) <> '')
);

comment on table public.roles is
    'Roles de autorización. El código coincide con el contrato del frontend '
    '(SUPERADMIN, JEFE_FARMACIA, JEFE_ALMACEN, TRABAJADOR_FARMACIA, '
    'TRABAJADOR_ALMACEN). Un perfil solo puede tener un rol.';

-- ----------------------------------------------------------------------------
-- 3. Permisos
-- ----------------------------------------------------------------------------
create table if not exists public.permisos (
    id              uuid        primary key default gen_random_uuid(),
    codigo          text        not null,
    nombre          text        not null,
    descripcion     text,
    modulo_id       uuid        references public.modulos (id) on delete cascade,
    es_sistema      boolean     not null default false,
    activo          boolean     not null default true,
    creado_en       timestamptz not null default now(),
    actualizado_en  timestamptz not null default now(),
    constraint permisos_codigo_formato check (codigo ~ '^[a-z][a-z0-9_.]*$'),
    constraint permisos_codigo_unico   unique (codigo),
    constraint permisos_nombre_no_vacio check (btrim(nombre) <> '')
);

comment on table public.permisos is
    'Permisos atómicos con formato modulo.recurso.accion. modulo_id es NULL '
    'para permisos globales (administración de usuarios, bitácora, etc.).';

-- ----------------------------------------------------------------------------
-- 4. Relación rol-permiso
-- ----------------------------------------------------------------------------
create table if not exists public.rol_permiso (
    rol_id          uuid        not null references public.roles (id) on delete cascade,
    permiso_id      uuid        not null references public.permisos (id) on delete cascade,
    otorgado_en     timestamptz not null default now(),
    otorgado_por    uuid        references auth.users (id) on delete set null,
    primary key (rol_id, permiso_id)
);

comment on table public.rol_permiso is
    'Permisos otorgados a cada rol. No existe relación directa usuario-permiso: '
    'los permisos efectivos de un perfil se resuelven perfil -> rol -> permisos.';

-- ----------------------------------------------------------------------------
-- 5. Relación rol-módulo
-- ----------------------------------------------------------------------------
create table if not exists public.rol_modulo (
    rol_id          uuid        not null references public.roles (id) on delete cascade,
    modulo_id       uuid        not null references public.modulos (id) on delete restrict,
    otorgado_en     timestamptz not null default now(),
    primary key (rol_id, modulo_id)
);

comment on table public.rol_modulo is
    'Módulos a los que puede ingresar cada rol. SuperAdmin accede a Farmacia y '
    'Almacén; los jefes y trabajadores solo a su módulo.';

-- ----------------------------------------------------------------------------
-- 6. Perfiles de aplicación (1:1 con auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.perfiles (
    id              uuid        primary key references auth.users (id) on delete cascade,
    rol_id          uuid        not null references public.roles (id) on delete restrict,
    nombres         text        not null,
    apellidos       text        not null,
    nombre_usuario  text        not null,
    activo          boolean     not null default true,
    ultimo_acceso   timestamptz,
    creado_en       timestamptz not null default now(),
    actualizado_en  timestamptz not null default now(),
    creado_por      uuid        references auth.users (id) on delete set null,
    constraint perfiles_nombres_no_vacios   check (btrim(nombres) <> '' and char_length(nombres) <= 120),
    constraint perfiles_apellidos_no_vacios check (btrim(apellidos) <> '' and char_length(apellidos) <= 120),
    constraint perfiles_usuario_formato
        check (nombre_usuario ~ '^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$')
);

comment on table public.perfiles is
    'Perfil de aplicación vinculado 1:1 con auth.users. No almacena contraseñas '
    'ni hashes: la credencial y el correo viven exclusivamente en auth.users. '
    'El correo se obtiene uniendo perfiles.id = auth.users.id cuando se requiere.';
comment on column public.perfiles.id is
    'Mismo UUID que auth.users.id. La FK con ON DELETE CASCADE elimina el '
    'perfil cuando se elimina la identidad en Auth.';
comment on column public.perfiles.rol_id is
    'Rol único del perfil. Nunca se otorgan permisos directamente al usuario.';
comment on column public.perfiles.nombre_usuario is
    'Identificador de inicio de sesión (no es una credencial). Se resuelve '
    'contra auth.users por id; la contraseña vive únicamente en auth.users.';
comment on column public.perfiles.activo is
    'Si es false, el perfil no debe autenticarse ni recibir permisos.';

-- Unicidad de nombre_usuario sin distinguir mayúsculas/minúsculas.
create unique index if not exists perfiles_nombre_usuario_lower_idx
    on public.perfiles (lower(nombre_usuario));

create index if not exists perfiles_rol_id_idx
    on public.perfiles (rol_id);

create index if not exists permisos_modulo_id_idx
    on public.permisos (modulo_id);

create index if not exists rol_permiso_permiso_id_idx
    on public.rol_permiso (permiso_id);

create index if not exists rol_modulo_modulo_id_idx
    on public.rol_modulo (modulo_id);

-- ----------------------------------------------------------------------------
-- 7. Funciones de apoyo
-- ----------------------------------------------------------------------------

-- Marca de actualización uniforme.
create or replace function public.actualizar_marca_tiempo()
returns trigger
language plpgsql
as $$
begin
    new.actualizado_en := now();
    return new;
end;
$$;

-- Indica si el usuario autenticado es SuperAdmin activo.
create or replace function public.es_superadmin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce((
        select true
        from public.perfiles p
        join public.roles r on r.id = p.rol_id
        where p.id = auth.uid()
          and p.activo
          and r.activo
          and r.codigo = 'SUPERADMIN'
        limit 1
    ), false);
$$;

-- Indica si el usuario autenticado tiene un permiso concreto a través de su rol.
create or replace function public.tiene_permiso(p_permiso text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce((
        select true
        from public.perfiles p
        join public.roles r on r.id = p.rol_id
        join public.rol_permiso rp on rp.rol_id = r.id
        join public.permisos pe on pe.id = rp.permiso_id
        where p.id = auth.uid()
          and p.activo
          and r.activo
          and pe.activo
          and pe.codigo = p_permiso
          and (
              pe.modulo_id is null
              or exists (
                  select 1
                  from public.rol_modulo rm
                  join public.modulos mo on mo.id = rm.modulo_id
                  where rm.rol_id = r.id
                    and rm.modulo_id = pe.modulo_id
                    and mo.activo
              )
          )
        limit 1
    ), false);
$$;

-- Indica si la operación proviene de un contexto de confianza (service_role,
-- SQL directo o roles administrativos de Supabase), no de un usuario final.
create or replace function public.es_operacion_confiable()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(
        auth.role() is null
        or auth.role() in ('', 'service_role', 'postgres', 'supabase_admin'),
        false
    );
$$;

-- Guarda de autorización para la configuración de RBAC.
--   * service_role, postgres, supabase_admin y SQL directo: permitido.
--   * authenticated: solo si es SuperAdmin activo.
--   * anon y cualquier otro rol: denegado.
create or replace function public.exigir_superadmin()
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
    if public.es_operacion_confiable() then
        return;
    end if;

    if auth.role() = 'authenticated' and public.es_superadmin() then
        return;
    end if;

    raise exception 'Solo un SuperAdmin activo puede administrar roles, permisos y módulos.'
        using errcode = 'insufficient_privilege';
end;
$$;

-- Guarda para catálogos RBAC (modulos, roles, permisos).
create or replace function public.validar_catalogo_rbac()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    perform public.exigir_superadmin();

    if tg_op = 'DELETE' then
        if not public.es_operacion_confiable() and old.es_sistema then
            raise exception 'No se puede eliminar un registro de sistema de la tabla %.', tg_table_name
                using errcode = 'restrict_violation';
        end if;
        return old;
    end if;

    if tg_op = 'UPDATE'
       and not public.es_operacion_confiable()
       and old.es_sistema then
        if new.codigo is distinct from old.codigo then
            raise exception 'No se puede cambiar el código de un registro de sistema.'
                using errcode = 'restrict_violation';
        end if;
        if new.es_sistema is distinct from old.es_sistema then
            raise exception 'No se puede quitar la marca de sistema.'
                using errcode = 'restrict_violation';
        end if;
    end if;

    -- El rol SUPERADMIN no puede desactivarse para evitar un bloqueo total,
    -- ni siquiera desde el backend.
    if tg_op = 'UPDATE'
       and tg_table_name = 'roles'
       and old.codigo = 'SUPERADMIN'
       and new.activo = false then
        raise exception 'El rol SUPERADMIN no puede desactivarse.'
            using errcode = 'restrict_violation';
    end if;

    return new;
end;
$$;

-- Guarda para asignaciones rol-permiso y rol-módulo. Evita que un usuario
-- autenticado se otorgue permisos modificando estas tablas.
create or replace function public.validar_asignacion_rbac()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    perform public.exigir_superadmin();

    if tg_op = 'DELETE' then
        return old;
    end if;

    -- Un permiso de módulo solo puede asignarse a roles con acceso a ese
    -- módulo. Evita configuraciones incoherentes entre rol_modulo y
    -- rol_permiso.
    if tg_op in ('INSERT', 'UPDATE') and tg_table_name = 'rol_permiso' then
        if exists (
            select 1
            from public.permisos pe
            where pe.id = new.permiso_id
              and pe.modulo_id is not null
              and not exists (
                  select 1
                  from public.rol_modulo rm
                  where rm.rol_id = new.rol_id
                    and rm.modulo_id = pe.modulo_id
              )
        ) then
            raise exception 'El rol no tiene acceso al módulo del permiso que se intenta asignar.'
                using errcode = 'restrict_violation';
        end if;
    end if;

    return new;
end;
$$;

-- Guarda de perfiles:
--   * Un usuario puede editar sus datos básicos, pero nunca su rol o estado.
--   * Un usuario no puede cambiar el rol de otro perfil.
--   * Solo SuperAdmin (o service_role) puede crear/eliminar perfiles ajenos.
--   * El identificador y los campos de auditoría son inmutables.
create or replace function public.validar_perfil()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_rol text := auth.role();
    v_uid uuid := auth.uid();
begin
    if public.es_operacion_confiable() then
        -- Procesos de confianza: migraciones, service_role y Edge Functions.
        null;
    elsif v_rol = 'authenticated' then
        if tg_op = 'INSERT' then
            if not public.es_superadmin() then
                raise exception 'Solo un SuperAdmin puede crear perfiles.'
                    using errcode = 'insufficient_privilege';
            end if;
        elsif tg_op = 'DELETE' then
            if old.id = v_uid then
                raise exception 'Un usuario no puede eliminar su propio perfil.'
                    using errcode = 'insufficient_privilege';
            end if;
            if not public.es_superadmin() then
                raise exception 'Solo un SuperAdmin puede eliminar perfiles.'
                    using errcode = 'insufficient_privilege';
            end if;
        elsif tg_op = 'UPDATE' then
            if old.id = v_uid then
                if new.rol_id is distinct from old.rol_id then
                    raise exception 'Un usuario no puede cambiar su propio rol.'
                        using errcode = 'insufficient_privilege';
                end if;
                if new.activo is distinct from old.activo then
                    raise exception 'Un usuario no puede activar ni desactivar su propio perfil.'
                        using errcode = 'insufficient_privilege';
                end if;
            elsif not public.es_superadmin() then
                raise exception 'Solo un SuperAdmin puede modificar otros perfiles.'
                    using errcode = 'insufficient_privilege';
            end if;
        end if;
    else
        raise exception 'Operación no permitida sobre perfiles.'
            using errcode = 'insufficient_privilege';
    end if;

    if tg_op = 'UPDATE' then
        if new.id is distinct from old.id then
            raise exception 'No se puede cambiar el identificador del perfil.'
                using errcode = 'restrict_violation';
        end if;
        if new.creado_en is distinct from old.creado_en
           or new.creado_por is distinct from old.creado_por then
            raise exception 'Los campos de auditoría del perfil no se pueden modificar.'
                using errcode = 'restrict_violation';
        end if;
    end if;

    if tg_op in ('INSERT', 'UPDATE') then
        if not exists (
            select 1
            from public.roles r
            where r.id = new.rol_id
              and r.activo
        ) then
            raise exception 'El rol asignado no existe o está inactivo.'
                using errcode = 'foreign_key_violation';
        end if;
    end if;

    if tg_op = 'DELETE' then
        return old;
    end if;

    return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. Triggers
-- ----------------------------------------------------------------------------
drop trigger if exists trg_modulos_actualizado_en on public.modulos;
create trigger trg_modulos_actualizado_en
    before update on public.modulos
    for each row execute function public.actualizar_marca_tiempo();

drop trigger if exists trg_roles_actualizado_en on public.roles;
create trigger trg_roles_actualizado_en
    before update on public.roles
    for each row execute function public.actualizar_marca_tiempo();

drop trigger if exists trg_permisos_actualizado_en on public.permisos;
create trigger trg_permisos_actualizado_en
    before update on public.permisos
    for each row execute function public.actualizar_marca_tiempo();

drop trigger if exists trg_perfiles_actualizado_en on public.perfiles;
create trigger trg_perfiles_actualizado_en
    before update on public.perfiles
    for each row execute function public.actualizar_marca_tiempo();

drop trigger if exists trg_modulos_validar_rbac on public.modulos;
create trigger trg_modulos_validar_rbac
    before insert or update or delete on public.modulos
    for each row execute function public.validar_catalogo_rbac();

drop trigger if exists trg_roles_validar_rbac on public.roles;
create trigger trg_roles_validar_rbac
    before insert or update or delete on public.roles
    for each row execute function public.validar_catalogo_rbac();

drop trigger if exists trg_permisos_validar_rbac on public.permisos;
create trigger trg_permisos_validar_rbac
    before insert or update or delete on public.permisos
    for each row execute function public.validar_catalogo_rbac();

drop trigger if exists trg_rol_permiso_validar_rbac on public.rol_permiso;
create trigger trg_rol_permiso_validar_rbac
    before insert or update or delete on public.rol_permiso
    for each row execute function public.validar_asignacion_rbac();

drop trigger if exists trg_rol_modulo_validar_rbac on public.rol_modulo;
create trigger trg_rol_modulo_validar_rbac
    before insert or update or delete on public.rol_modulo
    for each row execute function public.validar_asignacion_rbac();

drop trigger if exists trg_perfiles_validar on public.perfiles;
create trigger trg_perfiles_validar
    before insert or update or delete on public.perfiles
    for each row execute function public.validar_perfil();

-- ----------------------------------------------------------------------------
-- 9. Permisos de acceso (RLS se habilita sin políticas; se completará en 014)
-- ----------------------------------------------------------------------------
alter table public.modulos    enable row level security;
alter table public.roles      enable row level security;
alter table public.permisos   enable row level security;
alter table public.rol_permiso enable row level security;
alter table public.rol_modulo  enable row level security;
alter table public.perfiles    enable row level security;

-- El rol anónimo no debe ver ni modificar el modelo de autorización.
revoke all on table public.modulos     from anon;
revoke all on table public.roles       from anon;
revoke all on table public.permisos    from anon;
revoke all on table public.rol_permiso from anon;
revoke all on table public.rol_modulo  from anon;
revoke all on table public.perfiles    from anon;

-- Los usuarios autenticados reciben privilegios de tabla, pero RLS sin
-- políticas los deniega hasta que la migración 014 defina las políticas.
grant select, insert, update, delete on table public.modulos     to authenticated;
grant select, insert, update, delete on table public.roles       to authenticated;
grant select, insert, update, delete on table public.permisos    to authenticated;
grant select, insert, update, delete on table public.rol_permiso to authenticated;
grant select, insert, update, delete on table public.rol_modulo  to authenticated;
grant select, insert, update, delete on table public.perfiles    to authenticated;

grant all on table public.modulos     to service_role;
grant all on table public.roles       to service_role;
grant all on table public.permisos    to service_role;
grant all on table public.rol_permiso to service_role;
grant all on table public.rol_modulo  to service_role;
grant all on table public.perfiles    to service_role;

revoke all on function public.es_superadmin() from public;
revoke all on function public.tiene_permiso(text) from public;
revoke all on function public.exigir_superadmin() from public;

grant execute on function public.es_superadmin() to authenticated, service_role;
grant execute on function public.tiene_permiso(text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 10. Semillas: módulos
-- ----------------------------------------------------------------------------
insert into public.modulos (codigo, nombre, descripcion, orden, es_sistema)
values
    ('FARMACIA', 'Farmacia', 'Módulo de inventario, dispensación y control de Farmacia.', 1, true),
    ('ALMACEN',  'Almacén',  'Módulo de inventario, entradas, salidas y distribución de Almacén.', 2, true)
on conflict (codigo) do nothing;

-- ----------------------------------------------------------------------------
-- 11. Semillas: roles
-- ----------------------------------------------------------------------------
insert into public.roles (codigo, nombre, descripcion, es_sistema)
values
    ('SUPERADMIN', 'SuperAdmin',
     'Administrador general del sistema. Puede acceder a Farmacia y Almacén.', true),
    ('JEFE_FARMACIA', 'Jefe de Farmacia',
     'Responsable de supervisar y administrar el módulo de Farmacia.', true),
    ('JEFE_ALMACEN', 'Jefe de Almacén',
     'Responsable de supervisar y administrar el módulo de Almacén.', true),
    ('TRABAJADOR_FARMACIA', 'Trabajador de Farmacia',
     'Usuario operativo con acceso limitado al módulo de Farmacia.', true),
    ('TRABAJADOR_ALMACEN', 'Trabajador de Almacén',
     'Usuario operativo con acceso limitado al módulo de Almacén.', true)
on conflict (codigo) do nothing;

-- ----------------------------------------------------------------------------
-- 12. Semillas: permisos
-- ----------------------------------------------------------------------------
insert into public.permisos (codigo, nombre, descripcion, modulo_id, es_sistema)
select
    v.codigo,
    v.nombre,
    v.descripcion,
    m.id,
    true
from (values
    -- Permisos globales (sin módulo)
    ('global.usuarios.ver',              'Ver usuarios',                 'Consultar perfiles, roles y estado de usuarios.', null::text),
    ('global.usuarios.crear',            'Crear usuarios',               'Crear identidades y perfiles de usuario.', null::text),
    ('global.usuarios.editar',           'Editar usuarios',              'Editar perfiles y asignar roles.', null::text),
    ('global.usuarios.eliminar',         'Eliminar usuarios',            'Desactivar o eliminar perfiles de usuario.', null::text),
    ('global.catalogos.administrar',     'Administrar catálogos',        'Gestionar catálogos maestros del sistema.', null::text),
    ('global.configuracion.administrar', 'Administrar configuración',    'Modificar la configuración general del sistema.', null::text),
    ('global.bitacora.ver',              'Ver bitácora',                 'Consultar la bitácora de auditoría.', null::text),
    ('global.respaldos.administrar',     'Administrar respaldos',        'Generar y restaurar respaldos de información.', null::text),

    -- Farmacia
    ('farmacia.inventario.ver',          'Ver inventario de Farmacia',   'Consultar inventario detallado y mayor.', 'FARMACIA'),
    ('farmacia.inventario.editar',       'Editar inventario de Farmacia','Ajustar y administrar existencias de Farmacia.', 'FARMACIA'),
    ('farmacia.recepciones.ver',         'Ver recepciones',              'Consultar recepciones de Farmacia.', 'FARMACIA'),
    ('farmacia.recepciones.registrar',   'Registrar recepciones',        'Registrar recepciones de Farmacia.', 'FARMACIA'),
    ('farmacia.recepciones.confirmar',   'Confirmar recepciones',        'Confirmar y cerrar recepciones de Farmacia.', 'FARMACIA'),
    ('farmacia.donaciones.ver',          'Ver donaciones',               'Consultar donaciones de Farmacia.', 'FARMACIA'),
    ('farmacia.donaciones.registrar',    'Registrar donaciones',         'Registrar donaciones de Farmacia.', 'FARMACIA'),
    ('farmacia.transferencias.ver',      'Ver transferencias',           'Consultar transferencias de Farmacia.', 'FARMACIA'),
    ('farmacia.transferencias.registrar','Registrar transferencias',     'Registrar transferencias de Farmacia.', 'FARMACIA'),
    ('farmacia.transferencias.confirmar','Confirmar transferencias',     'Confirmar transferencias de Farmacia.', 'FARMACIA'),
    ('farmacia.tratamientos.ver',        'Ver tratamientos',             'Consultar tratamientos de pacientes.', 'FARMACIA'),
    ('farmacia.tratamientos.gestionar',  'Gestionar tratamientos',       'Crear y actualizar tratamientos de pacientes.', 'FARMACIA'),
    ('farmacia.control_insulina.ver',    'Ver control de insulina',      'Consultar el control de insulina.', 'FARMACIA'),
    ('farmacia.control_insulina.gestionar','Gestionar control de insulina','Registrar y actualizar el control de insulina.', 'FARMACIA'),
    ('farmacia.kardex.ver',              'Ver kardex de Farmacia',       'Consultar el kardex de Farmacia.', 'FARMACIA'),
    ('farmacia.reportes.ver',            'Ver reportes de Farmacia',     'Consultar reportes de Farmacia.', 'FARMACIA'),
    ('farmacia.reportes.exportar',       'Exportar reportes de Farmacia','Exportar reportes de Farmacia.', 'FARMACIA'),

    -- Almacén
    ('almacen.inventario.ver',           'Ver inventario de Almacén',    'Consultar el inventario general de Almacén.', 'ALMACEN'),
    ('almacen.inventario.editar',        'Editar inventario de Almacén', 'Ajustar y administrar existencias de Almacén.', 'ALMACEN'),
    ('almacen.entradas.ver',             'Ver entradas',                 'Consultar entradas y formularios F15.', 'ALMACEN'),
    ('almacen.entradas.registrar',       'Registrar entradas',           'Registrar entradas de Almacén.', 'ALMACEN'),
    ('almacen.entradas.confirmar',       'Confirmar entradas',           'Confirmar y cerrar entradas de Almacén.', 'ALMACEN'),
    ('almacen.salidas.ver',              'Ver salidas',                  'Consultar salidas, despachos y salidas a pacientes.', 'ALMACEN'),
    ('almacen.salidas.registrar',        'Registrar salidas',            'Registrar salidas de Almacén.', 'ALMACEN'),
    ('almacen.salidas.confirmar',        'Confirmar salidas',            'Confirmar y cerrar salidas de Almacén.', 'ALMACEN'),
    ('almacen.pedidos.ver',              'Ver pedidos',                  'Consultar pedidos de Almacén.', 'ALMACEN'),
    ('almacen.pedidos.registrar',        'Registrar pedidos',            'Registrar pedidos de Almacén.', 'ALMACEN'),
    ('almacen.pedidos.aprobar',          'Aprobar pedidos',              'Aprobar pedidos de Almacén.', 'ALMACEN'),
    ('almacen.distribucion.ver',         'Ver distribución',             'Consultar distribución y servicios.', 'ALMACEN'),
    ('almacen.distribucion.gestionar',   'Gestionar distribución',       'Gestionar distribución y servicios.', 'ALMACEN'),
    ('almacen.kardex.ver',               'Ver kardex de Almacén',        'Consultar el kardex de Almacén.', 'ALMACEN'),
    ('almacen.reportes.ver',             'Ver reportes de Almacén',      'Consultar reportes de Almacén.', 'ALMACEN'),
    ('almacen.reportes.exportar',        'Exportar reportes de Almacén', 'Exportar reportes de Almacén.', 'ALMACEN')
) as v(codigo, nombre, descripcion, modulo_codigo)
left join public.modulos m on m.codigo = v.modulo_codigo
on conflict (codigo) do nothing;

-- ----------------------------------------------------------------------------
-- 13. Semillas: módulos por rol
-- ----------------------------------------------------------------------------
insert into public.rol_modulo (rol_id, modulo_id)
select r.id, m.id
from (values
    ('SUPERADMIN',          'FARMACIA'),
    ('SUPERADMIN',          'ALMACEN'),
    ('JEFE_FARMACIA',       'FARMACIA'),
    ('TRABAJADOR_FARMACIA', 'FARMACIA'),
    ('JEFE_ALMACEN',        'ALMACEN'),
    ('TRABAJADOR_ALMACEN',  'ALMACEN')
) as v(rol_codigo, modulo_codigo)
join public.roles r   on r.codigo = v.rol_codigo
join public.modulos m on m.codigo = v.modulo_codigo
on conflict do nothing;

-- ----------------------------------------------------------------------------
-- 14. Semillas: permisos por rol
-- ----------------------------------------------------------------------------

-- SuperAdmin: todos los permisos.
insert into public.rol_permiso (rol_id, permiso_id)
select r.id, p.id
from public.roles r
cross join public.permisos p
where r.codigo = 'SUPERADMIN'
on conflict do nothing;

-- Jefes: todos los permisos de su módulo (administran su módulo).
insert into public.rol_permiso (rol_id, permiso_id)
select r.id, p.id
from public.roles r
join public.permisos p on p.codigo like 'farmacia.%'
where r.codigo = 'JEFE_FARMACIA'
on conflict do nothing;

insert into public.rol_permiso (rol_id, permiso_id)
select r.id, p.id
from public.roles r
join public.permisos p on p.codigo like 'almacen.%'
where r.codigo = 'JEFE_ALMACEN'
on conflict do nothing;

-- Trabajadores: permisos operativos limitados (sin configuración global,
-- sin eliminación y sin aprobación/confirmación administrativa).
insert into public.rol_permiso (rol_id, permiso_id)
select r.id, p.id
from (values
    ('TRABAJADOR_FARMACIA', 'farmacia.inventario.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.recepciones.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.recepciones.registrar'),
    ('TRABAJADOR_FARMACIA', 'farmacia.donaciones.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.donaciones.registrar'),
    ('TRABAJADOR_FARMACIA', 'farmacia.transferencias.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.transferencias.registrar'),
    ('TRABAJADOR_FARMACIA', 'farmacia.tratamientos.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.control_insulina.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.kardex.ver'),
    ('TRABAJADOR_FARMACIA', 'farmacia.reportes.ver'),

    ('TRABAJADOR_ALMACEN', 'almacen.inventario.ver'),
    ('TRABAJADOR_ALMACEN', 'almacen.entradas.ver'),
    ('TRABAJADOR_ALMACEN', 'almacen.entradas.registrar'),
    ('TRABAJADOR_ALMACEN', 'almacen.salidas.ver'),
    ('TRABAJADOR_ALMACEN', 'almacen.salidas.registrar'),
    ('TRABAJADOR_ALMACEN', 'almacen.pedidos.ver'),
    ('TRABAJADOR_ALMACEN', 'almacen.pedidos.registrar'),
    ('TRABAJADOR_ALMACEN', 'almacen.distribucion.ver'),
    ('TRABAJADOR_ALMACEN', 'almacen.kardex.ver'),
    ('TRABAJADOR_ALMACEN', 'almacen.reportes.ver')
) as v(rol_codigo, permiso_codigo)
join public.roles r    on r.codigo = v.rol_codigo
join public.permisos p on p.codigo = v.permiso_codigo
on conflict do nothing;
