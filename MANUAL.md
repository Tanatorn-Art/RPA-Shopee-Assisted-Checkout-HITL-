# คู่มือการใช้งานฉบับละเอียด — Shopee Assisted Checkout (HITL) MVP

คู่มือนี้ครอบคลุมการติดตั้ง การตั้งค่า การทดสอบแบบ Dry-Run การใช้งานจริงร่วมกับระบบ **Human-in-the-Loop (HITL)** และการแก้ไขปัญหาเบื้องต้น

---

## 1. แนวคิดและขอบเขตของระบบ

โปรแกรมนี้เป็น **ผู้ช่วยเร่งความเร็วในการกดสั่งซื้อ (Assisted Checkout)** ไม่ใช่บอทที่พยายามหลบเลี่ยงระบบป้องกันของ Shopee:
- **Session Reuse:** ใช้โปรไฟล์เบราว์เซอร์จริง (`./chrome-profile`) ที่คุณล็อกอินค้างไว้ ไม่มีการเก็บรหัสผ่าน, OTP, PIN หรือข้อมูลบัตรเครดิต
- **Human-in-the-Loop (HITL):** หากพบหน้ายืนยันตัวตน (CAPTCHA / Slider / Puzzle / Security Check) ระบบจะ **หยุดคำสั่งอัตโนมัติทั้งหมดทันที** ดึงหน้าต่างเบราว์เซอร์มาด้านหน้า ส่งเสียง/แจ้งเตือนบน Desktop และรอให้คุณยืนยันด้วยตนเอง
- **Safety First:** มีระบบ **Price Guard** ป้องกันซื้อเกินราคาที่ตั้งไว้, **Dry-Run Mode** สำหรับซ้อมกดโดยไม่สั่งซื้อจริง และปุ่มหยุดฉุกเฉิน **`Escape`**

---

## 2. การเตรียมเครื่องและติดตั้ง

### 2.1 สิ่งที่ต้องมี
- **Node.js** เวอร์ชัน 20 ขึ้นไป (ตรวจสอบด้วยคำสั่ง `node -v`)
- **Google Chrome** หรือ **Microsoft Edge** (หรือใช้ Chromium ที่มากับ Playwright)

### 2.2 ขั้นตอนติดตั้ง
เปิด Terminal ในโฟลเดอร์โปรเจกต์ `RPA-Shopee-Assisted-Checkout-HITL-` แล้วรัน:

```bash
npm install
```

> **หมายเหตุ:** ค่าเริ่มต้นใน Config ตั้ง `"channel": "chrome"` ไว้เพื่อเปิด Google Chrome ที่มีอยู่ในเครื่อง
> - หากต้องการใช้ Microsoft Edge ให้เปลี่ยน `"channel": "msedge"`
> - หากเครื่องไม่มี Chrome/Edge และต้องการใช้ Chromium ของ Playwright ให้รัน `npx playwright install chromium` แล้วเปลี่ยน `"channel": "chromium"`

---

## 3. การตั้งค่าไฟล์ `config/target.config.json`

