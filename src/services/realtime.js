// Supabase Realtime Push & Live Synchronization Service
// Provides live event dispatching across cloud WebSockets and offline multi-tab BroadcastChannel

import { supabase, cloudReady } from './supabase.js';
import { accountFromProfile } from './auth.js';
import {
  getAccounts,
  saveAccounts,
  getNotifications,
  saveNotifications,
  getRenewalDocs,
  saveRenewalDocs,
  getHelpRequests,
  saveHelpRequests,
  getAnnouncements,
  saveAnnouncements,
  getRenewalDeadlines,
  saveRenewalDeadlines,
  getRenewalSchedules,
  saveRenewalSchedules,
  addNotification
} from './storage.js';

let activeSupabaseChannel = null;
let broadcastChannel = null;
let windowEventListener = null;
let activeCallback = null;

const BROADCAST_CHANNEL_NAME = 'scholarhub-realtime-sync';

/**
 * Initialize Realtime Push Synchronization for the logged-in user
 * @param {Object} currentUser
 * @param {Function} [onUpdate] - Callback invoked when a live update is received: (event) => void
 * @returns {Function} unsubscribe function
 */
export const initRealtimeSync = (currentUser, onUpdate = null) => {
  stopRealtimeSync();
  activeCallback = onUpdate;

  // 1. Setup Local Multi-Tab BroadcastChannel & Window Event Listener
  if (typeof BroadcastChannel !== 'undefined') {
    broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    broadcastChannel.onmessage = event => {
      handleIncomingRealtimeEvent(event.data, currentUser);
    };
  }

  windowEventListener = event => {
    handleIncomingRealtimeEvent(event.detail, currentUser);
  };
  window.addEventListener('scholarhub-local-realtime', windowEventListener);

  // 2. Setup Supabase WebSocket Realtime Channel if Cloud Ready
  if (cloudReady() && supabase) {
    try {
      activeSupabaseChannel = supabase
        .channel('scholarhub-cloud-realtime')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'renewal_documents' },
          payload => {
            const doc = payload.new || payload.old;
            handleIncomingRealtimeEvent({
              type: 'DOCUMENT_STATUS_CHANGED',
              data: doc,
              eventType: payload.eventType
            }, currentUser);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'help_requests' },
          payload => {
            const ticket = payload.new || payload.old;
            handleIncomingRealtimeEvent({
              type: 'HELP_REQUEST_UPDATED',
              data: ticket,
              eventType: payload.eventType
            }, currentUser);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'profiles' },
          payload => {
            handleIncomingRealtimeEvent({
              type: 'ACCOUNT_CREATED',
              data: payload.new,
              eventType: payload.eventType
            }, currentUser);
          }
        )
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${currentUser.id}` },
          payload => {
            handleIncomingRealtimeEvent({
              type: 'ACCOUNT_UPDATED',
              data: payload.new,
              eventType: payload.eventType
            }, currentUser);
          }
        )
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'announcements' },
          payload => {
            handleIncomingRealtimeEvent({
              type: 'ANNOUNCEMENT_PUBLISHED',
              data: payload.new,
              eventType: 'INSERT'
            }, currentUser);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'renewal_schedules' },
          payload => {
            handleIncomingRealtimeEvent({
              type: 'SCHEDULE_UPDATED',
              data: payload.new,
              eventType: payload.eventType
            }, currentUser);
          }
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${currentUser.id}` },
          payload => {
            handleIncomingRealtimeEvent({
              type: 'USER_NOTIFICATION_SYNC',
              data: payload.new || payload.old,
              eventType: payload.eventType
            }, currentUser);
          }
        )
        .subscribe(status => {
          if (status === 'SUBSCRIBED') {
            console.log('ScholarHub Realtime WebSocket connected.');
          }
        });
    } catch (err) {
      console.warn('Supabase Realtime subscription error:', err);
    }
  }

  return () => stopRealtimeSync();
};

/**
 * Handle incoming realtime events from Cloud or Local Broadcast
 * @param {Object} event
 * @param {string} event.type
 * @param {Object} event.data
 * @param {Object} currentUser
 */
