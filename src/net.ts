/**
 * Runs a request with a deadline, so a stalled connection cannot stop the refresh loop.
 * `expired` lets a body that is still streaming notice that nobody is waiting for it.
 */
export function withTimeout<T>(ms: number, work: (expired: () => boolean) => Promise<T>): Promise<T> {
  let late = false;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      late = true;
      reject(new Error("timed out"));
    }, ms);
    work(() => late).then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}
