/**
 * useAuth - Authentication state backed by the Django API.
 *
 * The session lives in HttpOnly cookies; this hook mirrors it in React via
 * services/authClient and restores it with GET /auth/session on mount.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
    AuthSession,
    getUser,
    loadSession,
    signOut as apiSignOut,
    subscribe,
    updateUser,
} from '../services/authClient';
import { reconcilePushSubscription } from '../services/notificationService';
import { getBrowserTimeZone } from '../utils';

export interface AuthUser {
    id: string;
    email?: string;
    displayName?: string;
}

// Persist the browser timezone the first time an account has none. A manual
// choice made in Settings is never overwritten; the server recomputes pending
// reminder rows when the zone changes.
async function ensureTimezone(current?: string) {
    try {
        if (typeof current === 'string' && current.trim()) return;
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (!timezone) return;
        await updateUser({ timezone });
    } catch (error) {
        console.error('Failed to save timezone:', error);
    }
}

// After a session is established, ask the browser to repair any push
// subscription that FCM rotated or invalidated (410 Gone) while the app was
// closed. Only ever auto-re-enables rows the server marked 'gone' (never a 'user'
// turn-off). A focus/visibility pass repeats this on return to the tab, throttled
// so it costs at most one reconcile per interval per session.
const RECONCILE_INTERVAL_MS = 5 * 60 * 1000;

export function useAuth() {
    const [session, setSession] = useState<AuthSession | null>(null);
    const [userName, setUserName] = useState<string>('');
    const [isLoading, setIsLoading] = useState(true);
    const [isAdmin, setIsAdmin] = useState(false);
    const reconciledUserRef = useRef<string | null>(null);
    const lastReconcileRef = useRef(0);

    const reconcile = useCallback((userId: string, force = false) => {
        const now = Date.now();
        if (!force && now - lastReconcileRef.current < RECONCILE_INTERVAL_MS) return;
        lastReconcileRef.current = now;
        reconcilePushSubscription(userId);
    }, []);

    useEffect(() => {
        let disposed = false;

        const unsubscribe = subscribe((next) => {
            if (disposed) return;
            setSession(next);
            const metadata = next?.user.user_metadata || {};
            setUserName((metadata.display_name as string) || next?.user.email || '');
            setIsAdmin(!!metadata.is_admin);
            setIsLoading(false);

            if (next) {
                ensureTimezone(metadata.timezone as string | undefined);
                if (reconciledUserRef.current !== next.user.id) {
                    reconciledUserRef.current = next.user.id;
                    lastReconcileRef.current = 0;
                    // Delay the first pass so it never competes with first paint.
                    setTimeout(() => reconcile(next.user.id, true), 3000);
                }
            } else {
                reconciledUserRef.current = null;
                lastReconcileRef.current = 0;
            }
        });

        loadSession().finally(() => {
            if (!disposed) setIsLoading(false);
        });

        return () => {
            disposed = true;
            unsubscribe();
        };
    }, [reconcile]);

    useEffect(() => {
        const maybeReconcile = () => {
            if (document.visibilityState !== 'visible') return;
            const userId = reconciledUserRef.current;
            if (userId) reconcile(userId);
        };
        document.addEventListener('visibilitychange', maybeReconcile);
        window.addEventListener('focus', maybeReconcile);
        return () => {
            document.removeEventListener('visibilitychange', maybeReconcile);
            window.removeEventListener('focus', maybeReconcile);
        };
    }, [reconcile]);

    const signOut = async () => {
        await apiSignOut();
        reconciledUserRef.current = null;
        lastReconcileRef.current = 0;
    };

    const user: AuthUser | null = session?.user
        ? {
              id: session.user.id,
              email: session.user.email,
              displayName: userName || session.user.email,
          }
        : null;

    const storedTimeZone = session?.user.user_metadata?.timezone;
    const timeZone =
        typeof storedTimeZone === 'string' && storedTimeZone
            ? storedTimeZone
            : getBrowserTimeZone();

    return {
        session,
        user,
        userName,
        timeZone,
        isAdmin,
        isRecovery: false,
        setUserName,
        isLoading,
        isAuthenticated: !!session,
        signOut,
        // Exposed for screens that need the full account record (admin flag,
        // email_confirmed_at) without another round trip.
        account: getUser(),
    };
}
