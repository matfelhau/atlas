import { useEffect, useState } from 'react';
import { gameModule } from './games/index.js';

// Character details for games with an upgrade plan, loaded lazily. Shared by the Do now card and the tray panel.
export function useDoNowDetails(state) {
  const ids = (state?.games || []).filter((g) => state.plan?.[g.id]?.length && gameModule(g.id)?.plan).map((g) => g.id).join();
  const [details, setDetails] = useState({});
  useEffect(() => {
    let live = true;
    for (const id of ids ? ids.split(',') : []) gameModule(id).loadDetails?.().then((d) => live && setDetails((x) => ({ ...x, [id]: d }))).catch(() => {});
    return () => { live = false; };
  }, [ids]);
  return details;
}
