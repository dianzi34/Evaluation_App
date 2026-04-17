-- ============================================================
-- Production DB Reset Script
-- Target state:
--   - External judges only (student accounts removed)
--   - Pool accounts: judge01-60@showcase.local (60 accounts)
--   - Posters: 30 posters, ID 1-30, odd=research / even=discovery_seeds
--   - event_settings: confirmed=15, target=5, initial_tasks=NULL, phase2=NULL
--   - assignments / evaluations / gap_pool all cleared
-- ============================================================

BEGIN;

-- 1. Clear all transactional tables
TRUNCATE TABLE assignments, evaluations, gap_pool CASCADE;
TRUNCATE TABLE bpc_evaluations CASCADE;

-- 2. Remove student judges
DELETE FROM users WHERE judge_type::text = 'student';

-- 3. Remove legacy accounts (livesim_ext_*, ExternalJudge@gmail.com)
DELETE FROM users WHERE email LIKE 'livesim_ext_%';
DELETE FROM users WHERE email ILIKE 'ExternalJudge%@gmail.com';

-- 4. Keep only posters 1-30
DELETE FROM posters WHERE id > 30;

-- 5. Ensure all posters have external_slots = 5
UPDATE posters SET external_slots = 5;

-- 6. Reset event_settings
UPDATE event_settings SET
    confirmed_external         = 15,
    target_external_per_poster = 5,
    initial_tasks_external     = NULL,
    initial_tasks_student      = NULL,
    max_load_external          = NULL,
    max_load_student           = NULL,
    phase2_triggered_at        = NULL
WHERE id = 1;

-- 7. Reset all pool judge accounts to available
UPDATE users SET
    account_status         = 'available',
    is_available_for_event = false,
    judge_presence_status  = NULL,
    checkin_at             = NULL,
    checkin_phone          = NULL,
    token_version          = 0
WHERE email LIKE '%showcase.local';

COMMIT;

-- ============================================================
-- Verification
-- ============================================================
SELECT 'judges' as check_item,
       judge_type::text as detail,
       COUNT(*)::text as value
FROM users WHERE role = 'judge' GROUP BY judge_type
UNION ALL
SELECT 'pool_accounts', '', COUNT(*)::text FROM users WHERE email LIKE '%showcase.local'
UNION ALL
SELECT 'posters', MIN(id)::text || '-' || MAX(id)::text, COUNT(*)::text FROM posters
UNION ALL
SELECT 'event_settings',
       'confirmed=' || confirmed_external ||
       ' target='   || target_external_per_poster ||
       ' phase2='   || COALESCE(phase2_triggered_at::text, 'NULL'),
       'initial_tasks=' || COALESCE(initial_tasks_external::text, 'NULL')
FROM event_settings WHERE id = 1
UNION ALL
SELECT 'assignments', '', COUNT(*)::text FROM assignments
UNION ALL
SELECT 'evaluations', '', COUNT(*)::text FROM evaluations;
