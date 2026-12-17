import { handle, type Request, type Response } from './engine';

// Parsing and serialising multi-megabyte JSON off the main thread keeps typing
// and scrolling responsive while it runs. Typed loosely because the project's
// TS lib is DOM, not WebWorker.
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Request>) => void) | null;
  postMessage(message: Response): void;
};

scope.onmessage = (e) => {
  scope.postMessage(handle(e.data));
};
