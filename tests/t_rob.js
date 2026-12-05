const __P = require('path'), __APP = __P.resolve(__dirname, '..', 'app') + '/', __FX = __P.join(__dirname, 'fixtures') + '/';
const {mkEnv,strip}=require('./t_swing.js');
(async()=>{ const {ctx,$}=mkEnv(7); const t0=Date.now(); await $('run').onclick(); console.log('ms', Date.now()-t0);
 console.log('PORT:', strip($('port').innerHTML).slice(0,260)); console.log('ROB:', strip($('rob').innerHTML).slice(0,1600)); })().catch(e=>console.log('ERR',e.stack));
