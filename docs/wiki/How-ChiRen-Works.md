# How ChiRen Works

Most kana apps drill isolated characters in **gojūon row order** (`か き く け こ`). That teaches chart position instead of instant word recognition — learners often guess answers from the first glyph alone and freeze when they encounter real Japanese text.

ChiRen enforces **five non-negotiable pedagogy rules**, verified automatically by randomized `pkg/verify` property tests and a 600-state BFS model checker in `core/verify_tests.blood`.

---

## 1. The Five Non-Negotiable Rules

1. **Never gojūon row order.** Unlock order, drill prompts, the Word Bank (`All | Hira | Kata | Weak | Phrases`), and the Archimedean spiral **Constellation** never group kana by row.
2. **Never a single-kana quiz.** A lone kana appears *only* inside the ungraded `KanaMeet` warm-up immediately after unlocking it, paired with 3 real words showing it in initial, medial, and final positions.
3. **Real words from Lesson 1.** You begin with a 5-kana non-gojūon Hiragana seed (`あ・い・か・し・た`), unlocking **23 real Japanese words** immediately.
4. **Defeat guessing.** Every multiple-choice distractor is a real readable word sharing the target's starting kana and differing in the middle or end. Options shuffle, 5 Japanese fonts rotate, and `"None of these"` appears once your readable pool reaches 18+ words.
5. **100% local-first neural audio.** Two pre-generated VOICEVOX voices (`VOICEVOX:春日部つむぎ` and `VOICEVOX:玄野武宏`) ship as static 48 kbps mono MP3s with OS/browser TTS fallback. No API keys or backend required.

---

## 2. Yield-Based Unlocking & Spiral Constellation

Each time you're ready for a new kana, ChiRen scores every locked unit whose prerequisites are met:

- **Unlock yield** — how many new real words become readable the moment you unlock that kana.
- **Clash penalty** — strongly avoids picking a kana that is visually confusable with recent unlocks (`+1000` / `+100`), in the same gojūon row as the last 4 unlocks (`+20`), or sharing the same vowel column (`+5`).
- **Lookahead** — picks the lowest-clash candidate among the top 3 yield winners (`PAYOFF_MIN = 4`).
- **Zero-word safety** — ultra-rare Katakana yōon with zero standalone everyday loanwords (`リョ`, `ピャ`) are kept in the unit table for completeness but never picked as drill unlock targets.

### Pacing & Empirical Bayes Fluency

- At most **3 unlocks per day**, spaced **12 hours** apart, and only when at most **2** units are still in the `Learning` state.
- A unit graduates from `Learning` → `Fluent` using an empirical Bayes Beta lower-bound estimate (`confidence = 0.8`, accuracy threshold `0.70`, `≥ 2.5` effective reads), across `min(avail_words, 8)` distinct words and `min(avail_pos, 2)` word positions, at pace `≤ 1.5×` your median ms/mora — never on the same day it was unlocked.
- Days roll over at **4:00 AM local time** (configured automatically from your device timezone).

### Katakana Interleaving

You can enable the Katakana seed (`イ・カ・ス・ト・ー`, **+13 real words**) anytime from **Practice** or **Map**, or wait until you unlock 20 Hiragana kana. Once both scripts are active, unlocks interleave **2 Hiragana per 1 Katakana** so foreign loanword reading develops naturally alongside native words.

---

## 3. Curriculum Depth (Clean-Room MIT)

| Category | Count | Details |
| --- | ---: | --- |
| Kana & combo units | **234** | Hiragana & Katakana bases, dakuten, handakuten, sokuon (`っ`/`ッ`), chōonpu (`ー`), standard yōon, plus modern Katakana combos (`ティ`, `ディ`, `デュ`, `シェ`, `ジェ`, `チェ`, `ウィ`, `ウォ`, `ウェ`, `ファ–フォ`, `ヴァ–ヴォ`, `トゥ`/`ドゥ`, `ツァ–ツォ`, `フュ`, `テュ`, `クァ–クォ`, `グァ`, `ヴ`) |
| Hiragana words | **1,123** | 2–7 mora (including everyday compounds, rendaku `ぢ`/`づ`, long vowels) |
| Katakana words | **852** | 2–10 mora (modern loanwords & compounds across tech, food, travel, work) |
| Bridging phrases | **60** | 4–8 mora natural 2–3 word phrases (`45` Hiragana + `15` mixed Hira+Kata), including `を` particle notes |

Every entry is clean-room authored standard Japanese — no proprietary dictionary dumps or Kanjium/JMdict data are bundled.

---

## 4. Spiral Reinforcement & Progressive Word-Length Scaling

When a new kana unlocks, ChiRen doesn't leave it buried behind high-frequency old words:

- **Spiral cluster:** `start_session` reserves up to **4 non-review slots** for words combining **previously learned kana + the newest unlocked kana**, preferring unseen words first and spreading across `Start` / `Middle` / `End` positions.
- **Progressive length scaling:** As your unlocked and fluent counts rise, word selection applies a soft priority bonus (`+120` in-band, `+40` within ±1 mora) without ever hiding rare words or starving distractors:
  - **Early** (`< 15` unlocked or `< 10` fluent): **2–3 mora**
  - **Mid** (`< 30` unlocked or `< 22` fluent): **3–5 mora**
  - **Advanced** (`30+` unlocked and `22+` fluent): **5–8+ mora**
- **Long-word safety:** Words with `7+` mora skip `KanaBuild` (tile trays cap at `9` tiles) and route to `AudioPick` or `SpeakCheck`.

---

## 5. Bridging Phrases (`PhraseBridge`)

Once you unlock **12+ Hiragana kana**, readable phrases appear under **Words → Phrases** (tap to hear, inspect gloss/kanji, and see particle notes like `"を marks the object (pronounced o)"`). Once you unlock **15+ Hiragana kana**, sessions append **1 ungraded closing `PhraseBridge` card** — letting you read real 2–3 word phrases without affecting your FSRS review deck or attempt history.

---

## 6. Same-Start Distractors & 5 Rotating Fonts

- **Real same-start distractors** share `units[0]` with the target and are weighted by length closeness, shared endings, visual confusables, voicing twins, sokuon, and long-vowel differences.
- **5 rotating Japanese fonts** prevent overfitting to one typeface: `Noto Sans JP`, `Noto Serif JP`, `Klee One`, `Zen Maru Gothic`, and `Yomogi`.
- **FSRS-6 scheduling** uses the published 21-parameter memory model with at most one graded review per card per 4:00 AM local day.
