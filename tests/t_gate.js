const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {mkEnv,strip}=require('./t_swing.js'); const vm=require('vm');
(async()=>{ const {ctx,$}=mkEnv(7); await $('scan').onclick(); console.log('SCAN STATUS:', strip($('status').innerHTML).slice(0,200)); console.log('DASH(before):', strip($('dash').innerHTML).slice(0,300));
 await $('run').onclick(); console.log('STATUS:', strip($('status').innerHTML).slice(0,300)); console.log('GATE:', strip($('gate').innerHTML).slice(0,600)); console.log('CHAR:', strip($('tchar').innerHTML).slice(0,500)); console.log('PORT:', strip($('port').innerHTML).slice(0,500)); console.log('DASH:', strip($('dash').innerHTML).slice(0,400));
 await $('scan').onclick(); console.log('DASH(after scan):', strip($('dash').innerHTML).slice(0,300)); })().catch(e=>console.log('ERR',e.stack));
