-- The watchlist row shows both figures it was added at — "added 214K ·
-- $0.000214" — and the delta since. Only the mcap was stored.
--
-- The delta is computed from price, not mcap, for the same reason P&L is:
-- price stays honest if supply ever changes. Mcap is what gets displayed.

alter table watchlist add column if not exists added_price numeric;
