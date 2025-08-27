// index.js
// Telegram Gold Signal Bot — 14+ features, Railway-ready (Node.js only)
// - Polling via node-telegram-bot-api
// - Tiny Express server to keep service alive as "web"
// - Optional GoldAPI live price support (set GOLD_API_KEY). Fallback to static.

require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');
const express = require('express');
const fetch = require('node-fetch');

// ====== ENV ======
const BOT_TOKEN = process.env.BOT_TOKEN;
const CHANNEL_ID_PUBLIC = process.env.PUBLIC_CHANNEL_ID;     // e.g. -1003010980066
const CHANNEL_ID_PRIVATE = process.env.PRIVATE_CHANNEL_ID;   // e.g. -1001975080533 (optional)
const GOLD_API_KEY = process.env.GOLD_API_KEY || "";         // e.g. goldapi-xxxxx-io

if (!BOT_TOKEN || !CHANNEL_ID_PUBLIC) {
  console.error('❌ Missing BOT_TOKEN or PUBLIC_CHANNEL_ID');
  process.exit(1);
}

// ====== EXPRESS KEEP-ALIVE ======
const app = express();
const PORT = process.env.PORT || 3000;
app.get('/', (_req, res) => res.send('✅ Gold Bot alive'));
app.listen(PORT, () => console.log(`🌐 Web server on :${PORT}`));

// ====== TELEGRAM BOT ======
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// ====== STATE ======
let defaultLot = 0.10;
let activeSignal = null; // {dir:'BUY'|'SELL', entry:number, sl:number, tps:number[], hit:{tp1:false..}, postedHit:{sl:false,tp:[]}, channel:'public'|'private'}
const PIP_VALUE = 0.1; // $0.1 = 1 pip (so $1 = 10 pips) per your rule

// ====== HELPERS ======
function nowPriceFallback(){ return 3375.97; }

async function getGoldPrice() {
  if (!GOLD_API_KEY) return nowPriceFallback();
  try {
    const r = await fetch('https://www.goldapi.io/api/XAU/USD', {
      headers: { 'x-access-token': GOLD_API_KEY, 'Content-Type': 'application/json' }
    });
    const j = await r.json();
    const price = Number(j?.price);
    return isNaN(price) ? nowPriceFallback() : price;
  } catch(e){
    return nowPriceFallback();
  }
}

function fmt(n){ return Number(n).toFixed(2); }
function pipsFrom(a,b){ return Math.round(Math.abs(a-b)/PIP_VALUE); }

function targetsFrom(entry, dir){
  const steps = [10,25,50,75,100];
  return steps.map(p => dir==='BUY' ? entry + p*PIP_VALUE : entry - p*PIP_VALUE);
}

function channelId(target) {
  return (target === 'private' && CHANNEL_ID_PRIVATE) ? CHANNEL_ID_PRIVATE : CHANNEL_ID_PUBLIC;
}

async function postTo(target, text, extra={}){
  return bot.sendMessage(channelId(target), text, { parse_mode:'HTML', ...extra });
}

function composeSignalBlock({type, price, lot, tps, sl}){
  const tpLines = tps.map((v,i)=>`TP${i+1}: <b>${fmt(v)}</b> (${[10,25,50,75,100][i]} pips)`).join('\\n');
  return `📢 <b>Signal:</b> ${type}
💰 <b>Entry:</b> ${fmt(price)}
🎯 <b>Lot:</b> ${lot.toFixed(2)}
🛑 <b>SL:</b> ${fmt(sl)}

<b>Take Profits</b>:
${tpLines}

⚠️ Risk: Use 0.01 lot per $100. Follow discipline.`;
}

// ====== CORE COMMANDS (14+) ======

// 0) /start, /help
bot.onText(/^\\/start|^\\/help/i, (msg)=>{
  const h = `👋 <b>Gold Signal Bot</b>
Commands:
/buy  - Market Buy (public)
/sell - Market Sell (public)
/again_buy - Again Buy
/again_sell - Again Sell
/limit_buy 3375.0
/limit_sell 3375.0
/update_tp 3385
/update_sl 3350
/update_tpsl 3385 3350
/calc_lot 1000 2
/set_lot 0.10
/morning
/psychology
/daily
/weekly
/private_on  (post next signals to private channel)
/public_on   (post next signals to public channel)
/price       (check gold price)
`;
  bot.sendMessage(msg.chat.id, h, {parse_mode:'HTML'});
});

let postTarget = 'public'; // or 'private'

// 1) BUY
bot.onText(/^\\/buy\\b/i, async (msg)=>{
  const price = await getGoldPrice();
  const sl = (price - 100*PIP_VALUE);
  const tps = targetsFrom(price,'BUY');
  activeSignal = {dir:'BUY', entry:price, sl, tps, hit:{}, postedHit:{sl:false,tp:[]}, channel:postTarget};
  await postTo(postTarget, composeSignalBlock({type:'Market BUY', price, lot:defaultLot, tps, sl}));
  bot.sendMessage(msg.chat.id, '✅ BUY sent');
});

