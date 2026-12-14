# NUMEROLOGY_CALCULATION_RULES.md — Deterministic Pythagorean Engine

Implemented in `backend/app/services/numerology_engine.py` (**zero LLM/Gemini math**).

## 1. Vietnamese Diacritics Normalization
1. Replace `đ` / `Đ` → `D`.
2. Apply Unicode `NFD` decomposition and strip combining marks (`Mn`).
3. Uppercase and retain ASCII `A–Z` words only.
   - Example: `"Nguyễn Minh Thuận"` → `"NGUYEN MINH THUAN"`.

## 2. Pythagorean Letter Mapping
`1: A,J,S` | `2: B,K,T` | `3: C,L,U` | `4: D,M,V` | `5: E,N,W` | `6: F,O,X` | `7: G,P,Y` | `8: H,Q,Z` | `9: I,R`

## 3. Master Numbers & Reduction
- Iterative digit sum stops when result is `1..9` OR a Master Number (`11`, `22`, `33`).
- Vowel rule: `A, E, I, O, U` are vowels; `Y` is treated as a vowel when not immediately adjacent to `A, E, I, O, U` in the same word.

## 4. Computed Indicators
- **Life Path Number**: reduce Day, Month, and Year separately (preserving 11/22/33), sum, then reduce.
- **Expression / Destiny Number**: sum reduced word values of all letters.
- **Soul Urge Number**: sum reduced word values of vowels.
- **Personality Number**: sum reduced word values of consonants.
- **Personal Year Number**: reduce Day + Month + Target Year.
- **Birth Date Chart**: 3×3 Pythagorean grid counts of digits `1..9` from `DDMMYYYY`, present & missing numbers.

## 5. Privacy & Consent in Chat
- Requires explicit `consent_granted: true` and user-provided `full_name` + `birth_date` (never auto-reads profile/journal data).
- Supports privacy deletion (`DELETE /api/v1/consultation-chat/rooms/{id}/numerology/reports/{report_id}`) which redacts personal birth data in DB and chat payload.
- Always attaches entertainment/self-reflection disclaimer (not a mental health diagnostic tool).
