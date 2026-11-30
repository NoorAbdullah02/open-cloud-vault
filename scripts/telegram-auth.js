const fs = require('fs');
const path = require('path');
const readline = require('readline');

// Dependencies are hoisted to the workspace root, so the package can live in
// either node_modules folder depending on how the repo was installed.
const fromWorkspace = (name) =>
  [
    path.resolve(__dirname, '../node_modules', name),
    path.resolve(__dirname, '../apps/api/node_modules', name),
  ].find((candidate) => fs.existsSync(candidate)) || name;

const { TelegramClient } = require(fromWorkspace('telegram'));
const { StringSession } = require(fromWorkspace('telegram/sessions'));
const dotenv = require(fromWorkspace('dotenv'));

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (q) =>
  new Promise((resolve) => rl.question(q, (ans) => resolve(ans.trim())));

// `--qr` signs in by scanning a QR code from the Telegram app instead of
// waiting for a login code, which never arrives when Telegram decides to
// deliver it in-app and SMS is unavailable.
const useQr = process.argv.includes('--qr');

async function main() {
  console.log('=== NOOR DRIVE — Telegram MTProto Connection Setup ===\n');

  let apiIdStr = process.env.TELEGRAM_API_ID || '';
  let apiHash = process.env.TELEGRAM_API_HASH || '';

  if (apiIdStr && apiHash) {
    console.log('Loaded TELEGRAM_API_ID and TELEGRAM_API_HASH from .env\n');
  } else {
    apiIdStr = await ask('Enter your Telegram API_ID (from my.telegram.org): ');
    apiHash = await ask('Enter your Telegram API_HASH: ');
  }

  const apiId = parseInt(apiIdStr, 10);
  if (!apiId || !apiHash) {
    console.error('Invalid API_ID or API_HASH.');
    process.exit(1);
  }

  const client = new TelegramClient(new StringSession(''), apiId, apiHash, {
    connectionRetries: 5,
  });

  if (useQr) {
    const QRCode = require(fromWorkspace('qrcode'));
    await client.connect();
    console.log(
      'Telegram app → Settings → Devices → Link Desktop Device → scan the QR below.\n',
    );
    await client.signInUserWithQrCode(
      { apiId, apiHash },
      {
        qrCode: async ({ token }) => {
          const url = `tg://login?token=${token.toString('base64url')}`;
          const qr = await QRCode.toString(url, { type: 'terminal', small: true });
          console.log(qr);
          console.log('(the QR refreshes every ~30 seconds)\n');
        },
        password: async () => await ask('Enter your Telegram 2FA password: '),
        onError: (err) => console.error('Telegram auth error:', err),
      },
    );
  } else {
    // Telegram normally delivers the login code to an already signed-in app; with
    // TELEGRAM_FORCE_SMS=true it asks for an SMS code instead.
    const forceSMS = process.env.TELEGRAM_FORCE_SMS === 'true';

    await client.start({
      forceSMS,
      phoneNumber: async () =>
        await ask('Enter your Telegram phone number (with country code, e.g. +880...): '),
      password: async () =>
        await ask('Enter your Telegram 2FA password (leave blank if none): '),
      phoneCode: async () => await ask('Enter the login code sent to your Telegram app: '),
      onError: (err) => console.error('Telegram auth error:', err),
    });
  }

  console.log('\nConnected successfully to Telegram!');
  console.log('\nUpdate these lines in your .env file:\n');
  console.log('TELEGRAM_ENABLED="true"');
  console.log('TELEGRAM_USER_CONSENT="true"');
  console.log(`TELEGRAM_SESSION_STRING="${client.session.save()}"`);

  await client.disconnect();
  rl.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
