-- Expand Device Link's command allowlist for the opt-in desktop companion.
alter table public.ej_link_commands
  drop constraint if exists ej_link_commands_command_type_check;
alter table public.ej_link_commands
  add constraint ej_link_commands_command_type_check
  check (command_type = any (array[
    'open_url','show_notification','ping','launch_app','system_info'
  ]::text[]));
