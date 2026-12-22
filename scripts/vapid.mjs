// node scripts/vapid.mjs https://your-site   prints a new pair of keys for the calls with a notification. Run it ONCE and keep the values (Railway variables, a password manager), never in the repository:
// with other keys every phone has to allow the calls again.
import { newVapid } from '../server-push.js';
const k = newVapid(), site = process.argv[2] || 'https://YOUR-SITE';
console.log(`VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}\nVAPID_SUBJECT=${site}`);
