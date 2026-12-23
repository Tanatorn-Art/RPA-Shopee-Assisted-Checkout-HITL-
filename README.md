# Shopee Assisted Checkout (Human-in-the-Loop) — MVP

MVP implementation of the **Human-in-the-Loop (HITL) Assisted Checkout** workflow using **TypeScript + Node.js + Playwright**.

> 📖 **คู่มือการใช้งานฉบับละเอียด (ภาษาไทย):** ดูได้ที่ [MANUAL.md](./MANUAL.md)

## Features Included in MVP
- **Persistent Browser Profile (`src/core/browser.ts`):** Reuses your real Chrome/Chromium session so you stay logged in.
- **Finite State Machine (`src/core/stateMachine.ts`):** Deterministic states (`PRE_WARM` → `WAIT_FOR_TRIGGER` → `SELECT_AND_BUY` → `CHECKOUT_PREP` → `PLACE_ORDER` → `PAYMENT_HANDOFF`).
- **HITL Pause, Alert & Auto-Resume (`src/detectors/humanCheck.ts`):** Detects verification/CAPTCHA pages or overlays, freezes all automation, brings the browser window to front, plays an alert sound + desktop notification, and resumes via stability wait or `F9`.
- **Context Recovery (`src/core/contextRecover.ts`):** Classifies the current page after verification and jumps to the right FSM state.
- **Price Guard & Dry-Run (`src/actions/checkoutActions.ts`, `src/actions/paymentActions.ts`):** Aborts immediately with `ERR_PRICE_EXCEEDED` if the total exceeds `maxPriceLimit`, and stops before clicking **สั่งสินค้า (Place Order)** when `dryRun: true`.
- **NTP Time Sync (`src/utils/timeSync.ts`):** Syncs clock offset via NTP (`pool.ntp.org`) with HTTPS Date header fallback.
- **Hotkeys (`src/utils/hotkeys.ts`):** `F8` Start, `F9` Manual Resume, `Escape` Emergency Stop.
- **JSONL Telemetry & Error Screenshots (`src/utils/logger.ts`):** Logs millisecond timestamps to `logs/`.

## Setup & Usage

1. Install dependencies (already done if `node_modules/` exists):
   ```bash
   npm install
   ```
   *(If you don't have Google Chrome installed and want to use Playwright's bundled Chromium, run `npx playwright install chromium` and set `"channel": "chromium"` in `config/target.config.json`.)*

2. Edit `config/target.config.json`:
   - Set `product.url`, `product.variants`, and `checkout.maxPriceLimit`.
   - Keep `"dryRun": true` for testing!

3. Run in MVP mode:
   ```bash
   npm start
   ```
   - On first run, if not logged in, log in to Shopee in the opened browser window and restart.
   - When `schedule.enabled` is `false`, press **`F8`** in the terminal or browser window to trigger checkout.
   - Press **`Escape`** anytime for Emergency Stop.

4. Run unit tests & typecheck:
   ```bash
   npm run typecheck
   npm test
   ```
