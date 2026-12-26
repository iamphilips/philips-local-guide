# Philips Local Guide · ฟิลลิปส์ ไกด์ท้องถิ่น

**เชียงแสน · เชียงราย | Chiang Saen · Chiang Rai, Thailand**

[เปิดแผนที่ 3D · Explore the 3D map](https://www.iamphilips.com/p/blog-page_22.html)

## ภาษาไทย

ฟิลลิปส์ ไกด์ท้องถิ่น เป็นแผนที่สามมิติแบบ Low-Poly ที่ชวนสำรวจเชียงแสน ผ่านภูมิประเทศ แม่น้ำโขง สถานที่สำคัญ และกิจกรรมของผู้ฅนในท้องถิ่น

### 1. ระบบทำงานอย่างไร

- **Blogger:** หน้าแผนที่หลัก กล้อง การควบคุม เมนู ภาษา และธีม
- **GitHub:** จัดเก็บโมเดลแลนด์มาร์ก ออฟเจ็กต์ ภูมิประเทศ และกิจกรรมสามมิติ
- **Google Sheets:** ทะเบียนสถานที่ พิกัด ชื่อไทย–อังกฤษ และข้อมูลรีวิวที่ได้รับอนุญาตให้จัดเก็บ
- **Google Apps Script:** เชื่อมข้อมูลกับหน้าแผนที่และจัดการการอัปเดตตามกำหนด

### 2. โครงสร้างไฟล์

- [landmarks/](landmarks/) — โมเดลสถานที่สำคัญและทะเบียน `registry.json`
- [objects/](objects/) — ออฟเจ็กต์ ภูมิประเทศ แม่น้ำ ถนน ต้นไม้ และกิจกรรม แยกตามประเภท
- [core/](core/) — ระบบควบคุมร่วม เช่น แสง เขตควบคุมพื้นที่ และตัวเชื่อมหลัก
- [loading/](loading/) — หน้าจอโหลดและผังเมืองแบบนิ่ง

โมเดลที่มีอยู่: อนุสาวรีย์ช้างงู, วัดพระธาตุจอมกิตติ และวัดจอมแจ้ง

### 3. การเพิ่มแลนด์มาร์ก

1. เพิ่มโมเดลใน `landmarks/` และตรวจพิกัดกับทะเบียนสถานที่
2. เชื่อมโมเดลกับระบบโหลดแลนด์มาร์กตามรูปแบบที่มีอยู่
3. เพิ่ม Geographic ID, ชื่อไทย, ชื่ออังกฤษ และ Google Place ID ในชีตเดิม
4. หากยังไม่ทราบ Google Place ID ให้เรียก `findPlaceId` แล้วตรวจสอบผลก่อนกรอก
5. เรียก `updateNewLandmarks` ใน Apps Script เพื่ออัปเดตข้อมูลใหม่ตามสิทธิ์และโควตาที่ตั้งไว้
6. ตรวจสอบตำแหน่งโมเดลและการแสดงข้อมูลบนแผนที่จริง

### 4. การดูแลออฟเจ็กต์

แก้ที่ไฟล์ชื่อภาษาไทยตามประเภท ไม่จำเป็นต้องแก้โค้ด Blogger ทั้งหน้าเมื่อปรับออฟเจ็กต์

**การเชื่อมต่อ:** หน้า Blogger เรียก [core/ตัวเชื่อมหลัก.js](core/ตัวเชื่อมหลัก.js) ผ่าน jsDelivr การแก้ไฟล์บน GitHub อาจใช้เวลารอแคช CDN และเบราว์เซอร์อัปเดต ไม่ต้องแก้ Blogger หากเส้นทางไฟล์และ API เดิมไม่เปลี่ยน

### 5. ภูมิประเทศและหน้าจอโหลด

- แม่น้ำคำต่อออกนอกแผนที่และเชื่อมแม่น้ำโขง โดยป้องกันเส้นทางวกกลับ
- ตลิ่งเกลี่ยระดับเฉพาะแนวริมแม่น้ำ ต้นไม้ตรวจระดับพื้นผิวจริงก่อนวาง
- ภูเขาและแนวป่าระยะไกลเป็นฉากประกอบแบบ Low-Poly ใช้เมชเดิมและหมอกของฉาก ไม่ใช่ข้อมูลความสูงจริงนอกพื้นที่แผนที่
- หน้าจอโหลดใช้ผังเมืองนิ่ง แสงเขียวมะนาว คำนวณ 15 Hz พร้อม Interpolation แสดงผลสูงสุด 25 FPS และลดลงตามอุปกรณ์ วนจนแผนที่พร้อมแล้วคืนทรัพยากร GPU
- ระบบแสงใช้ Shared Glow Texture, InstancedMesh และ PointLight Pool ร่วมกัน ไม่เพิ่มฟิลเตอร์หรือ Render Loop สำหรับงานเหล่านี้

### 6. แนวทางพัฒนา

- รักษาสไตล์ Low-Poly ภาพรวม และตำแหน่งแลนด์มาร์กเดิม
- ลดภาระการเรนเดอร์ โดยใช้ระบบควบคุมเฟรมเรทเดิมที่มีเป้าหมายสูงสุด 25 FPS
- รองรับคอมพิวเตอร์ แท็บเล็ต และมือถือ
- ไม่เก็บ API Key ใน GitHub หรือโค้ดสาธารณะ
- ใช้ข้อมูลและรีวิวภายใต้สิทธิ์และข้อกำหนดของผู้ให้บริการ

โครงการยังอยู่ในช่วงทดสอบเบต้า การทำงานจริงขึ้นอยู่กับอุปกรณ์และการเชื่อมต่อของผู้ใช้งาน

---

## English

Philips Local Guide is an interactive low-poly 3D map of Chiang Saen, featuring local landscapes, the Mekong River, cultural landmarks and everyday activities.

### 1. How the system works

- **Blogger:** Main map, camera, controls, menus, languages and themes.
- **GitHub:** 3D landmark models, map objects, terrain and activities.
- **Google Sheets:** Place registry, coordinates, Thai and English names, and review data permitted to be stored.
- **Google Apps Script:** Data integration and scheduled updates.

### 2. Repository structure

- [landmarks/](landmarks/) — Landmark models and `registry.json`.
- [objects/](objects/) — Map objects, terrain, rivers, roads, vegetation and activities.
- [core/](core/) — Shared controllers for lighting, exclusion zones and module integration.
- [loading/](loading/) — Loading screen and static city map.

Existing models: Chang Ngu Monument, Wat Phra That Chom Kitti and Wat Chom Chaeng.

### 3. Adding a landmark

1. Add the model under `landmarks/` and verify its coordinates.
2. Connect it through the existing landmark-loading system.
3. Add its Geographic ID, Thai name, English name and Google Place ID to the existing spreadsheet.
4. If the Place ID is unknown, run `findPlaceId` and verify the result before entering it.
5. Run `updateNewLandmarks` in Apps Script to update new data within the configured permissions and quotas.
6. Check the model position and information on the live map.

### 4. Maintaining objects

Edit the corresponding Thai-named source file when updating an object instead of rewriting the entire Blogger page.

**Integration:** Blogger imports [core/ตัวเชื่อมหลัก.js](core/ตัวเชื่อมหลัก.js) through jsDelivr. Changes may take time to appear because of CDN and browser caching. No Blogger edit is needed when the existing paths and API are unchanged.

### 5. Terrain and loading screen

- The Kham River extends beyond the map and connects to the Mekong without looping back.
- Riverbanks are graded locally; vegetation checks the actual terrain surface before placement.
- Distant low-poly hills and forest are decorative scenery using shared meshes and scene fog, not surveyed elevation data beyond the map.
- The loader uses a static city layout and lime-green light, with 15 Hz simulation, interpolation and adaptive rendering up to 25 FPS. It loops until the map is ready, then releases GPU resources.
- Lighting shares glow textures, instanced meshes and a point-light pool. No additional filters or render loops are used for these changes.

### 6. Development guidelines

- Preserve the existing low-poly style and landmark positions.
- Keep rendering lightweight with the existing adaptive frame-rate target of up to 25 FPS.
- Support desktop, tablet and mobile.
- Keep API keys out of GitHub and public source code.
- Follow applicable data and review provider requirements.

The project remains in beta testing. Actual performance depends on the device and connection.

---

## รายการไฟล์ · Object files

| ไฟล์หลัก / Source file | หน้าที่ / Purpose |
| --- | --- |
| `ตัวเชื่อมหลัก.js` | เชื่อมโมดูลทั้งหมด / Module entry point |
| `พิกัดภูมิศาสตร์.js` | พิกัดและโครงข่าย / Geographic coordinates and networks |
| `ข้อมูลแผนที่.js` | ข้อมูลแผนที่ / Map data |
| `ภูมิประเทศ.js` | พื้นดินและตลิ่ง / Terrain and banks |
| `ภูเขาและป่าระยะไกล.js` | ฉากภูเขาและแนวป่า / Distant hills and forest |
| `ต้นไม้และพืชพรรณ.js` | ต้นไม้ พุ่มไม้ ก้อนหิน / Vegetation and rocks |
| `แม่น้ำ.js` | แม่น้ำและผิวน้ำ / Rivers and water |
| `ถนน.js` | ถนนและวงเวียน / Roads and roundabouts |
| `โครงข่ายถนน.js` | การคำนวณโครงข่าย / Road network cache |
| `สะพาน.js` | สะพานและทางเชื่อม / Bridges and connections |
| `พื้นที่เกษตรกรรม.js` | แปลงเกษตร / Agricultural fields |
| `อาคารและบ่อน้ำ.js` | อาคารและแหล่งน้ำ / Buildings and ponds |
| `เรือและท่าเรือ.js` | โมเดลเรือและท่าเรือ / Boats and piers |
| `เรือข้ามฟาก.js` | การเดินเรือข้ามฟาก / Ferry activities |
| `เรือบรรทุกสินค้า.js` | การเดินเรือสินค้า / Cargo ships |
| `เครื่องร่อน.js` | เครื่องร่อนและเส้นทางบิน / Gliders and flight paths |
| `กิจกรรมยามค่ำคืน.js` | พลุและโคมลอย / Fireworks and lanterns |
| `กองไฟ.js` | กองไฟและกิจกรรมรอบกองไฟ / Campfires |
| `กิจกรรมในแผนที่.js` | คิวกิจกรรมและการเปลี่ยนฉาก / World activity management |
| `ก้อนเมฆ.js` | เมฆบางตามมุมกล้อง จำลอง 15 Hz / Angle-gated clouds, 15 Hz simulation |
| `ระบบโหลดแลนด์มาร์ก.js` | โหลดโมเดลสถานที่ / Landmark loader |
| `core/ระบบแสง.js` | ระบบแสงส่วนกลาง / Shared lighting |
| `core/เขตควบคุมพื้นที่.js` | เขตเว้นพื้นที่ / Exclusion zones |
| `loading/หน้าจอโหลด.js` | หน้าจอโหลดและผังเมืองนิ่ง / Loader and static city map |

---

ข้อมูลแผนที่ / Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

© ฟิลลิปส์ ไกด์ท้องถิ่น · Philips Local Guide

[www.iamphilips.com](https://www.iamphilips.com/)

