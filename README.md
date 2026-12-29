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

### 7. ระบบผู้ฅนและภาษาส่วนกลาง

**ทุกกิจกรรมใหม่ต้องเรียกใช้ผู้ฅนจากส่วนกลางเท่านั้น ห้ามสร้างโมเดลฅนเองหรือคัดลอกโค้ดสร้างฅนจากกิจกรรมอื่น** ถ้าขาดท่าทาง บทบาท หรือวิธีสนทนา ให้เพิ่มความสามารถที่ส่วนกลางก่อน แล้วจึงเชื่อมกิจกรรม

เรือและท่าเรือ ตลาด กองไฟ เครื่องร่อนและร่มบินใช้โมดูลกลางทั้งสองผ่านการนำเข้าแบบ ES Modules ในสาขานี้ การเผยแพร่บน Blogger ต้องตรวจสอบรหัสคอมมิตที่อ้างอิงแยกต่างหาก

| ส่วนรับผิดชอบ | ขอบเขต |
| --- | --- |
| `core/ระบบผู้คน.js` | ใช้ผู้โดยสารเรือเป็นต้นแบบ Low-poly ร่วม ดูแลสรีระ ท่าทาง การเดิน การถือของ การซื้อขาย การกิน การจองและคืนทรัพยากร |
| `core/ระบบภาษา.js` | ใช้กลไกสนทนาเดิมของกองไฟร่วมกัน จัดคิวพูด ฟัง และจบบทสนทนา แยกจากปุ่มสลับภาษาไทย–อังกฤษของหน้าเว็บ |
| ไฟล์กิจกรรม | ระบุบทบาท ตำแหน่ง จุดยึด เส้นทาง เวลา และข้อจำกัด เช่น นักบินต้องจับสายบังคับ แม่ค้าต้องวางตะกร้าที่หัวเรือก่อนนั่ง |

สร้างพูลด้วย `humans()` ครั้งเดียว สร้างสถานะด้วย `agent()` เปิดใช้งานด้วย `activate()` แล้วเรียก `think()` จากลูปเดิม ส่งท่านั่งและการยกมือแยกกันผ่าน `put()` เมื่อจบกิจกรรมให้ยกเลิกการจอง จบบทสนทนา และคืนตัวละครกับสิ่งของเข้า Pool

#### Adaptive Human Intelligence

| ตำแหน่ง | อัตราตัดสินใจเป้าหมาย | ช่วงห่าง | งานที่ทำ |
| --- | ---: | ---: | --- |
| ใกล้ | 10 Hz | 100 ms | ตอบสนองต่อผู้ฅนและสิ่งรอบตัว |
| กลาง | 5 Hz | 200 ms | ตรวจเป้าหมายและปฏิสัมพันธ์ที่ยังดำเนินอยู่ |
| ไกล | 2 Hz | 500 ms | ติดตามเฉพาะพฤติกรรมสำคัญ |
| นอกกล้อง | 0.5 Hz | 2,000 ms | ตรวจสถานะจำเป็นและการหมดอายุของการจอง |

- ใช้เวลาจำลองจากลูปเดิม แยกการตัดสินใจจาก FPS และการเคลื่อนที่ กระจายเวลาครบรอบตามรหัสตัวละคร จำกัดงานชดเชยเมื่อเฟรมช้า และอย่าเรียกทุกฅนพร้อมกันเมื่อเปลี่ยนระยะ
- เหตุการณ์สำคัญ เช่น เรือออก คู่สนทนาหาย หรือสินค้าถูกส่งมอบ ต้องเปลี่ยนสถานะทันทีแม้อยู่นอกกล้อง ห้ามรอรอบ 2 วินาที
- ใช้ **InstancedMesh + LOD + Frustum Culling ร่วมกัน** แบ่งกลุ่มตามพื้นที่และทรัพยากรที่ใช้ร่วมกัน เลือกระยะรายฅนหรือกลุ่มย่อย ใช้ Hysteresis กันการสลับระดับถี่ และ Temporal Smoothing ให้ท่าต่อเนื่อง พักการวาดและอัปเดตท่าที่มองไม่เห็น
- ก่อนรวมงาน ให้ทดสอบการเปลี่ยนระยะและการกลับเข้ากล้อง ตรวจอัตราตัดสินใจที่ 15 และ 25 FPS แล้วเปรียบเทียบเวลาต่อเฟรม จำนวน Draw Calls และ Triangles ด้วยฉากและจำนวนผู้ฅนเท่ากัน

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

### 7. Shared humans and dialogue

**Every new activity must use the shared human system. Never create or copy a human model inside an activity.** Extend shared capabilities first. Ferries, piers, the market, campfires and pilots import the shared modules in this branch. Check the Blogger commit pin separately.

- `core/ระบบผู้คน.js` owns the low-poly boat passenger model, poses, interactions, reservations and pooling. Allocate `humans()` and `agent()` once, use `activate()` on reuse, call `think()` from the existing clock and submit separate seat and hand parameters via `put()`.
- `core/ระบบภาษา.js` owns campfire dialogue and turn-taking across activities. Keep website localization separate.
- Activities supply roles, anchors, routes, schedules and constraints. On exit, end conversations, release reservations and return people and props to the pool.

Use **InstancedMesh, spatial LOD and frustum culling together**. Apply hysteresis and temporal smoothing. Skip offscreen pose work while maintaining simulation state.

Schedule decisions on the existing simulation clock independently of rendering. Target **10 Hz near, 5 Hz at medium range, 2 Hz far and 0.5 Hz offscreen**. Stagger deadlines by entity ID, bound catch-up and process safety and ownership events immediately. Verify rates at 15 and 25 FPS, camera transitions and frame costs with identical populations.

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
