/**
 * For a client that takes an undici dispatcher but no signal, such as Expo's: a dispatcher that the delivery gate can cut
 * off (Sprint 164). It passes each request on to undici's own, destroys what is under way when the signal aborts, and
 * starts nothing after that, so a client's own retry can't send once the gate has let go.
 */
export function cuttableDispatcher(signal: AbortSignal) {
  const undici = (globalThis as any)[Symbol.for('undici.globalDispatcher.1')];
  return {
    dispatch(options: unknown, handler: any): boolean {
      if (signal.aborted) throw signal.reason;
      const cut = (abort: (reason: unknown) => void) =>
        signal.addEventListener('abort', () => abort(signal.reason), { once: true });
      // undici hands the handler a way to stop its request: `onConnect(abort)`, or `onRequestStart(controller)` since v7.
      return undici.dispatch(options, new Proxy(handler, {
        get(target, name) {
          const method = target[name];
          if (typeof method !== 'function') return method;
          if (name === 'onConnect') return (abort: any, ...rest: any[]) => { cut(abort); return method.call(target, abort, ...rest); };
          if (name === 'onRequestStart') {
            return (controller: any, ...rest: any[]) => {
              cut((reason) => controller.abort(reason));
              return method.call(target, controller, ...rest);
            };
          }
          return method.bind(target);
        },
      }));
    },
  };
}
