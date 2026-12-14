# TAROT_78_CARDS_VALIDATION.md — Complete Rider-Waite-Smith Deck

- **Deck Structure** (`backend/app/services/tarot_deck_78.py`):
  - Total cards: **78** (verified by `test_tarot_78_deck_completeness`).
  - Major Arcana: **22** (`0 The Fool` → `21 The World`).
  - Minor Arcana: **56** (**4 suits** `WANDS`, `CUPS`, `SWORDS`, `PENTACLES` × **14 ranks** `Ace`..`Ten`, `Page`, `Knight`, `Queen`, `King`).
  - Unique `code` count: **78/78**. Every card has `image_key`, `keywords`, `upright_meaning`, and `reversed_meaning`.
- **Artwork Licensing**: Self-rendered Calm Wellness SVG card deck (`TarotCardSvg.tsx`) based on the 1909 Public Domain Rider-Waite-Smith structure — zero unverified scraped third-party images.
- **Anti-Tampering & Persistence**:
  - Draws run exclusively on the backend via Python `secrets.SystemRandom()`.
  - Unique constraints `(spread_id, position_index)` and `(spread_id, card_code)` guarantee zero duplicate cards in a spread.
  - Once `status` becomes `REVEALED`, subsequent draw calls return the exact immutable persisted cards; Reader interpretation updates only `interpretation` without mutating drawn cards.
