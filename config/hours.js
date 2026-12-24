// 营业时间与时段配置（所有时间判断只读这里）
export default {
  open: '07:00',
  close: '20:00',
  sunday: { open: '08:00', close: '14:00' },
  riposo: { from: '15:00', to: '16:30' }, // 意大利式午休
  closedDates: [], // 例：['08-15', '08-16']，休店日
  periods: {
    morning: { from: '07:00', to: '11:00' },
    noon: { from: '11:00', to: '15:00' },
    dusk: { from: '16:30', to: '19:00' },
    night: { from: '19:00', to: '20:00' }
  }
};
