import { useEffect, useRef } from 'react';
import { decompressFromEncodedURIComponent } from 'lz-string';
import { froyekBridgeMessageSchema, parseHouseSceneV1, type HouseSceneV1 } from './contract';
import { useStore } from '../store';

const SYNC_CHANNEL = 'froyek-3d-sync';

export function parseArchFromHash(hash: string): HouseSceneV1 | null {
  if (!hash || !hash.startsWith('#arch=')) return null;
  try {
    const encoded = hash.slice('#arch='.length);
    const json = decompressFromEncodedURIComponent(encoded);
    if (!json) return null;
    return parseHouseSceneV1(JSON.parse(json));
  } catch {
    return null;
  }
}

export function postBridgeToHost(msg: unknown) {
  try {
    if (typeof window === 'undefined') return;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(msg, '*');
    }
    if (window.opener) {
      window.opener.postMessage(msg, '*');
    }
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(SYNC_CHANNEL);
      ch.postMessage(msg);
      ch.close();
    }
  } catch {
    /* abaikan error lintas-origin yang tidak kritis */
  }
}

export function triggerFroyekSave(target: 'rab_project' | 'estimator_quotation' | 'both' = 'both') {
  const s = useStore.getState();
  if (!s.houseScene) return false;
  const nonce = s.froyekSession.sessionNonce || 'standalone';
  postBridgeToHost({
    type: 'FROYEK_3D_SAVE',
    sessionNonce: nonce,
    target,
    scene: s.houseScene,
  });
  return true;
}

export function downloadFroyek3dFile(scene: HouseSceneV1) {
  const blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${scene.meta.projectName.replace(/[^a-zA-Z0-9_-]/g, '_')}.froyek3d.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Hook sinkronisasi real-time 2 arah antara Studio 3D (`3d-intero-app`) dan Aplikasi Induk Froyek + Engine RAB.
 */
export function useFroyekBridgeRuntime() {
  const lastRevSent = useRef<number>(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleMsg = (raw: unknown) => {
      const parsed = froyekBridgeMessageSchema.safeParse(raw);
      if (!parsed.success) return;
      const msg = parsed.data;
      const st = useStore.getState();

      if (msg.type === 'FROYEK_3D_INIT') {
        lastRevSent.current = msg.scene.meta.revision;
        st.loadHouseScene(msg.scene, { pushHistory: false, resetCamera: true });
        st.ui({
          froyekSession: {
            connected: true,
            sessionNonce: msg.sessionNonce,
            readOnly: msg.readOnly,
            rabLoading: false,
            lastSyncedAt: Date.now(),
          },
          ...(msg.readOnly ? { shareMode: 'view' } : {}),
        });
      } else if (msg.type === 'FROYEK_3D_RAB_SNAPSHOT') {
        if (st.froyekSession.sessionNonce && msg.sessionNonce !== st.froyekSession.sessionNonce) return;
        st.receiveRabSnapshot(msg.rabSnapshot);
      }
    };

    const onWindowMessage = (e: MessageEvent) => handleMsg(e.data);
    window.addEventListener('message', onWindowMessage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(SYNC_CHANNEL);
      bc.onmessage = (e) => handleMsg(e.data);
    }

    const nonce = useStore.getState().froyekSession.sessionNonce ?? undefined;
    postBridgeToHost({ type: 'FROYEK_3D_READY', ...(nonce ? { sessionNonce: nonce } : {}), supportsArchitecture: true });

    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = useStore.subscribe((s, prev) => {
      if (s.houseScene !== prev.houseScene && s.houseScene && s.froyekSession.connected && s.froyekSession.sessionNonce) {
        if (s.houseScene.meta.revision <= lastRevSent.current) return;
        const nextRev = s.houseScene.meta.revision;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          const cur = useStore.getState();
          if (!cur.houseScene || !cur.froyekSession.sessionNonce) return;
          lastRevSent.current = cur.houseScene.meta.revision;
          cur.ui({ froyekSession: { ...cur.froyekSession, rabLoading: true } });
          postBridgeToHost({
            type: 'FROYEK_3D_SCENE_PATCH',
            sessionNonce: cur.froyekSession.sessionNonce,
            revision: nextRev,
            scene: cur.houseScene,
          });
        }, 180);
      }
    });

    return () => {
      window.removeEventListener('message', onWindowMessage);
      bc?.close();
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);
}

