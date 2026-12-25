# Philips Liquid Loader

## ไทย

หน้าจอโหลดแยกจากแผนที่หลัก ไม่ต้องติดตั้งไลบรารี และยังไม่เชื่อมเข้ากับ Blogger

- `หน้าจอโหลด.js` — โมดูลใช้งานจริงแบบ Minify มีคำอธิบายภาษาไทย
- `ตัวอย่าง.html` — จำลองโหลดสำเร็จ 3 วินาที และรอครบ 10 วินาที เปิดจากเครื่องได้เมื่อวางสองไฟล์ไว้ด้วยกัน
- Static Map แบบ Low-poly เต็มพื้นที่ วาดเพียงครั้งเดียว (ภาพในตัวอย่างเป็นแผนที่สมมุติ ไม่ใช่พิกัดจริง)
- สีเขียวมะนาว #c1f200 บนธีมมืด #111111 เผยแผนที่ด้วยม่านอนุภาคต่อเนื่องผืนเดียว ข้อความกึ่งกลางด้านล่างไม่มีพื้นหลัง
- 4 Ease ต่อรอบ 4 วินาที: ล่างซ้าย → บนขวา → ล่างขวา → บนซ้าย → ล่างซ้าย ไม่ต้องเล่นจบรอบเมื่อโหลดสำเร็จ
- สถาปัตยกรรมที่พัฒนาขึ้นเองโดยอ้างอิงผลวิเคราะห์: CPU คำนวณพารามิเตอร์แสง, Packed LUT, WebGL 2.0 และ Two-Pass Rendering (สอง Draw Calls ต่อเฟรม)
- LUT 192 × 416 บนจอกว้าง / 96 × 208 บนมือถือ ใช้ RGBA16F เมื่อรองรับ EXT_color_buffer_float และ framebuffer สมบูรณ์ มิฉะนั้นใช้ RGBA8
- สูงสุด 25 FPS, เริ่มต้น 15 FPS บนพื้นที่กว้างไม่เกิน 600 px; ลดความละเอียดและลงเป็น 15 FPS หากตรวจพบการสะดุดต่อเนื่อง; หยุดวาดเมื่อซ่อนแท็บ
- หาก WebGL ใช้ไม่ได้ จะใช้ฉากนิ่งจาง ๆ กับจุด CSS แทน; ไม่ได้คัดลอก SVG เก่าของ Blogger มา และยังคงไฟล์เดิมทั้งหมดไว้
- โหลดสำเร็จเรียก `finish()` ทันที ไม่มีแอนิเมชันจบ; ครบ 10 วินาทีหยุดและแจ้งให้ลองใหม่ คืนทรัพยากร GPU ทั้งสองกรณี
- ไม่รับประกันว่าการโหลดแผนที่หลักจะเสร็จใน 3 วินาที ผู้เรียกต้องแจ้งว่าโหลดจริงสำเร็จ และแบ่งงานหนักของแผนที่เพื่อไม่บล็อก Main Thread

## การเชื่อมต่อในอนาคต

ให้ container มี position: relative และมีขนาดก่อนเรียกใช้งาน สคริปต์ต้องโหลดพร้อมใช้งานก่อนเริ่มงานหนักของแผนที่

```js
const loader = PhilipsLiquidLoader.mount(container, {
  onRetry: () => location.reload(),
  onTimeout: () => console.warn('โหลดแผนที่นานเกินกำหนด')
});
// เรียกเมื่อแผนที่พร้อมจริง ไม่ใช้ตัวจับเวลา 3 วินาทีในงานจริง
loader.finish();
// หรือยกเลิกเมื่อออกจากหน้า
// loader.destroy();
```

รองรับ `mapSource` เป็น canvas หรือภาพที่โหลดสำเร็จแล้ว เพื่อใช้แผนที่นิ่งของโครงการแทนภาพจำลอง ไม่ควรเรนเดอร์ฉาก 3D ทั้งหมดเพียงเพื่อสร้าง Loader

เปิดตัวอย่างด้วย `?fallback` เพื่อดูการทำงานเมื่อ WebGL ไม่พร้อม หรือ `?software` เพื่อให้ทดสอบบนเบราว์เซอร์ที่ใช้ software rendering ได้ (ไม่ใช้ตัวเลือกนี้ในการเผยแพร่จริง)

## English

Standalone dark-theme map loader. Open the HTML preview beside the minified JavaScript file. The preview map is an original schematic illustration, not geographic data.

- Original two-pass WebGL renderer, CPU-calculated motion parameters and a packed RGBA16F light LUT with RGBA8 fallback.
- Four eased legs per four-second loop; immediate removal on real map readiness; ten-second timeout.
- Lime particle veil reveals a static Low-poly map. No CSS blur or extra library.
- Mobile starts at 15 FPS; desktop capped at 25 FPS. Hidden tabs pause rendering.
- GPU resources are released when finished, timed out or destroyed. Fallback remains usable without WebGL.
- Blogger integration and physical-device benchmarking are not included in this update.
