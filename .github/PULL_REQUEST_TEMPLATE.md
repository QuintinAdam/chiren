## Summary

<!-- Briefly describe what changed and why. -->

## Type of Change

- [ ] Bug fix
- [ ] Feature / UX enhancement
- [ ] Clean-room lexicon / bridging phrase addition
- [ ] Audio pack / tooling update
- [ ] Documentation / Wiki / Guide update
- [ ] Blood toolchain / build / CI update

## Pedagogy & Safety Checklist

- [ ] No gojūon row ordering introduced in unlock order, drills, word lists, or maps
- [ ] No single-kana quiz introduced (single kana only inside `KanaMeet`)
- [ ] Any new vocabulary is 100% clean-room (no Kanjium/JMdict/proprietary dictionary data)
- [ ] No backend, tracking, analytics, or personal paths introduced
- [ ] VOICEVOX speaker credits preserved (`VOICEVOX:春日部つむぎ · VOICEVOX:玄野武宏`)
- [ ] If targeting a Blood version other than pre-alpha `v0.0.28`, called out clearly above

## Verification

- [ ] `blood check && blood lint && blood test` passed (`0` errors, `0` lint findings)
- [ ] `./scripts/build-web.sh` succeeded (`0` WASM imports)
- [ ] `node --check web/app.js web/audio-compare.js web/sw.js web/host/host.js` passed (if JS changed)
- [ ] Bumped `CACHE_VERSION` in `web/sw.js` (if web assets changed)
- [ ] Updated `docs/guide/index.html` / `docs/wiki/` / `README.md` (if user-facing)
- [ ] Screenshots attached (for UI changes)
