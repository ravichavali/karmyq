/**
 * The local socket to a paired gateway (Sprint 158, plan Task 7). The real one uses
 * react-native-tcp-socket, required lazily: on iOS the first local connection can show the local
 * network prompt, so nothing here runs before the caller's gate check.
 */
export interface LocalSocket {
  write(bytes: Uint8Array): void;
  onData(handler: (chunk: Uint8Array) => void): void;
  onClose(handler: () => void): void;
  close(): void;
}

export type LocalSocketFactory = (
  address: string,
  port: number,
) => Promise<LocalSocket>;

export const rnTcpSocketFactory: LocalSocketFactory = (address, port) => {
  const TcpSocket = require("react-native-tcp-socket")
    .default as typeof import("react-native-tcp-socket").default;
  return new Promise((resolve, reject) => {
    const socket = TcpSocket.createConnection(
      { host: address, port, connectTimeout: 10_000 },
      () => {
        socket.off("error", reject);
        resolve({
          write: (bytes) => {
            socket.write(Uint8Array.from(bytes) as never);
          },
          onData: (h) => {
            socket.on("data", (chunk) =>
              h(
                typeof chunk === "string"
                  ? Uint8Array.from(chunk, (c) => c.charCodeAt(0))
                  : new Uint8Array(chunk),
              ),
            );
          },
          onClose: (h) => {
            socket.on("close", () => h());
          },
          close: () => socket.destroy(),
        });
      },
    );
    socket.once("error", reject);
  });
};
