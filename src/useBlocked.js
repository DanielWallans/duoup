import { useEffect, useState } from 'react';
import { loadBlocks, subscribeBlocks } from './api';

// Conjunto de ids que o usuário bloqueou, sempre atualizado
export default function useBlocked(myId) {
  const [ids, setIds] = useState(() => new Set());
  useEffect(() => {
    if (!myId) { setIds(new Set()); return undefined; }
    const unsub = subscribeBlocks((next) => setIds(new Set(next)));
    loadBlocks(myId).then((s) => setIds(new Set(s))).catch(() => {});
    return unsub;
  }, [myId]);
  return ids;
}
