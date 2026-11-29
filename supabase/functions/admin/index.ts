import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { handleCors, withCors } from '../_shared/cors.ts';
import { FirebaseAuthError, requireFirebaseIdentity } from '../_shared/firebase-auth.ts';
import { getFunctionPathSegments } from '../_shared/function-path.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

function jsonResponse(body: unknown, status = 200): Response {
  return withCors(new Response(JSON.stringify(body), { status }));
}

serve(async (request) => {
  const corsResponse = handleCors(request);
  if (corsResponse) return corsResponse;
  if (request.method !== 'GET' && request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  try {
    const identity = await requireFirebaseIdentity(request);
    const supabase = createAdminClient();
    const { data: user, error: userError } = await supabase.from('users')
      .select('id, role').eq('firebase_uid', identity.uid).maybeSingle();
    if (userError) throw userError;
    if (!user || user.role !== 'admin') return jsonResponse({ error: 'Admin access required' }, 403);

    const body = request.method === 'POST'
      ? await request.json().catch(() => null)
      : null;
    if (request.method === 'POST' && (!body || typeof body !== 'object' || Array.isArray(body))) {
      return jsonResponse({ error: 'A valid JSON object is required' }, 400);
    }

    const route = getFunctionPathSegments(request, 'admin')[0];
    if (request.method === 'GET' && route === 'users') {
      const { data: users, error } = await supabase
        .from('users')
        .select('id, full_name, email, phone_number, role, is_active, created_at, updated_at')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      const userIds = (users || []).map((record) => record.id);
      const { data: kycProfiles, error: kycError } = userIds.length
        ? await supabase.from('kyc_profiles').select('user_id, status').in('user_id', userIds)
        : { data: [], error: null };
      if (kycError) throw kycError;
      const kycStatusByUserId = new Map(
        (kycProfiles || []).map((profile) => [profile.user_id, String(profile.status || 'incomplete').toUpperCase()]),
      );
      return jsonResponse({
        users: (users || []).map((record) => ({
          id: record.id,
          fullName: record.full_name || '',
          email: record.email || '',
          phone: record.phone_number || '',
          role: String(record.role || 'CONSUMER').toUpperCase(),
          status: record.is_active === false ? 'SUSPENDED' : 'ACTIVE',
          kycStatus: kycStatusByUserId.get(record.id) === 'VERIFIED'
            ? 'APPROVED'
            : kycStatusByUserId.get(record.id) === 'REJECTED'
              ? 'REJECTED'
              : kycStatusByUserId.get(record.id) === 'PENDING'
                ? 'PENDING'
                : 'INCOMPLETE',
          createdAt: record.created_at,
          lastActive: record.updated_at || record.created_at,
        })),
      });
    }

    if (request.method === 'POST' && route === 'users') {
      const userId = typeof body?.userId === 'string' ? body.userId : '';
      const action = typeof body?.action === 'string' ? body.action : '';
      const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId) ||
        !['activate', 'suspend'].includes(action)) {
        if (action === 'ban' || action === 'delete') {
          return jsonResponse({ error: 'Permanent user bans and deletion are not supported by the current user schema' }, 501);
        }
        return jsonResponse({ error: 'A valid user ID and action are required' }, 400);
      }
      if (reason.length > 500) return jsonResponse({ error: 'Reason must be 500 characters or fewer' }, 400);

      const { data: status, error } = await supabase.rpc('admin_set_user_status', {
        p_admin_user_id: user.id,
        p_target_user_id: userId,
        p_action: action,
        p_reason: reason || null,
      });
      if (error) throw error;
      if (!status) return jsonResponse({ error: 'User not found' }, 404);
      return jsonResponse({ status });
    }

    if (request.method === 'GET' && route === 'kyc') {
      const { data: documents, error } = await supabase.from('kyc_documents')
        .select('id, user_id, document_type, document_url, verification_status, verified_at, rejection_reason, created_at')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;

      const userIds = [...new Set((documents || []).map((document) => document.user_id).filter(Boolean))];
      const { data: users, error: usersError } = userIds.length
        ? await supabase.from('users').select('id, full_name, email').in('id', userIds)
        : { data: [], error: null };
      if (usersError) throw usersError;
      const usersById = new Map((users || []).map((record) => [record.id, record]));

      const documentTypes: Record<string, string> = {
        id_card: 'ID_CARD',
        passport: 'PASSPORT',
        drivers_license: 'DRIVER_LICENSE',
        business_license: 'BUSINESS_LICENSE',
        tax_id: 'TAX_ID',
      };
      const records = await Promise.all((documents || []).map(async (document) => {
        const { data, error: urlError } = await supabase.storage
          .from('kyc-documents')
          .createSignedUrl(document.document_url, 3600);
        if (urlError) throw urlError;
        if (!data?.signedUrl) throw new Error('Unable to create a private KYC document URL');
        const documentUser = usersById.get(document.user_id);
        return {
          id: document.id,
          userId: document.user_id,
          userName: documentUser?.full_name || '',
          userEmail: documentUser?.email || '',
          documentType: documentTypes[document.document_type] || String(document.document_type).toUpperCase(),
          documentUrl: data.signedUrl,
          status: String(document.verification_status).toUpperCase(),
          submittedAt: document.created_at,
          reviewedAt: document.verified_at || undefined,
          rejectionReason: document.rejection_reason || undefined,
        };
      }));
      return jsonResponse({ documents: records });
    }

    if (request.method === 'POST' && route === 'kyc') {
      const action = typeof body?.action === 'string' ? body.action : '';
      const documentIds = Array.isArray(body?.documentIds)
        ? body.documentIds.filter((id: unknown): id is string => typeof id === 'string')
        : typeof body?.documentId === 'string' ? [body.documentId] : [];
      const reason = typeof body?.reason === 'string'
        ? body.reason.trim()
        : typeof body?.notes === 'string' ? body.notes.trim() : '';
      if (!documentIds.length || documentIds.length > 500 ||
        !['approve', 'reject'].includes(action) || (action === 'reject' && !reason)) {
        return jsonResponse({ error: 'Document IDs, a valid review action, and a rejection reason are required' }, 400);
      }

      const { data: status, error } = await supabase.rpc('admin_review_kyc_documents', {
        p_admin_user_id: user.id,
        p_document_ids: [...new Set(documentIds)],
        p_action: action,
        p_reason: reason || null,
      });
      if (error) throw error;
      if (status === 'NOT_PENDING') {
        return jsonResponse({ error: 'The KYC submission is not pending review' }, 409);
      }
      if (!status) return jsonResponse({ error: 'One or more KYC documents were not found' }, 404);
      return jsonResponse({ status });
    }

    if (request.method === 'GET' && route === 'system-metrics') {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const [
        usersResult,
        activeUsersResult,
        blockedUsersResult,
        merchantsResult,
        driversResult,
        transactionCountResult,
        todayTransactionCountResult,
        pendingTransactionCountResult,
      ] = await Promise.all([
        supabase.from('users').select('id', { count: 'exact', head: true }),
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('users').select('id', { count: 'exact', head: true }).eq('is_active', false),
        supabase.from('merchants').select('id', { count: 'exact', head: true }).eq('is_active', true),
        supabase.from('drivers').select('id', { count: 'exact', head: true }).eq('is_available', true),
        supabase.from('transactions').select('id', { count: 'exact', head: true }),
        supabase.from('transactions').select('id', { count: 'exact', head: true })
          .gte('created_at', startOfDay.toISOString()),
        supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      ]);
      for (const result of [
        usersResult,
        activeUsersResult,
        blockedUsersResult,
        merchantsResult,
        driversResult,
        transactionCountResult,
        todayTransactionCountResult,
        pendingTransactionCountResult,
      ]) {
        if (result.error) throw result.error;
      }

      const transactionAmounts: number[] = [];
      for (let offset = 0; ; offset += 1000) {
        const { data, error } = await supabase.from('transactions')
          .select('amount')
          .order('id')
          .range(offset, offset + 999);
        if (error) throw error;
        transactionAmounts.push(...(data || []).map((transaction) => Number(transaction.amount || 0)));
        if (!data || data.length < 1000) break;
      }

      return jsonResponse({
        platform: {
          totalUsers: usersResult.count || 0,
          activeUsers: activeUsersResult.count || 0,
          onlineDrivers: driversResult.count || 0,
          activeMerchants: merchantsResult.count || 0,
          systemUptime: null,
          serverHealth: 'API available',
        },
        transactions: {
          totalTransactions: transactionCountResult.count || 0,
          todayTransactions: todayTransactionCountResult.count || 0,
          pendingTransactions: pendingTransactionCountResult.count || 0,
          disputedTransactions: null,
          totalVolume: transactionAmounts.reduce((sum, amount) => sum + amount, 0),
          escrowBalance: null,
        },
        security: {
          fraudAlerts: null,
          suspiciousActivities: null,
          blockedUsers: blockedUsersResult.count || 0,
          securityIncidents: null,
        },
      });
    }
    if (route === 'maintenance') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      if (typeof body.enabled !== 'boolean') return jsonResponse({ error: 'enabled must be a boolean' }, 400);
      if (body.message !== undefined && typeof body.message !== 'string') {
        return jsonResponse({ error: 'message must be a string' }, 400);
      }
      const { error } = await supabase.from('platform_settings').upsert({
        key: 'maintenance_mode',
        value: { enabled: body.enabled, message: body.message || null },
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'key' });
      if (error) throw error;
      return jsonResponse({ status: body.enabled ? 'enabled' : 'disabled' });
    }

    if (route === 'announcements') {
      if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      const audienceRoles: Record<string, string[]> = {
        all: ['consumer', 'merchant', 'driver'],
        consumers: ['consumer'],
        merchants: ['merchant'],
        drivers: ['driver'],
      };
      const priority = body.priority;
      if (!title || !message || title.length > 200 || message.length > 5000 ||
        typeof body.targetAudience !== 'string' || !audienceRoles[body.targetAudience] ||
        !['low', 'medium', 'high'].includes(priority)) {
        return jsonResponse({ error: 'Valid title, message, audience, and priority are required' }, 400);
      }

      let sent = 0;
      for (const role of audienceRoles[body.targetAudience]) {
        let offset = 0;
        const pageSize = 500;
        while (true) {
          const { data: users, error: usersError } = await supabase.from('users')
            .select('id').eq('role', role).eq('is_active', true)
            .order('id').range(offset, offset + pageSize - 1);
          if (usersError) throw usersError;
          if (!users?.length) break;

          const { error: insertError } = await supabase.from('notifications').insert(users.map((recipient) => ({
            user_id: recipient.id,
            title,
            message,
            type: 'system',
            role,
            priority,
            data: { announcement: true },
          })));
          if (insertError) throw insertError;
          sent += users.length;
          if (users.length < pageSize) break;
          offset += pageSize;
        }
      }
      return jsonResponse({ sent });
    }

    if (['moderation', 'escrow', 'analytics', 'reports'].includes(route || '')) {
      return jsonResponse({
        error: `Admin ${route} is unavailable because the required backing data and workflow are not configured`,
      }, 501);
    }

    return jsonResponse({ error: 'Admin endpoint not found' }, 404);
  } catch (error) {
    console.error('admin function failed:', error);
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Internal server error',
    }, error instanceof FirebaseAuthError ? error.status : 500);
  }
});
