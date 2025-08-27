# Best-bot (Railway-ready)

## 1) Environment Variables (Railway → Variables)
- BOT_TOKEN = your bot token
- PUBLIC_CHANNEL_ID = -100...
- PRIVATE_CHANNEL_ID = -100... (optional)
- GOLD_API_KEY = goldapi-xxxx-io (optional; enables auto TP/SL watcher)
- PORT = 3000

## 2) Deploy (GitHub → Railway)
- Push these files to a GitHub repo.
- Railway: New Project → Deploy from GitHub Repo → Select repo.
- Add Variables above → Redeploy.
- Logs should show: "🤖 Bot is running ✅"

## 3) Commands
/start, /help, /buy, /sell, /again_buy, /again_sell,
/limit_buy 3375.0, /limit_sell 3375.0,
/update_tp 3385, /update_sl 3350, /update_tpsl 3385 3350,
/calc_lot 1000 2, /set_lot 0.10,
/morning, /psychology, /daily, /weekly, /price,
/private_on, /public_on

## Notes
- PIP rule: $1 = 10 pips (so $0.1 = 1 pip).
- 5 TP levels: 10 / 25 / 50 / 75 / 100 pips from entry.
- Default SL: 100 pips from entry; editable via commands.
