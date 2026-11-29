import 'dotenv/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT;

if (!serviceAccountJson) {
  throw new Error('FIREBASE_SERVICE_ACCOUNT is required');
}

const serviceAccount = JSON.parse(serviceAccountJson);
if (!getApps().length) {
  initializeApp({ credential: cert(serviceAccount) });
}

async function main() {
  const auth = getAuth();
  let pageToken: string | undefined;
  let updated = 0;

  do {
    const result = await auth.listUsers(1000, pageToken);
    for (const user of result.users) {
      const claims = user.customClaims ?? {};
      if (claims.role !== 'authenticated') {
        await auth.setCustomUserClaims(user.uid, {
          ...claims,
          role: 'authenticated',
        });
        updated++;
      }
    }
    pageToken = result.pageToken;
  } while (pageToken);

  console.log(`Firebase realtime claims ready for ${updated} users`);
}

void main().catch((error) => {
  console.error('Failed to set Firebase realtime claims:', error);
  process.exitCode = 1;
});