เปิดไฟล์ [config/target.config.json](file:///c:/Users/Administrator/Documents/GitHub/RPA-Shopee-Assisted-Checkout-HITL-/config/target.config.json) และปรับค่าตามรายละเอียดด้านล่าง

### 3.1 หมวด `browser` (ตั้งค่าเบราว์เซอร์)
```json
"browser": {
  "userDataDir": "./chrome-profile",
  "headless": false,
  "channel": "chrome",
  "viewport": {
    "width": 1280,
    "height": 800
  }
}
```
- `userDataDir`: โฟลเดอร์เก็บข้อมูล Session/Cookie ของเบราว์เซอร์ (ควรใช้ค่าเดิมเพื่อไม่ต้องล็อกอินใหม่)
- `headless`: **ต้องตั้งเป็น `false`** เพื่อให้คุณมองเห็นหน้าจอและแก้หน้ายืนยันตัวตนได้
- `channel`: `"chrome"` | `"msedge"` | `"chromium"`
- `viewport`: ขนาดหน้าต่างเบราว์เซอร์ (กว้าง × สูง)

### 3.2 หมวด `product` (สินค้าเป้าหมาย)
```json
"product": {
  "url": "https://shopee.co.th/example-product-i.123456.789012",
  "variants": ["สีดำ", "256GB"],
  "quantity": 1
}
```
- `url`: ลิงก์หน้าสินค้า Shopee แบบเต็ม (ต้องขึ้นต้นด้วย `http://` หรือ `https://`)
- `variants`: ลำดับชื่อตัวเลือกสินค้าที่ต้องการกด (เช่น สี, ขนาด, ความจุ) **ต้องตรงกับข้อความบนปุ่มในหน้าเว็บ** ระบบจะไล่กดตามลำดับใน Array (หากสินค้าไม่มีตัวเลือก ให้ใส่ `[]`)
- `quantity`: จำนวนชิ้นที่ต้องการซื้อ (ต้องเป็นจำนวนเต็มบวกตั้งแต่ `1` ขึ้นไป)

### 3.3 หมวด `schedule` (การตั้งเวลาทำงานอัตโนมัติ)
```json
"schedule": {
  "enabled": false,
  "targetTime": "2026-12-25T12:00:00.000+07:00",
  "preRefreshOffsetMs": 300,
  "ntpServer": "pool.ntp.org"
}
```
- `enabled`:
  - `false`: โหมดกดเริ่มเอง — ระบบจะเปิดหน้าสินค้ารอไว้ แล้วรอให้คุณกดปุ่ม **`F8`** เพื่อเริ่ม
  - `true`: โหมดตั้งเวลา — ระบบจะซิงค์เวลากับ NTP และรีโหลดหน้าสินค้าอัตโนมัติเมื่อถึงเวลาเป้าหมาย
- `targetTime`: เวลาเป้าหมายในรูปแบบ ISO 8601 พร้อม Timezone `+07:00` (เวลาไทย)
- `preRefreshOffsetMs`: เวลาก่อนถึง `targetTime` ที่จะสั่งรีโหลดหน้า (หน่วยมิลลิวินาที เช่น `300` คือรีโหลดก่อนเวลาจริง 0.3 วินาที)
- `ntpServer`: เซิร์ฟเวอร์ซิงค์เวลา (ค่าเริ่มต้น `pool.ntp.org` หาก UDP ถูกบล็อก ระบบจะสลับไปอ่านเวลาจาก HTTP Header ของ `https://shopee.co.th` ให้อัตโนมัติ)

### 3.4 หมวด `checkout` (การชำระเงินและคุมราคา)
```json
"checkout": {
  "maxPriceLimit": 15900,
  "applyPlatformVoucher": true,
  "applyShopVoucher": false,
  "paymentMethod": "QR PromptPay"
}
```
- `maxPriceLimit`: **เพดานราคาสุทธิสูงสุด (บาท)** ก่อนกดสั่งซื้อ ระบบจะอ่านยอดรวมสุทธิในหน้า Checkout มาเทียบ หากสูงกว่าค่านี้แม้แต่ 1 บาท ระบบจะ **Abort ทันที** (`ERR_PRICE_EXCEEDED`)
- `applyPlatformVoucher` / `applyShopVoucher`: เปิด/ปิดการลองกดปุ่มเลือกโค้ดส่วนลดในหน้า Checkout (ในเวอร์ชัน MVP เป็นแบบ best-effort)
- `paymentMethod`: ชื่อช่องทางชำระเงินที่ต้องการเลือก (เช่น `"QR PromptPay"`, `"ShopeePay"`)

### 3.5 หมวด `humanInTheLoop` (การแจ้งเตือนและปุ่มลัด)
```json
"humanInTheLoop": {
  "enableSoundAlert": true,
  "enableDesktopNotification": true,
  "bringWindowToFront": true,
  "resumeStabilityWaitMs": 600,
  "hotkeys": {
    "start": "F8",
    "manualResume": "F9",
    "emergencyStop": "Escape"
  }
}
```
- `enableSoundAlert`: เปิดเสียงแจ้งเตือนเมื่อพบหน้ายืนยันตัวตน หรือเมื่อถึงหน้าชำระเงิน
- `enableDesktopNotification`: แสดง Balloon Notification บน Windows เมื่อต้องการความช่วยเหลือจากผู้ใช้
- `bringWindowToFront`: ดึงหน้าต่างเบราว์เซอร์ขึ้นมาด้านหน้าสุดอัตโนมัติ
- `resumeStabilityWaitMs`: ระยะเวลารอความนิ่งหลังหน้ายืนยันตัวตนหายไป (มิลลิวินาที) ก่อนกลับมาทำงานต่ออัตโนมัติ
- `hotkeys`: ปุ่มลัดควบคุมการทำงาน (ดูหัวข้อที่ 5)

### 3.6 หมวด `safety` (โหมดปลอดภัยและการลองใหม่)
```json
"safety": {
  "dryRun": true,
  "screenshotOnError": true,
  "maxRetryPerStep": 3,
  "actionTimeoutMs": 5000
}
```
- `dryRun`:
  - `true` **(แนะนำสำหรับทดสอบ):** ทำงานทุกขั้นตอนจนถึงหน้า Checkout เลือกช่องทางชำระเงิน ตรวจ Price Guard และ **ไฮไลต์ปุ่ม "สั่งสินค้า" ด้วยกรอบสีเขียวโดยไม่กดจริง**
  - `false` **(ใช้งานจริง):** กดปุ่ม **"สั่งสินค้า"** และส่งมอบหน้าชำระเงิน (เช่น QR PromptPay) ให้คุณสแกนจ่าย
- `screenshotOnError`: บันทึกภาพหน้าจอลงโฟลเดอร์ `logs/` อัตโนมัติเมื่อเกิดข้อผิดพลาด
- `maxRetryPerStep`: จำนวนครั้งที่ลองใหม่เมื่อเจอ Error ที่กู้คืนได้ (เช่น `ERR_OUT_OF_STOCK` ชั่วคราว)
- `actionTimeoutMs`: เวลารอสูงสุดต่อ 1 ขั้นตอน (มิลลิวินาที)

---

## 4. ขั้นตอนการใช้งานจริง (Step-by-Step)

### ขั้นตอนที่ 1: ล็อกอิน Shopee ครั้งแรก (Session Setup)
1. ตั้งค่า `"dryRun": true` และ `"schedule.enabled": false`
2. รันคำสั่ง:
   ```bash
   npm start
   ```
3. หากยังไม่เคยล็อกอินในโฟลเดอร์ `./chrome-profile` ระบบจะแจ้ง `ERR_NOT_LOGGED_IN` หรือเปิดหน้าล็อกอินขึ้นมา
4. ให้คุณ **ล็อกอินบัญชี Shopee ในหน้าต่างเบราว์เซอร์นั้นด้วยตนเอง** (รวมถึงตั้งค่าที่อยู่จัดส่งให้เรียบร้อย) แล้วปิดโปรแกรม (`Ctrl+C` หรือ `Escape`)
5. รอบถัดไปที่รัน `npm start` ระบบจะจำ Session การล็อกอินไว้ให้ทันที

### ขั้นตอนที่ 2: ทดสอบ Dry-Run ก่อนรอบจริง
1. ใส่ URL สินค้าทดสอบและราคา `maxPriceLimit` ให้ถูกต้องใน `config/target.config.json`
2. รัน `npm start`
3. เมื่อระบบเข้าสู่สถานะ `WAIT_FOR_TRIGGER` ให้กด **`F8`** (ใน Terminal หรือในหน้าต่างเบราว์เซอร์)
4. ตรวจสอบว่า:
   - ระบบเลือก Variant และจำนวนได้ถูกต้อง
   - กด "ซื้อสินค้า" แล้วเข้าหน้า Checkout ได้
   - เลือกวิธีชำระเงินถูกต้อง
   - **หยุดหน้าปุ่ม "สั่งสินค้า" พร้อมกรอบสีเขียว** และ Log แสดง `[DRY-RUN] Stopped before clicking Place Order`

### ขั้นตอนที่ 3: การใช้งานรอบ Flash Sale (โหมดตั้งเวลา)
1. ตั้ง `"schedule.enabled": true` และกำหนด `"targetTime"` ให้ตรงเวลาเปิดขาย (เช่น `"2026-12-25T12:00:00.000+07:00"`)
2. ตรวจสอบ `"dryRun": false` เมื่อพร้อมสั่งซื้อจริง และ **ตรวจสอบ `maxPriceLimit` ให้แน่ใจว่าไม่เกินงบ**
3. รัน `npm start` **ล่วงหน้า 3–5 นาที** เพื่อให้ระบบ:
   - ซิงค์เวลา NTP
   - เปิดหน้าสินค้ารอไว้
   - ตรวจสอบสถานะการล็อกอินให้พร้อม
4. เมื่อถึงเวลา `targetTime - preRefreshOffsetMs` ระบบจะรีโหลดหน้าสินค้าและเริ่มกดซื้ออัตโนมัติ
5. เมื่อถึงหน้าชำระเงิน ระบบจะส่งเสียงเตือนและแสดงสถานะ `PAYMENT_HANDOFF` ให้คุณชำระเงินด้วยตนเอง

---

## 5. ปุ่มลัด (Hotkeys) และกลไก Human-in-the-Loop

| ปุ่มลัด | หน้าที่ | ใช้เมื่อไหร่ |
| :--- | :--- | :--- |
| **`F8`** | **Start** | เริ่มขั้นตอนซื้อทันทีเมื่อ `schedule.enabled: false` (กดได้ทั้งใน Terminal และหน้าต่างเบราว์เซอร์) |
| **`F9`** | **Manual Resume** | สั่งให้ระบบกลับมาทำงานต่อทันทีหลังคุณแก้ CAPTCHA เสร็จ (กรณี Auto-Resume ไม่ทำงาน) |
| **`Escape`** | **Emergency Stop** | **หยุดฉุกเฉินทันที** ยกเลิกการทำงานทุกอย่างและเข้าสู่สถานะ `ABORTED` |

### เมื่อระบบเข้าสู่ `PAUSED_HUMAN_CHECK`
1. ระบบจะหยุดคลิก/พิมพ์/รีเฟรชทั้งหมดเพื่อไม่แย่งเมาส์คุณ
2. หน้าต่างเบราว์เซอร์จะถูกดึงขึ้นมาด้านหน้า พร้อมเสียงเตือนและ Notification
3. **ให้คุณแก้ CAPTCHA / Slider ด้วยตนเอง**
4. เมื่อแก้เสร็จ:
   - โดยปกติระบบจะรอความนิ่งตาม `resumeStabilityWaitMs` (600 ms) แล้วเข้าสู่ `CONTEXT_RECOVERY` เพื่อตรวจว่าตอนนี้อยู่หน้าไหน (`Product`, `Cart`, `Checkout`, หรือ `Payment`) แล้วเดินหน้าต่ออัตโนมัติ
   - หากระบบไม่เดินต่อ ให้กด **`F9`** เพื่อสั่ง Resume ด้วยตนเอง

---

## 6. การอ่าน Log และรหัสข้อผิดพลาด (Troubleshooting)

ทุกการรันจะบันทึก Log แบบ JSON Lines (`.jsonl`) พร้อมเวลาละเอียดระดับมิลลิวินาทีไว้ที่โฟลเดอร์ `logs/` (เช่น `logs/run-2026-12-23T...jsonl`) และหากเกิด Error จะมีภาพหน้าจอ `.png` บันทึกไว้ในโฟลเดอร์เดียวกัน

| Error Code | สาเหตุ | วิธีแก้ไข |
| :--- | :--- | :--- |
| `ERR_CONFIG_INVALID` | รูปแบบไฟล์ `target.config.json` ไม่ถูกต้อง | ตรวจสอบ JSON syntax, URL, `quantity >= 1`, `maxPriceLimit > 0` |
| `ERR_NOT_LOGGED_IN` | ยังไม่ได้ล็อกอินใน Browser Profile | ล็อกอินบัญชี Shopee ในหน้าต่างที่เปิดจาก `./chrome-profile` แล้วรันใหม่ |
| `ERR_VARIANT_NOT_FOUND` | หาปุ่มตัวเลือกสินค้าไม่เจอ | ตรวจชื่อใน `product.variants` ให้ตรงกับข้อความบนหน้าเว็บ Shopee ทุกตัวอักษร |
| `ERR_OUT_OF_STOCK` | สินค้าหรือตัวเลือกที่ตั้งไว้หมดสต็อก | รอเติมสต็อกหรือเปลี่ยนตัวเลือกสินค้า |
| `ERR_PRICE_EXCEEDED` | ราคาสุทธิในหน้า Checkout สูงกว่า `maxPriceLimit` | ระบบป้องกันการซื้อราคาเต็มให้แล้ว ตรวจสอบราคาสินค้าหรือปรับ `maxPriceLimit` |
| `ERR_PAYMENT_METHOD_UNAVAILABLE` | ไม่พบหรือเลือกช่องทางชำระเงินไม่ได้ | ตรวจสอบชื่อ `checkout.paymentMethod` ให้ตรงกับหน้า Checkout |
| `ERR_ABORTED_BY_USER` | ผู้ใช้กด `Escape` หรือ `Ctrl+C` | ปกติ (เป็นการหยุดโดยผู้ใช้) |

### หาก Shopee อัปเดตหน้าเว็บแล้วกดปุ่มไม่ติด
Selector ทั้งหมดถูกรวมไว้ในไฟล์เดียวที่ [src/selectors/shopee.selectors.ts](file:///c:/Users/Administrator/Documents/GitHub/RPA-Shopee-Assisted-Checkout-HITL-/src/selectors/shopee.selectors.ts) คุณสามารถเปิดดูภาพหน้าจอใน `logs/` แล้วปรับข้อความ/Role ในไฟล์นี้ได้ทันทีโดยไม่ต้องแก้ Logic ส่วนอื่น

---

## 7. เช็กลิสต์ก่อนใช้งานจริง (Pre-Flight Checklist)

- [ ] ล็อกอิน Shopee ใน `./chrome-profile` และตั้งค่าที่อยู่จัดส่งเริ่มต้นแล้ว
- [ ] ทดสอบ `"dryRun": true` ผ่านครบตั้งแต่หน้าสินค้าจนหยุดหน้าปุ่ม "สั่งสินค้า"
- [ ] ทดสอบ Price Guard โดยลองตั้ง `maxPriceLimit` ให้ต่ำกว่าราคาจริง เพื่อยืนยันว่าระบบขึ้น `ERR_PRICE_EXCEEDED`
- [ ] ทดสอบกด **`Escape`** เพื่อยืนยันว่าระบบหยุดทันที
- [ ] ตรวจสอบ Log ตอนเริ่มโปรแกรมว่า NTP Sync ทำงานปกติ (ได้ `source: ntp` หรือ `http`)
- [ ] รัน `npm run typecheck` และ `npm test` ผ่านทั้งหมดก่อนแก้ไขหรือปรับแต่งโค้ด
