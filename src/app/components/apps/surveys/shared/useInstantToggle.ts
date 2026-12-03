import { useEffect, useRef, useState } from "react";

// A switch that saves to the server: it moves at once (no waiting for the save and the reload), follows the server
// value when that changes, and goes back if the save fails. Only the newest click can undo itself.
export function useInstantToggle(server: boolean, save: (on: boolean) => Promise<boolean>) {
  const [on, setOn] = useState(server);
  const last = useRef(0);
  useEffect(() => setOn(server), [server]);
  const toggle = async (next: boolean) => {
    const id = ++last.current;
    setOn(next);
    const ok = await save(next);
    if (!ok && id === last.current) setOn(!next);
  };
  return [on, toggle] as const;
}
