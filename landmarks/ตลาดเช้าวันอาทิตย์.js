/* ค่ากำหนดตลาดเช้าวันอาทิตย์ (ปิดใช้งาน — ห้ามลงทะเบียนใน registry.json และห้ามสร้างวัตถุในฉากจนกว่าจะอนุมัติพิกัดจริง) */
export const MARKET_CONFIG={
id:"sunday_morning_market",
name:"ตลาดเช้าวันอาทิตย์",
active:!1,
implement:!1,
rows:3,
schedule:"Sunday morning",
identity:"Original tent-led fresh market",
playgroundMax:1,
ballPitProb:.35,
coordinates:null,
reference:"https://maps.app.goo.gl/e7spynHXmtNRJCD38"
};
export default function buildSundayMorningMarket(){return null;}
