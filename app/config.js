/* Huguenot OS configuration.
   Leave both values empty for demo mode (data stays in each browser).
   To share data across the team, create a Supabase project, run supabase/schema.sql,
   then paste the project URL and the anon (public) key here. The anon key is safe to
   publish: row-level security only lets signed-in team members read or write. */
window.HHOS_CONFIG = {
  supabaseUrl: 'https://hqqizsarsphtdzjtvggk.supabase.co',
  supabaseAnonKey: 'sb_publishable_iBiiER9BzKbprnRAAXhKsQ_dbnv88qO',
  // Story points on tasks. Off: hidden everywhere and progress counts tasks. Data is kept.
  storyPoints: false,
  // Sprints (agile time-boxes) on projects. Off: boards show every open task, no Sprints tab or sprint field. Data is kept.
  sprints: false,
  // Teams and the My team dashboard. Off while the company is small: projects (owner, members, dashboard) cover it. Data is kept.
  teams: false,
};
