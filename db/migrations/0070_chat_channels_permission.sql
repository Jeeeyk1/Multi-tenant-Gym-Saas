-- Migration : 0070_chat_channels_permission
-- Description: chat.channels.manage lets Owner and Staff create, edit and archive community channels and approve or
--              decline join requests. Trainers keep chat.manage (moderating messages in every channel) but don't
--              manage channels, the same split as leaderboard.review and leaderboard.manage.
--              Same matrix as db/seeds/002_permissions.sql and 003_role_permissions.sql; change them together.
-- Applied by : db/scripts/apply-migrations.ts

INSERT INTO permissions (key, description, module) VALUES
  ('chat.channels.manage', 'Create and edit community channels, approve join requests', 'Chat')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.key = 'chat.channels.manage'
WHERE r.name IN ('OWNER', 'STAFF')
ON CONFLICT (role_id, permission_id) DO NOTHING;
