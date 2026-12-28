// config/place.js
// 到店信息（品牌 / 地址确定后改这里；现为占位）
export default {
  // 地址：三语占位
  address: {
    zh: '示例街 12 号（地址待定）',
    en: 'No. 12 Example Street (address TBD)',
    it: 'Via Esempio 12 (indirizzo da definire)'
  },
  // 电话占位
  phone: '+86 000 0000 0000',
  // 地图外链（U10：不嵌 SDK，直接跳到高德；换真实坐标时改这里）
  mapUrl: 'https://uri.amap.com/marker?position=120.1551,30.2741&name=CAFF%C3%88'
};
