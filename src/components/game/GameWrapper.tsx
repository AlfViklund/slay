'use client';

import React, { useEffect, useRef } from 'react';
import { createClient } from '@/utils/supabase/client';
import type { PlayerInfo } from '@/types';

interface GameWrapperProps {
  gameUrl: string;
  lobbyId: string;
  players: PlayerInfo[];
  localUserId: string;
  isLeader: boolean;
  onSessionEnd?: () => void;
}

export default function GameWrapper({
  gameUrl,
  lobbyId,
  players,
  localUserId,
  isLeader,
  onSessionEnd,
}: GameWrapperProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const channelRef = useRef<ReturnType<ReturnType<typeof createClient>['channel']> | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channelName = `room:${lobbyId}`;
    
    const channel = supabase.channel(channelName);
    channelRef.current = channel;

    channel
      .on('broadcast', { event: 'peer_action' }, (response) => {
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage({
            type: 'PEER_ACTION',
            action: 'PEER_ACTION',
            payload: response.payload,
            ...response.payload
          }, '*');
        }
      })
      .on('broadcast', { event: 'network_state' }, (response) => {
        if (iframeRef.current?.contentWindow) {
          iframeRef.current.contentWindow.postMessage({
            type: 'NETWORK_STATE',
            action: 'NETWORK_STATE',
            payload: response.payload,
            ...response.payload
          }, '*');
        }
      });

    channel.subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [lobbyId]);

  useEffect(() => {
    const handleWindowMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) {
        return;
      }

      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      const action = msg.action || msg.type;
      const payload = msg.payload !== undefined ? msg.payload : msg;

      if (action === 'READY_TO_PLAY') {
        iframeRef.current?.contentWindow?.postMessage({
          type: 'platform_event',
          action: 'INIT_SESSION',
          payload: {
            players,
            local_id: localUserId,
            is_leader: isLeader
          }
        }, '*');
        iframeRef.current?.contentWindow?.postMessage({
          type: 'INIT_SESSION',
          players,
          local_id: localUserId,
          is_leader: isLeader
        }, '*');
      } 
      else if (action === 'BROADCAST_REQ') {
        const broadcastData = payload || {};
        if (channelRef.current) {
          channelRef.current.send({
            type: 'broadcast',
            event: 'peer_action',
            payload: {
              sender_id: localUserId,
              ...broadcastData
            }
          });
        }
      } 
      else if (action === 'COMMIT_STATE') {
        if (isLeader) {
          const stateData = payload?.state || payload || {};
          if (channelRef.current) {
            channelRef.current.send({
              type: 'broadcast',
              event: 'network_state',
              payload: {
                state: stateData,
                timestamp: Date.now()
              }
            });
          }
        }
      } 
      else if (action === 'SESSION_END') {
        if (onSessionEnd) {
          onSessionEnd();
        }
      }
    };

    window.addEventListener('message', handleWindowMessage);
    return () => {
      window.removeEventListener('message', handleWindowMessage);
    };
  }, [players, localUserId, isLeader, lobbyId, onSessionEnd]);

  return (
    <iframe
      src={gameUrl}
      sandbox="allow-scripts allow-same-origin"
      className="w-full h-full border-0"
      ref={iframeRef}
    />
  );
}