const handleIncomingRealtimeEvent = (event, currentUser) => {
  if (!event || !event.type) return;
  const { type, data } = event;

  switch (type) {
    case 'ACCOUNT_CREATED': {
      if (!data) break;
      const account = data.first_name !== undefined || data.added_by_admin !== undefined
        ? {
            id: data.id,
            email: data.email,
            name: data.name,
            firstName: data.first_name,
            middleName: data.middle_name,
            lastName: data.last_name,
            phone: data.phone,
            sex: data.sex,
            birthDate: data.birth_date,
            purok: data.purok,
            barangay: data.barangay,
            municipality: data.municipality,
            school: data.school,
            yearLevel: data.year_level,
            year: data.year_level,
            course: data.course,
            scholarType: data.scholar_type,
            scholarshipStatus: data.scholarship_status || (data.scholar_type ? 'Scholar' : 'Non-Scholar'),
            role: data.role || 'user',
            requirementsStatus: data.requirements_status,
            scholarStatus: data.scholar_status,
            addedByAdmin: data.added_by_admin,
            registeredAt: data.created_at
          }
        : { ...data, role: data.role || 'user', addedByAdmin: Boolean(data.addedByAdmin) };
      if (account.email) {
        const accounts = getAccounts();
        const existing = accounts.findIndex(item => item.email?.toLowerCase() === account.email.toLowerCase());
        if (existing < 0) accounts.unshift(account);
        else accounts[existing] = { ...accounts[existing], ...account };
        saveAccounts(accounts);
      }
      break;
    }

    case 'ACCOUNT_UPDATED': {
      if (!data || !currentUser?.id || String(data.id) !== String(currentUser.id)) break;
      const updatedAccount = { ...currentUser, ...accountFromProfile(data) };
      if (localStorage.getItem('scholarHubCurrentUser')) {
        localStorage.setItem('scholarHubCurrentUser', JSON.stringify(updatedAccount));
      } else if (sessionStorage.getItem('scholarHubCurrentUser')) {
        sessionStorage.setItem('scholarHubCurrentUser', JSON.stringify(updatedAccount));
      }
      const accounts = getAccounts();
      const index = accounts.findIndex(account => String(account.id) === String(updatedAccount.id));
      if (index >= 0) {
        accounts[index] = { ...accounts[index], ...updatedAccount };
        saveAccounts(accounts);
      }
      break;
    }

    case 'DOCUMENT_STATUS_CHANGED':
    case 'RENEWAL_DOCUMENT_UPDATED': {
      if (!data) break;
      // Update local storage cache
      const docs = getRenewalDocs();
      const existingIdx = docs.findIndex(d => String(d.id) === String(data.id));
      if (existingIdx !== -1) {
        docs[existingIdx] = { ...docs[existingIdx], ...data };
      } else if (data.document_type) {
        docs.unshift(data);
      }
      saveRenewalDocs(docs);

      break;
    }

    case 'HELP_REQUEST_CREATED':
    case 'HELP_REQUEST_UPDATED':
    case 'HELP_REQUEST_REPLIED': {
      if (!data) break;
      const isNewHelpCenterRequest = (type === 'HELP_REQUEST_CREATED' || event.eventType === 'INSERT') &&
        (data.source || 'help-center') === 'help-center';
      // Update local requests cache
      const requests = getHelpRequests();
      const existingIdx = requests.findIndex(r => String(r.id) === String(data.id));
      if (existingIdx !== -1) {
        requests[existingIdx] = { ...requests[existingIdx], ...data };
      } else {
        requests.unshift(data);
      }
      saveHelpRequests(requests);

      if (isNewHelpCenterRequest && currentUser?.role === 'admin') {
        addNotification({
          type: 'help',
          title: 'New Help Center Request',
          message: `${data.userName || data.profiles?.name || 'A student'} submitted: ${data.subject || 'New inquiry'}`,
          targetRole: 'admin',
          targetEmail: currentUser.email,
          priority: 'high'
        });
        playNotificationChime();
      }
      break;
    }

    case 'ANNOUNCEMENT_PUBLISHED': {
      if (!data) break;
      const posts = getAnnouncements();
      const nextPost = {
          id: String(data.id),
          message: data.message,
          category: data.category || 'General Advisory',
          targetSchool: data.target_school ?? data.targetSchool ?? null,
          pinned: Boolean(data.pinned),
          createdAt: data.created_at || data.createdAt || new Date().toISOString(),
          reactions: { like: [], heart: [] }
        };
      const postIndex = posts.findIndex(post => String(post.id) === String(data.id));
      if (postIndex < 0) posts.unshift(nextPost);
      else posts[postIndex] = { ...posts[postIndex], ...nextPost };
      saveAnnouncements(posts);
      if (data.localOnly) playNotificationChime();
      break;
    }

    case 'SCHEDULE_UPDATED': {
      if (!data || !data.school_name) break;
      const deadlines = getRenewalDeadlines();
      const schedules = getRenewalSchedules();
      if (Object.hasOwn(data, 'deadline_at')) {
        if (data.deadline_at) deadlines[data.school_name] = data.deadline_at;
        else delete deadlines[data.school_name];
        saveRenewalDeadlines(deadlines);
      }
      if (Object.hasOwn(data, 'schedule_at')) {
        if (data.schedule_at) schedules[data.school_name] = data.schedule_at;
        else delete schedules[data.school_name];
        saveRenewalSchedules(schedules);
      }
      break;
    }

    case 'USER_NOTIFICATION_SYNC': {
      if (!data?.id || !currentUser?.email) break;
      const notifications = getNotifications();
      if (event.eventType === 'DELETE') {
        saveNotifications(notifications.filter(item => String(item.id) !== String(data.id)));
        break;
      }
      const notification = {
        id: String(data.id),
        cloudBacked: true,
        type: data.type,
        title: data.title,
        message: data.message,
        targetSchool: data.target_school || null,
        targetEmail: currentUser.email,
        targetRole: currentUser.role || 'user',
        readBy: data.read_at ? [currentUser.email] : [],
        priority: data.priority || 'normal',
        createdAt: data.created_at
      };
      const existingIndex = notifications.findIndex(item => String(item.id) === String(data.id));
      if (existingIndex >= 0) notifications[existingIndex] = notification;
      else notifications.unshift(notification);
      saveNotifications(notifications);
      if (event.eventType === 'INSERT') playNotificationChime();
      break;
    }

    default:
      break;
  }

  // Invoke registered consumer callback (e.g. re-render UI without reload)
  if (typeof activeCallback === 'function') {
    try {
      activeCallback(event);
    } catch (err) {
      console.warn('Realtime consumer callback error:', err);
    }
  }
};

