# Quillara Design System — "Archival Intelligence"

The visual identity of Quillara. The goal is a **serious research-intelligence
platform**: scholarly, trustworthy, premium — *not* a generic AI SaaS template.
Avoid violet/cyan AI gradients, neon accents, and cool blue-grey neutrals.

Direction: **deep pine green + antique gold + warm parchment/ink neutrals**, with
a literary serif for display type. The name is _Quill_ara — lean into ink, the
quill, and the citation-graph motif.

---

## Palette

**Pine** — primary brand (replaces violet)

| 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|----|-----|-----|-----|-----|-----|-----|-----|-----|-----|-----|
| `#EDF4EF` | `#D2E5D9` | `#A6C9B4` | `#74A98D` | `#4A8768` | `#2E6A4D` | `#225740` | `#1B4332` | `#143026` | `#0D211A` | `#07130D` |

Signature: **`#1B4332`** (pine-700).

**Antique Gold** — accent, used sparingly for emphasis/links/active states

| 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 |
|----|-----|-----|-----|-----|-----|-----|-----|-----|-----|
| `#FBF7EA` | `#F5EBC8` | `#EAD592` | `#DBBE5C` | `#CDAA3D` | `#B98F2E` | `#9A7324` | `#6F521C` | `#4F3A15` | `#33260E` |

Signature: **`#B98F2E`** (gold-500).

**Stone** — warm neutral (replaces slate; the single highest-impact change)

| 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950 |
|----|-----|-----|-----|-----|-----|-----|-----|-----|-----|-----|
| `#FAF8F3` | `#F2EDE4` | `#E6DCCD` | `#D3C6B2` | `#B3A691` | `#8A7E6B` | `#6A6051` | `#4C463A` | `#332F28` | `#221F1A` | `#15120E` |

**Status** (warm-tuned): success `#4C9A6E`/`#2F7D52`, warning `#C9962F`,
danger `#C25A45` (terracotta)/`#B23A2E`, info `#5E8BA0`.

---

## Semantic tokens (source of truth)

Defined as space-separated RGB channels in `Frontend/src/index.css`
(`:root` = light/parchment, `.dark` = warm ink, **dark is the default**) and
mapped to Tailwind colours in `Frontend/tailwind.config.js`.

| Token | Tailwind class | Light | Dark |
|-------|----------------|-------|------|
| Background | `bg-bg` | `#FAF7F1` | `#14120E` |
| Elevated (nav/sidebar) | `bg-surface-elevated` | `#FFFFFF` | `#1C1A14` |
| Surface (cards) | `bg-surface` | `#FFFDF8` | `#211E17` |
| Surface hover | `bg-surface-hover` | `#F4EFE6` | `#2A261D` |
| Border | `border-border` | `#E5DCCC` | `#322D23` |
| Border strong | `border-border-strong` | `#D3C6B2` | `#45402F` |
| Text | `text-fg` | `#211E19` | `#ECE6D8` |
| Text muted | `text-fg-muted` | `#5C5447` | `#A99F8B` |
| Text subtle | `text-fg-subtle` | `#8A7F6C` | `#756B59` |
| Primary | `bg-primary` / `text-primary` | `#1B4332` | `#2E6A4D` |
| Primary text-on | `text-primary-fg` | `#F7F3EA` | `#F4F0E6` |
| Accent | `bg-accent` / `text-accent` | `#936B1E` | `#C8A24A` |
| Accent text-on | `text-accent-fg` | `#FFFDF5` | `#1A1710` |

Alpha works: `bg-surface/60`, `border-border/50`, etc.

---

## Typography

| Role | Family | Tailwind |
|------|--------|----------|
| Display / headings | **Fraunces** (literary serif) | `font-display` / `font-serif` |
| UI / body | **Inter** | `font-sans` |
| Citations / metadata / code | **IBM Plex Mono** | `font-mono` |

Loaded via Google Fonts in `Frontend/index.html`. The serif headings are the
biggest "not-generic" signal — use Fraunces for page titles, hero, and card
headers; never set body copy in serif.

---

## Component rules

- **Buttons** — `primary`: `bg-primary text-primary-fg shadow-warm-sm`, focus
  `ring-accent`. `secondary`: `bg-surface border border-border hover:bg-surface-hover`.
  `accent` (gold): reserve for the single highest-value CTA per screen. No violet
  glow shadows.
- **Cards** — `bg-surface border border-border rounded-xl shadow-warm`. Featured
  cards get a 1px **gold top hairline**. Optional `bg-grain`.
- **Chat bubbles** — user: subtle `bg-pine-800/40 text-fg`; assistant:
  `bg-surface border-l-2 border-accent` (the gold rule = "sourced/scholarly").
  Citations in `font-mono text-fg-subtle`. No blue user bubbles.
- **Sidebar / nav** — `bg-surface-elevated`; active item = 3px gold left indicator
  + `bg-pine-900/30`; logo is a Fraunces wordmark with a quill glyph.
- **Headers** — title in `font-display text-fg`, subtitle `text-fg-muted`, single
  `border-b border-border` hairline. No gradient text.
- **Shadows** — always warm (`shadow-warm*`), never cold black/blue.

---

## Mood & illustration

- **Mood:** *a serious research desk at night* — warm ink, focused, archival,
  expensive. Calm confidence, zero neon.
- **Hero:** warm-ink canvas + faint dotted grid + `bg-grain`; Fraunces headline in
  cream with one **gold italic** emphasis word; recoloured citation-graph visual
  (cream/pine nodes, gold edges).
- **Brand mark:** quill/feather + ink-drop + citation-graph edges.
- **Icons:** Lucide at **1.5px stroke**, colour via `currentColor` (inherits
  `fg-muted`), active = `accent`. Single-weight line illustrations in pine + gold.

---

## Rules going forward (do / don't)

- **Do** use semantic tokens (`bg-surface`, `text-fg`, `bg-primary`, `text-accent`,
  `border-border`) for all new UI.
- **Do** use `font-display` (Fraunces) for headings, `font-mono` for citations.
- **Do** use `shadow-warm*` and gold accents sparingly for emphasis.
- **Don't** introduce violet/purple, cyan, or cool slate greys.
- **Don't** add multi-stop AI gradients (e.g. `from-violet-400 to-cyan-400`) or
  neon glows.
- **Don't** hardcode new raw hex; extend the tokens here instead.

> Migration note: existing `slate-*`, `violet-*`, and `cyan-*` classes are
> remapped to Stone/Pine/Gold in `tailwind.config.js`, so legacy components inherit
> the new identity automatically. New code should still use the semantic tokens.
