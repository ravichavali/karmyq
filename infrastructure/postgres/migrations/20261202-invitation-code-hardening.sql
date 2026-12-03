-- Sprint 148 / BUG-111. One statement is atomic under deploy and CI replay alike.
-- No file-level transaction wrapper: apply-migrations.sh owns the ledger transaction.
DO $migration$
DECLARE
    v_pattern CONSTANT text := '^KARMYQ-[A-Z0-9]+-[0-9]{4}-([A-Z0-9]{4}|[A-F0-9]{32})$';
    v_owner oid;
    v_acl aclitem[];
    v_default_acl aclitem[];
    v_count integer;
    v_attribute smallint;
    v_check record;
    v_original_state text;
BEGIN
    IF EXISTS (SELECT 1 FROM auth.user_invitations WHERE invitation_code !~ v_pattern) THEN
        RAISE EXCEPTION 'S148_INVITATION_GUARD:E_ROWS';
    END IF;

    SELECT p.proowner, p.proacl INTO v_owner, v_acl
    FROM pg_catalog.pg_proc p
    WHERE p.oid = pg_catalog.to_regprocedure('auth.generate_invitation_code(text,integer)');
    IF FOUND THEN
        IF v_owner <> (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = current_user) THEN
            RAISE EXCEPTION 'S148_INVITATION_GUARD:E_OWNER';
        END IF;
        v_default_acl := pg_catalog.acldefault('f', v_owner);
        v_acl := coalesce(v_acl, v_default_acl);
        IF NOT (v_acl @> v_default_acl AND v_default_acl @> v_acl) THEN
            RAISE EXCEPTION 'S148_INVITATION_GUARD:E_ACL';
        END IF;
    END IF;

    -- Positional callers are unchanged. DROP handles legacy argument names without CASCADE.
    DROP FUNCTION IF EXISTS auth.generate_invitation_code(text, integer);
    EXECUTE $definition$
        CREATE FUNCTION auth.generate_invitation_code(
            p_inviter_name text,
            p_year integer DEFAULT EXTRACT(YEAR FROM NOW())::integer
        ) RETURNS text LANGUAGE plpgsql AS $body$
        BEGIN
            RETURN format('KARMYQ-%s-%s-%s',
                coalesce(nullif(upper(regexp_replace(p_inviter_name, '[^A-Za-z0-9]', '', 'g')), ''), 'MEMBER'),
                p_year,
                upper(replace(pg_catalog.gen_random_uuid()::text, '-', ''))
            );
        END;
        $body$
    $definition$;

    ALTER TABLE auth.user_invitations DROP CONSTRAINT IF EXISTS invitation_code_format;
    ALTER TABLE auth.user_invitations ADD CONSTRAINT invitation_code_format
        CHECK (invitation_code ~ '^KARMYQ-[A-Z0-9]+-[0-9]{4}-([A-Z0-9]{4}|[A-F0-9]{32})$');

    SELECT count(*) INTO v_count FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'auth' AND p.proname = 'generate_invitation_code';
    IF v_count <> 1 THEN RAISE EXCEPTION 'S148_INVITATION_GUARD:E_ROUTINE_COUNT'; END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_catalog.pg_proc p
        WHERE p.oid = pg_catalog.to_regprocedure('auth.generate_invitation_code(text,integer)')
          AND p.prokind = 'f' AND p.prorettype = 'text'::regtype
    ) THEN RAISE EXCEPTION 'S148_INVITATION_GUARD:E_ROUTINE_SIGNATURE'; END IF;

    -- CREATE inherits today's default privileges, which may differ from the old routine's ACL.
    SELECT p.proowner, p.proacl INTO STRICT v_owner, v_acl
    FROM pg_catalog.pg_proc p
    WHERE p.oid = pg_catalog.to_regprocedure('auth.generate_invitation_code(text,integer)');
    IF v_owner <> (SELECT oid FROM pg_catalog.pg_roles WHERE rolname = current_user) THEN
        RAISE EXCEPTION 'S148_INVITATION_GUARD:E_OWNER';
    END IF;
    v_default_acl := pg_catalog.acldefault('f', v_owner);
    v_acl := coalesce(v_acl, v_default_acl);
    IF NOT (v_acl @> v_default_acl AND v_default_acl @> v_acl) THEN
        RAISE EXCEPTION 'S148_INVITATION_GUARD:E_ACL';
    END IF;

    SELECT attnum INTO STRICT v_attribute FROM pg_catalog.pg_attribute
    WHERE attrelid = 'auth.user_invitations'::regclass AND attname = 'invitation_code' AND NOT attisdropped;
    SELECT count(*) INTO v_count FROM pg_catalog.pg_constraint
    WHERE conrelid = 'auth.user_invitations'::regclass AND contype = 'c' AND v_attribute = ANY(conkey);
    IF v_count <> 1 THEN RAISE EXCEPTION 'S148_INVITATION_GUARD:E_CHECK_COUNT'; END IF;
    SELECT conname, convalidated, conkey, pg_catalog.pg_get_constraintdef(oid) AS definition INTO STRICT v_check
    FROM pg_catalog.pg_constraint
    WHERE conrelid = 'auth.user_invitations'::regclass AND contype = 'c' AND v_attribute = ANY(conkey);
    IF v_check.conname <> 'invitation_code_format' OR NOT v_check.convalidated
       OR v_check.conkey <> ARRAY[v_attribute]::smallint[]
       OR v_check.definition <> format('CHECK ((invitation_code ~ %L::text))', v_pattern) THEN
        RAISE EXCEPTION 'S148_INVITATION_GUARD:E_CHECK_DEFINITION';
    END IF;
EXCEPTION WHEN OTHERS THEN
    -- CI's redundancy allowlist must never swallow a real DDL/guard failure.
    GET STACKED DIAGNOSTICS v_original_state = RETURNED_SQLSTATE;
    IF SQLERRM ~ '^S148_INVITATION_GUARD:E_(ROWS|ROUTINE_COUNT|ROUTINE_SIGNATURE|OWNER|ACL|CHECK_COUNT|CHECK_DEFINITION)$' THEN
        RAISE;
    END IF;
    RAISE EXCEPTION USING MESSAGE = 'S148_INVITATION_GUARD:E_DDL', DETAIL = 'SQLSTATE=' || v_original_state;
END;
$migration$;
