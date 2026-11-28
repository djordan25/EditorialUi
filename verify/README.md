# EditorialUI · Visual verification harness

Diffs each Storybook story against the **design spec HTML** — the real source of
truth — so Bundle 1 can be built to match the designs with confidence, not by eye.

Behaviour is gated by Vitest; **looks** are gated here; **token purity** by
stylelint. Together they make "matches the spec exactly" a checkable condition.

## What it does

For every entry in `story-spec-map.mjs`, the runner:
1. Screenshots the Storybook story's root element in isolation (light + dark, and
   driving a real hover/focus/active pseudo-state when the entry asks for one).
2. Screenshots the matching state in the spec HTML (`design_system_v2/components/*.html`).
3. Compares them:
   - dimensions differ by > 2px → **fail** (geometry drift — e.g. a 38px button vs 36px spec),
   - otherwise perceptual-diff the overlap; > 10% differing pixels → **fail**.
4. Writes `verify/__diff__/<tag>.{story,spec,diff}.png` and prints a pass/fail table.

Exit code is non-zero on any failure, so it drops straight into the loop / CI.

## Setup (once)

```bash
# from ClientApp (or wherever package.json lives)
yarn add -D playwright pixelmatch pngjs
npx playwright install chromium

# build a static, deterministic Storybook
yarn build-storybook -o storybook-static
```

Merge `verify/preview.decorators.tsx` into `.storybook/preview.tsx` (gives the
runner the `theme:dark` global it toggles, plus a human toolbar switch).

## Point it at the spec

The oracle is the three spec HTML files. In THIS design project they resolve
automatically (sibling `design_system_v2/`). In the apostlerisk repo, copy them
in and set the path:

```bash
# copy button.html / icon.html / icon-button.html + shared/ into the repo, then:
export SPEC_DIR=/abs/path/to/spec/components
```

(They're self-contained — they only need `shared/tokens.css`, `components.css`,
`fonts.css`, `spec.css` alongside.)

## Run

```bash
# 1. FIRST: confirm the spec state labels the map references actually exist
node verify/visual-verify.mjs --list-spec button
#    → reconcile any mismatches in verify/story-spec-map.mjs

# 2. diff everything, or one component
node verify/visual-verify.mjs
node verify/visual-verify.mjs EdButton
```

Or via the scripts in `verify/package.json` (`yarn verify`, `yarn verify:button`, …).

## Reading a failure

Each ✗ writes three PNGs to `verify/__diff__/`:
- `<tag>.story.png` — what your component renders
- `<tag>.spec.png` — what the design says
- `<tag>.diff.png` — magenta where they disagree

The discrepancy is almost always one of: control **height**, **padding**,
**border-radius**, font **weight/size**, a **color token** (often only visible in
dark), or **focus-ring offset**. Fix the `.module.scss`, `yarn build-storybook`,
re-run. Don't advance to the next component until the table is all ✓.

## Extending to later bundles

Add a `CASES` block per component in `story-spec-map.mjs` and copy this folder
forward. The runner is bundle-agnostic — it only knows story ids and spec states.

## Honest limits

- Perceptual diff has a tolerance (threshold 0.1). A literal 0-pixel match is
  impossible across font anti-aliasing; 0.1 catches token/geometry changes
  without false alarms. Tighten toward 0.03 once a component is green.
- The runner can't invent states it isn't told about — the map must enumerate
  every spec state. Missing entries = unverified states. Cross-check the map
  against `--list-spec` output for each page.
- jsdom can't do any of this; that's why the visual gate is a real browser
  (Playwright) and behaviour stays in Vitest.

## EdAvatar's clip (`avatar-clip.mjs`)

EdAvatar's circle clips what it holds, so a character wider than the circle
never spills out of it. That clip must never cut initials that fit inside the
circle (an accent above a capital, a cedilla below one, a descender, the top
of an emoji, a script's marks). `EdAvatar.test.tsx` reads the stylesheet in
jsdom, which draws nothing, so it can't see a clip made another way
(`contain: paint` on the text, a `clip-path`, a smaller circle). This check
draws.

```bash
npm run build-storybook
node verify/avatar-clip.mjs
```

For each case (44 names at both sizes: accents and marks above and below,
descenders, emoji, a flag, Thai, Lao, Devanagari, Bengali, Gujarati, Tamil,
Sinhala, Tibetan, Burmese, Khmer, Arabic, Hebrew, Greek, Cyrillic, CJK, kana,
Hangul) it renders the avatar in a headless Chromium from the built Storybook
and captures the area around it twice in the same page: as built, then with
its clips turned off (`overflow`, `contain`, `content-visibility`,
`clip-path`, `clip`, the masks, the filters) on the avatar, everything inside it and
everything around it up to the page's body. That is set inline with
`!important`, so no stylesheet rule outranks it, layered or not; the
pseudo-elements of the avatar and everything inside it are emptied by a
stylesheet in a cascade layer named before any other. The two captures must
match pixel for pixel. No stored image is compared, so a font or platform
can't make it fail falsely; where its fonts make initials wider than the
circle, it shows the real clip.

Initials wider than the circle are cut by it, as designed: they stay on one
line and the circle cuts the end of what doesn't fit (since v0.8.2). The cases
known to be that wide on some systems (a family emoji drawn as separate
figures, two emoji, some Burmese and Gujarati names) are reported each run,
with how far their ink reaches past the circle's rounded inside, and not
compared where they are that wide. Any other case whose ink reaches the
circle's edge fails.

Before it trusts a green run it shows it can see a clip: each case must render
at its size (the space inside the circle: 22px for `sm`, 28px for `md`) and
show the initials it is given; each case's initials must draw something; and
in the `WideCharacters` story a character wider than its circle must look
different with the clip off.

- No window opens; it uses the Playwright and pngjs already in `devDependencies`
  and the Chromium Playwright installs (`npx playwright install chromium`).
- Exit code 0 when every check holds, 1 when one fails (the failing cases'
  captures go to `verify/__diff__/avatar-clip/`), 2 when it can't run.
- `STORYBOOK_DIR` points it at another build; `AVATAR_CLIP_SHOTS` at another
  folder for the captures.
- It checks clips, and a pseudo-element drawn over the initials. An element
  added to cover them, part of them painted transparent (`background-clip:
  text` with a transparent fill), a clip on the page's body or html, and a
  change of colour that cuts nothing are not its job (the visual gate above
  covers looks).
- Run in Chromium on one system at a time: another browser, the dark theme and
  other systems' fonts are not covered by a green run here.
