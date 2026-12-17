import { useCallback, useEffect, useRef, useState } from "react";

/** Holds a reducer's state in a ref (so randomness runs once per action, even in StrictMode)
    and dispatches `tick` every `ms`. Returns [state, dispatch, replace]. */
export function useDriver<S, A>(init: () => S, reduce: (s: S, a: A, now: number) => S, tick: A | null, ms = 50) {
  const ref = useRef<S | null>(null);
  if (ref.current === null) ref.current = init();
  const [, bump] = useState(0);
  const red = useRef(reduce);
  red.current = reduce;
  const dispatch = useCallback((a: A) => {
    const n = red.current(ref.current as S, a, Date.now());
    if (n !== ref.current) {
      ref.current = n;
      bump((x) => x + 1);
    }
  }, []);
  const replace = useCallback((s: S) => {
    ref.current = s;
    bump((x) => x + 1);
  }, []);
  const tickRef = useRef(tick);
  tickRef.current = tick;
  useEffect(() => {
    const t = setInterval(() => {
      if (tickRef.current) dispatch(tickRef.current);
    }, ms);
    return () => clearInterval(t);
  }, [dispatch, ms]);
  return [ref.current as S, dispatch, replace] as const;
}
