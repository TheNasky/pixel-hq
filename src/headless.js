// Test runner without Electron: node src/headless.js  (toasts printed to console)
const path = require('path');
const { Store } = require('./store');
const { Reminders } = require('./reminders');
const { startHttp } = require('./mcp');
const store = new Store(path.join(process.env.CN_DIR || '/tmp/cn-test', 'state.json'));
const notify = (item, info) => console.log('TOAST', info.reason, item && item.kind, item && item.title, info.others ?? '');
const reminders = new Reminders(store, notify);
startHttp({ store, reminders, notify, log: console.error }, { port: +(process.env.PORT || 8790), secret: process.env.SECRET || 'test' })
  .then(() => console.log('listening'));
