import { processXml, type XmlOptions } from './format';

/** Off-main-thread formatting, so a multi-megabyte document never blocks input. */
interface Job extends XmlOptions {
  id: number;
  text: string;
}

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Job>) => void) | null;
  postMessage(message: unknown): void;
};

scope.onmessage = (e) => {
  const { id, text, ...opts } = e.data;
  try {
    scope.postMessage({ id, ok: true, result: processXml(text, opts) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