// 2) SELL
bot.onText(/^\\/sell\\b/i, async (msg)=>{
  const price = await getGoldPrice();
  const sl = (price + 100*PIP_VALUE);
  const tps = targetsFrom(price,'SELL');
  activeSignal = {dir:'SELL', entry:price, sl, tps, hit:{}, postedHit:{sl:false,tp:[]}, channel:postTarget};
  await postTo(postTarget, composeSignalBlock({type:'Market SELL', price, lot:defaultLot, tps, sl}));
  bot.sendMessage(msg.chat.id, '✅ SELL sent');
});

// 3) AGAIN BUY
bot.onText(/^\\/again_buy\\b/i, async (msg)=>{
  const price = await getGoldPrice();
  await postTo(postTarget, `🔁 Again BUY @ <b>${fmt(price)}</b>`);
  bot.sendMessage(msg.chat.id, '✅ Again BUY sent');
});

// 4) AGAIN SELL
bot.onText(/^\\/again_sell\\b/i, async (msg)=>{
  const price = await getGoldPrice();
  await postTo(postTarget, `🔁 Again SELL @ <b>${fmt(price)}</b>`);
  bot.sendMessage(msg.chat.id, '✅ Again SELL sent');
});

// 5) LIMIT BUY <price>
bot.onText(/^\\/limit_buy(?:\\s+(.+))?/i, async (msg,match)=>{
  const p = Number(match[1]); if (isNaN(p)) return bot.sendMessage(msg.chat.id,'❌ /limit_buy 3375.0');
  const sl = p - 100*PIP_VALUE;
  const tps = targetsFrom(p,'BUY');
  activeSignal = {dir:'BUY', entry:p, sl, tps, hit:{}, postedHit:{sl:false,tp:[]}, channel:postTarget};
  await postTo(postTarget, composeSignalBlock({type:'Limit BUY', price:p, lot:defaultLot, tps, sl}));
  bot.sendMessage(msg.chat.id,'✅ Limit BUY sent');
});

// 6) LIMIT SELL <price>
bot.onText(/^\\/limit_sell(?:\\s+(.+))?/i, async (msg,match)=>{
  const p = Number(match[1]); if (isNaN(p)) return bot.sendMessage(msg.chat.id,'❌ /limit_sell 3375.0');
  const sl = p + 100*PIP_VALUE;
  const tps = targetsFrom(p,'SELL');
  activeSignal = {dir:'SELL', entry:p, sl, tps, hit:{}, postedHit:{sl:false,tp:[]}, channel:postTarget};
  await postTo(postTarget, composeSignalBlock({type:'Limit SELL', price:p, lot:defaultLot, tps, sl}));
  bot.sendMessage(msg.chat.id,'✅ Limit SELL sent');
});

// 7) UPDATE TP <tp>
bot.onText(/^\\/update_tp(?:\\s+(.+))?/i, async (msg,match)=>{
  const tp = Number(match[1]); if (isNaN(tp)) return bot.sendMessage(msg.chat.id,'❌ /update_tp 3385');
  await postTo(postTarget, `✏️ <b>TP Updated:</b> ${fmt(tp)}`);
  if (activeSignal){ activeSignal.tps[activeSignal.tps.length-1] = tp; }
  bot.sendMessage(msg.chat.id,'✅ TP updated');
});

// 8) UPDATE SL <sl>
bot.onText(/^\\/update_sl(?:\\s+(.+))?/i, async (msg,match)=>{
  const sl = Number(match[1]); if (isNaN(sl)) return bot.sendMessage(msg.chat.id,'❌ /update_sl 3350');
  await postTo(postTarget, `✏️ <b>SL Updated:</b> ${fmt(sl)}`);
  if (activeSignal){ activeSignal.sl = sl; }
  bot.sendMessage(msg.chat.id,'✅ SL updated');
});

// 9) UPDATE TPSL <tp> <sl>
bot.onText(/^\\/update_tpsl(?:\\s+(\\S+)\\s+(\\S+))?/i, async (msg,match)=>{
  const tp = Number(match?.[1]); const sl = Number(match?.[2]);
  if (isNaN(tp) || isNaN(sl)) return bot.sendMessage(msg.chat.id,'❌ /update_tpsl 3385 3350');
  await postTo(postTarget, `✏️ <b>TP/SL Updated</b>\\n🎯 TP: ${fmt(tp)}\\n🛑 SL: ${fmt(sl)}`);
  if (activeSignal){ activeSignal.tps[activeSignal.tps.length-1]=tp; activeSignal.sl=sl; }
  bot.sendMessage(msg.chat.id,'✅ TP/SL updated');
});

