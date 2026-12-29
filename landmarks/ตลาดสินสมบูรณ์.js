/* ค่ากำหนดตลาดสินสมบูรณ์ (ปิดใช้งาน — ห้ามลงทะเบียนใน registry.json และห้ามสร้างวัตถุในฉากจนกว่าจะอนุมัติพิกัดจริง) */
export const MARKET_CONFIG={
id:"sinsomboon_market",
name:"ตลาดสินสมบูรณ์",
active:!1,
implement:!1,
rows:2,
schedule:"All day and night",
identity:"Roadside and opposite frontage; open stalls and umbrellas",
playgroundMax:0,
ballPitProb:0,
coordinates:null,
reference:null
};
export default function buildSinsomboonMarket(){return null;}
