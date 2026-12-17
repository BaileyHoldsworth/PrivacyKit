import { runCheck, type CheckJob } from './check';

/** Parsing and linting run here, so a large file never blocks typing. */
const scope = self as unknown as {
  onmessage: ((e: MessageEvent<CheckJob & { id: number }>) => void) | null;
  postMessage(message: unknown): void;
};

scope.onmessage = (e) => {
  const { id, ...job } = e.data;
  scope.postMessage({ id, report: runCheck(job) });
};