// 10) CALC LOT <balance> <risk%>
bot.onText(/^\\/calc_lot(?:\\s+(\\S+)\\s+(\\S+))?/i, async (msg,match)=>{
  const bal = Number(match?.[1]); const risk = Number(match?.[2]);
  if (isNaN(bal)||isNaN(risk)) return bot.sendMessage(msg.chat.id,'❌ /calc_lot 1000 2');
  const riskAmount = (bal*risk)/100;
  const lot = Math.max(0.01, Number((riskAmount/100).toFixed(2)));
  await postTo(postTarget, `📊 <b>Lot Calculation</b>\\n💵 Balance: ${bal}\\n⚖️ Risk: ${risk}%\\n🎯 Lot: ${lot}`);
  bot.sendMessage(msg.chat.id,`✅ Lot: ${lot}`);
});

// 11) SET LOT <lot>
bot.onText(/^\\/set_lot(?:\\s+(.+))?/i, (msg,match)=>{
  const l = Number(match[1]); if (isNaN(l)) return bot.sendMessage(msg.chat.id,'❌ /set_lot 0.10');
  defaultLot = Math.max(0.01, Number(l.toFixed(2)));
  bot.sendMessage(msg.chat.id, `✅ Default lot set to ${defaultLot.toFixed(2)}`);
});

// 12) MORNING
bot.onText(/^\\/morning\\b/i, async (msg)=>{
  await postTo(postTarget, '🌅 In the name of Allah, starting the day. Stay disciplined & patient.');
  bot.sendMessage(msg.chat.id,'✅ Morning sent');
});

// 13) PSYCHOLOGY
bot.onText(/^\\/psychology\\b/i, async (msg)=>{
  await postTo(postTarget, '🧠 Trading Psychology: Follow your plan, manage risk, avoid overtrading.');
  bot.sendMessage(msg.chat.id,'✅ Psychology sent');
});

// 14) DAILY
bot.onText(/^\\/daily\\b/i, async (msg)=>{
  await postTo(postTarget, '📊 Daily Report: (fill your summary here)');
  bot.sendMessage(msg.chat.id,'✅ Daily sent');
});

// 15) WEEKLY
bot.onText(/^\\/weekly\\b/i, async (msg)=>{
  await postTo(postTarget, '📈 Weekly Report: (fill your summary here)');
  bot.sendMessage(msg.chat.id,'✅ Weekly sent');
});

// 16) PRICE
bot.onText(/^\\/price\\b/i, async (msg)=>{
  const price = await getGoldPrice();
  await postTo(postTarget, `💰 Gold Price: <b>${fmt(price)}</b>`);
  bot.sendMessage(msg.chat.id,'✅ Price posted');
});

// 17) TARGET SWITCH: private/public
bot.onText(/^\\/private_on\\b/i, (msg)=>{ 
  if (!CHANNEL_ID_PRIVATE) return bot.sendMessage(msg.chat.id,'⚠️ No PRIVATE_CHANNEL_ID set.');
  postTarget='private'; bot.sendMessage(msg.chat.id,'✅ Posting to PRIVATE channel');
});
bot.onText(/^\\/public_on\\b/i, (msg)=>{ postTarget='public'; bot.sendMessage(msg.chat.id,'✅ Posting to PUBLIC channel'); });

// ====== AUTO WATCHER (optional; works if GOLD_API_KEY set) ======
async function watcher(){
  if (!activeSignal || !GOLD_API_KEY) return;
  try{
    const price = await getGoldPrice();
    const ch = activeSignal.channel;

    // SL hit
    if (!activeSignal.postedHit.sl){
      if (activeSignal.dir==='BUY' && price<=activeSignal.sl){
        activeSignal.postedHit.sl = true;
        await postTo(ch, `🛑 <b>SL Hit</b> @ ${fmt(price)}  (−${pipsFrom(activeSignal.entry, activeSignal.sl)} pips)`);
      }
      if (activeSignal.dir==='SELL' && price>=activeSignal.sl){
        activeSignal.postedHit.sl = true;
        await postTo(ch, `🛑 <b>SL Hit</b> @ ${fmt(price)}  (−${pipsFrom(activeSignal.entry, activeSignal.sl)} pips)`);
      }
    }

    // TP hits
    for (let i=0;i<activeSignal.tps.length;i++){
      if (activeSignal.postedHit.tp.includes(i)) continue;
      const tp = activeSignal.tps[i];
      const reached = activeSignal.dir==='BUY' ? price>=tp : price<=tp;
      if (reached){
        activeSignal.postedHit.tp.push(i);
        const gained = pipsFrom(activeSignal.entry, tp);
        await postTo(ch, `💵🔥 <b>TP${i+1} Hit</b> @ ${fmt(price)}  (+${gained} pips)`);
      }
    }

  }catch(e){
    // ignore
  }
}
setInterval(watcher, 30000);

console.log('🤖 Bot is running ✅');
