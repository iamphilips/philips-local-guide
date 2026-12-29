/* ค่ากำหนดตลาดคลองถมวันพฤหัสบดี (ปิดใช้งาน — ห้ามลงทะเบียนใน registry.json และห้ามสร้างวัตถุในฉากจนกว่าจะอนุมัติพิกัดจริง) */
export const MARKET_CONFIG={
id:"thursday_klongthom",
name:"ตลาดคลองถม",
active:!1,
implement:!1,
rows:5,
schedule:"Thursday evening/night",
identity:"Open stalls, umbrellas, tarps and carts into private market property",
playgroundMax:1,
ballPitProb:.45,
coordinates:null,
reference:"https://maps.app.goo.gl/sYujthtTztdVpmqUA"
};
export default function buildThursdayKlongthom(){return null;}
