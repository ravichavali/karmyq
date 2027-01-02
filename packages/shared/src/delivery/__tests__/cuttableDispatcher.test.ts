import { cuttableDispatcher } from '../cuttableDispatcher';

/** undici gives a request its handle once it is connected, which may be after the delivery gate has stopped waiting. */
const UNDICI = Symbol.for('undici.globalDispatcher.1');
const before = (globalThis as any)[UNDICI];
afterEach(() => { (globalThis as any)[UNDICI] = before; });

describe.each([
  ['onConnect', (handler: any, abort: jest.Mock) => handler.onConnect(abort)],
  ['onRequestStart', (handler: any, abort: jest.Mock) => handler.onRequestStart({ abort })],
] as const)('%s', (name, connect) => {
  const start = (signal: AbortSignal) => {
    let connected: () => void = () => undefined;
    const abort = jest.fn();
    const handler = { [name]: jest.fn() };
    (globalThis as any)[UNDICI] = { dispatch: (_options: unknown, given: any) => { connected = () => connect(given, abort); return true; } };
    cuttableDispatcher(signal).dispatch({}, handler);
    return { abort, handler, connected: () => connected() };
  };

  it('stops a request that connects only after the abort', () => {
    const controller = new AbortController();
    const { abort, handler, connected } = start(controller.signal);
    controller.abort(new Error('too long'));
    expect(abort).not.toHaveBeenCalled();
    connected();
    expect(handler[name]).toHaveBeenCalledTimes(1);
    expect(abort).toHaveBeenCalledWith(new Error('too long'));
  });

  it('stops a request that is under way, and leaves one alone that wasn\'t cut off', () => {
    const controller = new AbortController();
    const { abort, connected } = start(controller.signal);
    connected();
    expect(abort).not.toHaveBeenCalled();
    controller.abort(new Error('too long'));
    expect(abort).toHaveBeenCalledWith(new Error('too long'));
  });
});

it('starts nothing after the abort', () => {
  (globalThis as any)[UNDICI] = { dispatch: jest.fn() };
  expect(() => cuttableDispatcher(AbortSignal.abort(new Error('too long'))).dispatch({}, {})).toThrow('too long');
  expect((globalThis as any)[UNDICI].dispatch).not.toHaveBeenCalled();
});
