# Security

Please report security problems privately through [GitHub's private vulnerability reporting](https://github.com/Vibhurevadi18/pitch-cards/security/advisories/new), not in a public issue. Include the steps to reproduce it.

## Known limits

- There is no game server. Coins and cards live in the player's browser and can be edited there. With the optional login the save is also kept on Supabase, where row-level security limits each player to their own row.
- Online matches trust the host's browser to run the rules fairly.
- A room is protected only by its four-letter code. If a direct connection fails, messages pass through a public relay, so a room should never carry anything private. The game sends only names and moves.
- The Content-Security-Policy allows `unsafe-eval` because Spotify's embed script needs it.
