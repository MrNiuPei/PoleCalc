import { cascadeElev } from '../../app/web/form.js';
const all = [
  { kind: 'vsegment', key: '基座', elevBottom: 0, elevTop: 2 },
  { kind: 'vsegment', key: '主杆', elevBottom: 2, elevTop: 5 },
  { kind: 'vsegment', key: '副杆', elevBottom: 5, elevTop: 13 },
  { kind: 'arm', key: '横臂', attachElev: 13 }
];
all[1].elevTop = 6; cascadeElev(all, all[1], 'elevTop');
console.log('改主杆顶5→6 :', all.map(m => m.key + '=' + m.elevBottom + '~' + m.elevTop).join(' | '));
all[2].elevBottom = 6.5; cascadeElev(all, all[2], 'elevBottom');
console.log('改副杆底6→6.5:', all.map(m => m.key + '=' + m.elevBottom + '~' + m.elevTop).join(' | '));
cascadeElev(all, all[0], 'elevBottom');
console.log('基座底不变(无下段):', all[0].elevBottom === 0 ? 'OK' : 'FAIL');