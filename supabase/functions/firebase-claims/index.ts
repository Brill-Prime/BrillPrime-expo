import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { initializeApp, cert, getApps } from 'npm:firebase-admin@13.6.0/app';
import { getAuth } from 'npm:firebase-admin@13.6.0/auth';
import { handleCors, withCors } from '../_shared/cors.ts';
import { FirebaseAuthError, requireFirebaseIdentity } from '../_shared/firebase-auth.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return withCors(new Response(JSON.stringify(body), { status }));
}

serve(async (request) => {
  const corsResponse = handleCors(request);
  if (corsResponse) return corsResponse;

  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const identity = await requireFirebaseIdentity(request);
    const serviceAccountJson = Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
    if (!serviceAccountJson) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is not configured');
    }

    const serviceAccount = JSON.parse(serviceAccountJson);
    if (!getApps().length) {
      initializeApp({ credential: cert(serviceAccount) });
    }

    const firebaseAuth = getAuth();
    const user = await firebaseAuth.getUser(identity.uid);
    const customClaims = user.customClaims ?? {};

    if (customClaims.role !== 'authenticated') {
      await firebaseAuth.setCustomUserClaims(identity.uid, {
        ...customClaims,
        role: 'authenticated',
      });
    }

    return jsonResponse({ success: true, role: 'authenticated' });
  } catch (error) {
    if (!(error instanceof FirebaseAuthError)) {
      console.error('firebase-claims function failed:', error);
    }
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Internal server error',
    }, error instanceof FirebaseAuthError ? error.status : 500);
  }
});
