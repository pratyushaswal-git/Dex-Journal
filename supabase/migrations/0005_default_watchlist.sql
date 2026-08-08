-- A default watchlist, so nothing is ever homeless.
--
-- Before this, an entry added with no list selected — or added from the log
-- screen's "Add to watchlist instead", which has no notion of an active list —
-- had list_id null and lived only under the All chip. That is a state the user
-- never chose. Every coin now lands somewhere by default.
--
-- is_default is a column rather than a magic name so the list can be renamed
-- without losing its role, and so the interface can refuse to delete it: with
-- no default, new entries would have nowhere to go again.

alter table watchlist_lists
  add column if not exists is_default boolean not null default false;

-- Exactly one default among live lists.
create unique index if not exists watchlist_lists_default_idx
  on watchlist_lists (is_default)
  where is_default and deleted_at is null;

insert into watchlist_lists (name, is_default)
select 'Watching', true
where not exists (
  select 1 from watchlist_lists where is_default and deleted_at is null
);

-- Adopt everything that was ungrouped.
update watchlist
set list_id = (
  select id from watchlist_lists where is_default and deleted_at is null limit 1
)
where list_id is null and deleted_at is null;
