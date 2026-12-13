# NIGHTBITE — Blinkit & Zepto Quick-Commerce Theme Research & Analysis

**Research Date:** 2026-12-13  
**Purpose:** Replace the previous dark charcoal/orange theme with a daylight-first, conversion-focused quick-commerce design system modeled on documented **Blinkit** and **Zepto** UX patterns, while preserving original NIGHTBITE branding, WCAG 2.2 AA contrast, and zero dark patterns.

---

## 1. Comparative Research Findings

| Dimension | Blinkit Pattern | Zepto Pattern | Optimal NIGHTBITE Decision |
|---|---|---|---|
| **Canvas & Surface** | Pure `#FFFFFF` canvas with `#F4F6F8` / `#F3F4F6` product trays so colorful snack packaging pops naturally | `#FFFFFF` canvas with `#F4F5F7` soft grey card separation and subtle `#E5E7EB` hairlines | **Pure `#FFFFFF` page canvas** + **`#F4F6FB` / `#F3F4F8` image trays** + **`#E2E8F0` hairlines**. Zero dark-mode bloat. |
| **Primary Brand & CTA** | **Sunny Yellow (`#F8CB46`)** brand headers/banners + **Forest Green (`#0C831F`)** `ADD` / Checkout / Cart actions (`4.97:1` contrast with white text) | **Deep Plum (`#3C006B`)** cafe/vertical headers + **Vibrant Coral-Red (`#FF3269` / `#D11126`)** urgency badges | **Hybrid Optimal System:** **Blinkit Forest Green (`#0C831F`)** for all primary commerce CTAs (`ADD`, `- 1 +`, `My Cart`, `Checkout`) + **Quick-Commerce Yellow (`#F8CB46` with `#181818` ink)** for brand mark & speed banners + **Deep Plum (`#4C1D95` / `#F5F3FF`)** strictly for the **Fresh Canteen Meals** vertical (like *Zepto Cafe*). |
| **Vertical Intent Switcher** | Unified grocery search + quick reorder row | Top vertical tabs (*All*, *Cafe*, *Super Saver*) | **Top Quick-Commerce Filter Pills** (`All Cravings`, `15-Min Snacks`, `Fresh Canteen`, `Under ₹50`) directly above catalog shelves. |
| **Product Card Anatomy** | Square neutral tray → `⏱ 10 MINS` pill → 2-line title → pack weight → bold `₹Price` + MRP left, green outlined `ADD` morphing to solid green `− 1 +` right | Same atomic card structure + top-left discount badge (`15% OFF`) | Adopt exact **atomic card layout**: square `#F4F6FB` tray, top-left genuine 30d-prior discount pill (`#0C831F`), `⏱ 15 MINS` badge, 2-line title, pack size, bold `₹Price` left + green outlined `ADD` (`bg-[#F0FDF4] border-[#0C831F] text-[#0C831F]`) morphing into solid `#0C831F` `− 1 +` stepper right. |
| **Cart Drawer & Upsells** | Persistent bottom bar + clean bill breakdown | Slide-over cart drawer with **delivery threshold progress bar** + horizontal **"Before You Checkout"** quick-add snack strip | Implement **honest threshold progress bar** + **horizontal 1-tap snack upsell strip** inside the Cart Drawer, while strictly forbidding Zepto/Blinkit dark patterns (no pre-checked tips, no hidden surge/handling fees). |

---

## 2. WCAG 2.2 AA Contrast Verification
- `#181818` on `#FFFFFF`: **17.7:1** (AAA)
- `#181818` on `#F8CB46` (Speed Yellow): **12.1:1** (AAA)
- `#FFFFFF` on `#0C831F` (Action Green): **4.97:1** (AA)
- `#0C831F` on `#F0FDF4` (ADD button light fill): **4.75:1** (AA)
- `#4B5563` (Secondary text) on `#FFFFFF`: **7.5:1** (AAA)
- `#4C1D95` (Canteen Plum) on `#F5F3FF`: **9.4:1** (AAA)