/**
 * Broadcast an event to other open browser tabs/windows (for instant offline multi-tab updates)
 * @param {string} eventType
 * @param {Object} payload
 */
export const broadcastLocalEvent = (eventType, payload) => {
  const eventObj = {
    type: eventType,
    data: payload,
    timestamp: Date.now()
  };

  if (broadcastChannel) {
    try {
      broadcastChannel.postMessage(eventObj);
    } catch (err) {
      console.warn('BroadcastChannel postMessage error:', err);
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('scholarhub-local-realtime', { detail: eventObj }));
  }
};

/**
 * Play a subtle soft audio chime when high-priority updates arrive
 */
const playNotificationChime = () => {
  try {
    if (typeof window === 'undefined' || !window.AudioContext) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // Audio autoplay policy ignored safely
  }
};

/**
 * Disconnect and clean up all active Realtime subscriptions and broadcast listeners
 */
export const stopRealtimeSync = () => {
  if (activeSupabaseChannel) {
    try {
      supabase?.removeChannel?.(activeSupabaseChannel);
    } catch (err) {
      console.warn('Error unsubscribing Supabase channel:', err);
    }
    activeSupabaseChannel = null;
  }

  if (broadcastChannel) {
    try {
      broadcastChannel.close();
    } catch (err) {
      console.warn('Error closing BroadcastChannel:', err);
    }
    broadcastChannel = null;
  }

  if (windowEventListener && typeof window !== 'undefined') {
    window.removeEventListener('scholarhub-local-realtime', windowEventListener);
    windowEventListener = null;
  }

  activeCallback = null;
};
