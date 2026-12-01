-- Sample AI-call history (seeded so the cost trends have something to show) is flagged, never mixed silently.
alter table ai_calls add column if not exists is_sample boolean not null default false;
